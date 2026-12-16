"use client";

import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  OctagonAlert,
  Plus,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import { renderDeviceArt } from '../art/artRegistry';
import { validateDevicesRegistry } from '../registry/deviceLoader';
import { SIMULATION_MODELS } from '../simulation/models';
import { useCircuitStore } from '../store/useCircuitStore';
import { Card } from './ui/card';
import { LoadingButton, PanelSkeleton, ReadyCheckIcon } from './ui/CircuitLoader';
import { Table } from './ui/table';
import type {
  DeviceDefinition,
  DevicePin,
  DeviceProperty,
} from '../types/circuit';
import { triggerBlobDownload } from '../utils/dom';

function makeEmptyDraft(): DeviceDefinition {
  return {
    id: '',
    name: '',
    category: '',
    refPrefix: '',
    model: '',
    art: '',
    pins: [],
    properties: [],
  };
}

function slugifyId(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const AdminPage: React.FC = () => {
  const devices = useCircuitStore((s) => s.devices);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const upsertDeviceDefinition = useCircuitStore((s) => s.upsertDeviceDefinition);
  const deleteDeviceDefinition = useCircuitStore((s) => s.deleteDeviceDefinition);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [idTouched, setIdTouched] = useState(false);
  const [draft, setDraft] = useState<DeviceDefinition>(() => makeEmptyDraft());
  const [search, setSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const modelKeys = useMemo(() => Object.keys(SIMULATION_MODELS), []);
  const artPaths = useMemo(
    () => Array.from(new Set(devices.map((d) => d.art))),
    [devices]
  );
  const categories = useMemo(() => {
    const set = new Set(['Basic', 'Output', 'Input', 'Power', 'Instruments', 'Prototyping', 'Logic']);
    for (const d of devices) set.add(d.category);
    return Array.from(set);
  }, [devices]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q)
    );
  }, [devices, search]);

  const startNew = () => {
    setEditingId(null);
    setIdTouched(false);
    setDraft(makeEmptyDraft());
    setStatusMsg(null);
  };

  const loadForEdit = (dev: DeviceDefinition) => {
    setEditingId(dev.id);
    setIdTouched(true);
    setDraft(structuredClone(dev));
    setStatusMsg(null);
  };

  const duplicateAsNew = (dev: DeviceDefinition) => {
    const copy = structuredClone(dev);
    copy.id = `${dev.id}-copy`;
    copy.name = `${dev.name} Copy`;
    setEditingId(null);
    setIdTouched(true);
    setDraft(copy);
    setStatusMsg(null);
  };

  const applyModelPreset = (modelName: string) => {
    const preset = devices.find((d) => d.model === modelName);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      model: modelName,
      art: preset.art,
      refPrefix: preset.refPrefix,
      category: preset.category,
      pins: structuredClone(preset.pins),
      properties: structuredClone(preset.properties),
    }));
  };

  const updatePin = (idx: number, patch: Partial<DevicePin>) => {
    setDraft((prev) => ({
      ...prev,
      pins: prev.pins.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const addPin = () => {
    setDraft((prev) => {
      const nextNum = prev.pins.length + 1;
      return {
        ...prev,
        pins: [...prev.pins, { id: `p${nextNum}`, name: `Pin ${nextNum}`, x: 0, y: 20 }],
      };
    });
  };

  const removePin = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      pins: prev.pins.filter((_, i) => i !== idx),
    }));
  };

  const updateProp = (idx: number, patch: Partial<DeviceProperty>) => {
    setDraft((prev) => ({
      ...prev,
      properties: prev.properties.map((p, i) => {
        if (i !== idx) return p;
        const merged: DeviceProperty = { ...p, ...patch };
        if (patch.type && patch.type !== p.type) {
          const base = { id: merged.id, label: merged.label, type: patch.type };
          if (patch.type === 'number') {
            return { ...base, default: 1, min: 0, max: 1000 };
          }
          if (patch.type === 'boolean') {
            return { ...base, default: false };
          }
          if (patch.type === 'select') {
            return { ...base, default: 'opt1', options: [{ label: 'Option 1', value: 'opt1' }] };
          }
          return { ...base, default: '' };
        }
        return merged;
      }),
    }));
  };

  const addProperty = () => {
    setDraft((prev) => {
      const n = prev.properties.length + 1;
      return {
        ...prev,
        properties: [
          ...prev.properties,
          {
            id: `prop${n}`,
            label: `Property ${n}`,
            type: 'number',
            default: 1,
            min: 0,
            max: 1000,
          },
        ],
      };
    });
  };

  const removeProperty = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      properties: prev.properties.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!editingId && devices.some((d) => d.id === draft.id.trim())) {
      setStatusMsg({
        kind: 'err',
        text: `A component with id "${draft.id.trim()}" already exists.`,
      });
      return;
    }

    const candidate: DeviceDefinition = {
      ...draft,
      id: draft.id.trim(),
      name: draft.name.trim(),
      category: draft.category.trim(),
      refPrefix: draft.refPrefix.trim(),
      art: draft.art.trim(),
      customSvg: draft.customSvg?.trim() || undefined,
    };

    const nextDevices = editingId
      ? devices.map((d) => (d.id === editingId ? candidate : d))
      : [...devices, candidate];

    try {
      validateDevicesRegistry({ version: 1, devices: nextDevices });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Validation failed.',
      });
      return;
    }

    setSaving(true);
    try {
      await upsertDeviceDefinition(candidate);
      setEditingId(candidate.id);
      setIdTouched(true);
      setStatusMsg({
        kind: 'ok',
        text: `Saved "${candidate.name}" to the database registry. It is now available in the Components panel.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save component.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (dev: DeviceDefinition) => {
    if (devices.length <= 1) {
      setStatusMsg({
        kind: 'err',
        text: 'Cannot delete the last remaining component in the registry.',
      });
      return;
    }
    if (!window.confirm(`Delete "${dev.name}" (${dev.id}) from the database registry?`)) return;
    setDeletingId(dev.id);
    try {
      await deleteDeviceDefinition(dev.id);
      if (editingId === dev.id) {
        startNew();
      }
      setStatusMsg({
        kind: 'ok',
        text: `Deleted "${dev.name}" from the database registry.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete component.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportDevicesJson = () => {
    const json = JSON.stringify({ version: 1, devices }, null, 2) + '\n';
    triggerBlobDownload(new Blob([json], { type: 'application/json' }), 'devices.json');
  };

  const previewRendered = useMemo(
    () => renderDeviceArt(draft.art || 'art/custom.svg', { device: draft }),
    [draft]
  );

  return (
    <div className="cb-admin-page">
      {/* Left: Registered devices list */}
      <aside className="cb-admin-list-pane" aria-label="Registered components">
        <div className="cb-admin-pane-head">
          <div>
            <h2>Component Registry</h2>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {devices.length} device{devices.length === 1 ? '' : 's'} in database
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="cb-file-btn"
              onClick={handleExportDevicesJson}
              title="Download devices.json"
            >
              <Download size={13} />
            </button>
            <button
              type="button"
              className="cb-sim-btn"
              style={{ background: 'var(--accent)', borderColor: 'var(--accent-hover)', padding: '0 10px' }}
              onClick={startNew}
            >
              <Plus size={14} />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div style={{ padding: '10px 14px 6px' }}>
          <input
            type="text"
            className="cb-prop-input"
            style={{ width: '100%' }}
            placeholder="Filter registered components..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="cb-admin-list-scroll">
          {devicesLoading && devices.length === 0 ? (
            <div style={{ padding: '8px 14px' }}>
              <PanelSkeleton
                variant="sidebar-list"
                count={6}
                label="Loading component registry…"
              />
            </div>
          ) : (
            filteredDevices.map((dev) => {
            const art = renderDeviceArt(dev.art, { device: dev });
            const pad = 6;
            const vb = `${art.bounds.minX - pad} ${art.bounds.minY - pad} ${
              art.bounds.maxX - art.bounds.minX + pad * 2
            } ${art.bounds.maxY - art.bounds.minY + pad * 2}`;
            const active = editingId === dev.id;
            return (
              <div
                key={dev.id}
                className={`cb-admin-device-row ${active ? 'active' : ''}`}
                onClick={() => loadForEdit(dev)}
              >
                <svg width={40} height={32} viewBox={vb} style={{ flexShrink: 0 }}>
                  {art.element}
                </svg>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {dev.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {dev.id} • {dev.category} • {dev.model}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 2 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="cb-tool-btn"
                    title="Duplicate as new"
                    onClick={() => duplicateAsNew(dev)}
                  >
                    <Copy size={13} />
                  </button>
                  <LoadingButton
                    className="cb-tool-btn"
                    style={{ color: 'var(--danger)' }}
                    title="Delete component"
                    aria-label={`Delete ${dev.name}`}
                    iconOnly
                    loading={deletingId === dev.id}
                    loadingLabel={`Deleting ${dev.name}…`}
                    loaderVariant="ink"
                    onClick={() => void handleDelete(dev)}
                  >
                    <Trash2 size={13} />
                  </LoadingButton>
                </div>
              </div>
            );
            })
          )}
        </div>
      </aside>

      {/* Right: Component Editor Form */}
      <section className="cb-admin-editor-pane" aria-label="Component editor">
        <form onSubmit={(e) => void handleSave(e)}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 18 }}>
                {editingId ? `Edit Component: ${draft.name || editingId}` : 'Add New Component'}
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Components saved here update the database and immediately appear in the Components panel.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {editingId && (
                <button type="button" className="cb-file-btn" onClick={startNew}>
                  <Plus size={14} /> New Blank
                </button>
              )}
              <LoadingButton
                type="submit"
                className="cb-sim-btn"
                style={{ background: 'var(--accent)', borderColor: 'var(--accent-hover)' }}
                loading={saving}
                loadingLabel="Saving component…"
                loaderVariant="inverse"
              >
                <Save size={14} aria-hidden="true" />
                <span>{editingId ? 'Update Component' : 'Add Component'}</span>
              </LoadingButton>
            </div>
          </div>

          {statusMsg && (
            <div
              role="status"
              aria-live="polite"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                borderRadius: 4,
                marginBottom: 16,
                fontSize: 13,
                background: statusMsg.kind === 'ok' ? '#f2f8f5' : '#fef6f5',
                border: `1px solid ${statusMsg.kind === 'ok' ? '#b7dcc8' : '#f5c2be'}`,
                color: statusMsg.kind === 'ok' ? '#14532d' : '#7f1d1d',
              }}
            >
              {statusMsg.kind === 'ok' ? <ReadyCheckIcon decorative width={16} height={16} /> : <OctagonAlert size={16} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Basic Metadata + Live Preview */}
          <div className="cb-admin-grid-2" style={{ alignItems: 'start' }}>
            <Card className="cb-admin-card">
              <h3 className="cb-admin-card-title">
                <span>1. Component Identity & Model</span>
                <button
                  type="button"
                  className="cb-file-btn"
                  onClick={() => applyModelPreset(draft.model)}
                  title="Load default art, pins, and properties for selected model"
                >
                  <Wand2 size={13} />
                  <span>Load Model Preset</span>
                </button>
              </h3>

              <div className="cb-admin-grid-2">
                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-name">Name</label>
                  <input
                    id="admin-name"
                    type="text"
                    className="cb-prop-input"
                    value={draft.name}
                    placeholder="e.g. Zener Diode"
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        name: nextName,
                        id: !editingId && !idTouched ? slugifyId(nextName) : prev.id,
                      }));
                    }}
                  />
                </div>

                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-id">Device ID</label>
                  <input
                    id="admin-id"
                    type="text"
                    className="cb-prop-input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={draft.id}
                    disabled={Boolean(editingId)}
                    placeholder="e.g. zener-diode"
                    onChange={(e) => {
                      setIdTouched(true);
                      setDraft((prev) => ({ ...prev, id: e.target.value }));
                    }}
                  />
                </div>

                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-category">Category</label>
                  <input
                    id="admin-category"
                    type="text"
                    list="cb-admin-categories"
                    className="cb-prop-input"
                    value={draft.category}
                    onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                  />
                  <datalist id="cb-admin-categories">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-prefix">Ref Prefix</label>
                  <input
                    id="admin-prefix"
                    type="text"
                    className="cb-prop-input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={draft.refPrefix}
                    placeholder="R, C, D, Q..."
                    onChange={(e) => setDraft((prev) => ({ ...prev, refPrefix: e.target.value }))}
                  />
                </div>

                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-model">Simulation Model</label>
                  <select
                    id="admin-model"
                    className="cb-prop-input"
                    value={draft.model}
                    onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
                  >
                    <option value="" disabled>
                      Select a model
                    </option>
                    {modelKeys.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cb-prop-field">
                  <label className="cb-prop-label" htmlFor="admin-art">Art Path</label>
                  <input
                    id="admin-art"
                    type="text"
                    list="cb-admin-arts"
                    className="cb-prop-input"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    value={draft.art}
                    onChange={(e) => setDraft((prev) => ({ ...prev, art: e.target.value }))}
                  />
                  <datalist id="cb-admin-arts">
                    {artPaths.map((a) => (
                      <option key={a} value={a} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="cb-prop-field" style={{ marginTop: 12 }}>
                <label className="cb-prop-label" htmlFor="admin-custom-svg">
                  Custom SVG Markup (optional, centered at 0,0)
                </label>
                <textarea
                  id="admin-custom-svg"
                  rows={2}
                  className="cb-prop-input"
                  style={{ height: 'auto', padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
                  placeholder='Optional e.g. <rect x="-14" y="-10" width="28" height="20" rx="4" fill="#0f766e"/>'
                  value={draft.customSvg ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, customSvg: e.target.value }))}
                />
              </div>
            </Card>

            <Card className="cb-admin-card">
              <h3 className="cb-admin-card-title">
                <span>Live SVG & Pin Coordinate Preview</span>
                <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  origin (0, 0) • 10px grid
                </span>
              </h3>
              <div className="cb-admin-preview-box">
                <svg width="100%" height="100%" viewBox="-70 -55 140 110">
                  <defs>
                    <pattern id="admin-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                      <circle cx="0" cy="0" r="0.7" fill="#d4d4d8" />
                    </pattern>
                  </defs>
                  <rect x="-70" y="-55" width="140" height="110" fill="url(#admin-grid)" />
                  <line x1="-70" y1="0" x2="70" y2="0" stroke="#e4e4e7" strokeWidth="0.8" />
                  <line x1="0" y1="-55" x2="0" y2="55" stroke="#e4e4e7" strokeWidth="0.8" />
                  {previewRendered.element}
                  {draft.pins.map((pin, i) => (
                    <g key={i}>
                      <circle cx={pin.x} cy={pin.y} r={3} fill="#1e5a8a" stroke="#ffffff" strokeWidth="1" />
                      <text
                        x={pin.x + 4}
                        y={pin.y - 3}
                        fontSize="6"
                        fontWeight="700"
                        fill="#17476e"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pin.id}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </Card>
          </div>

          {/* Pins Table */}
          <Card className="cb-admin-card">
            <h3 className="cb-admin-card-title">
              <span>2. Pins ({draft.pins.length})</span>
              <button type="button" className="cb-file-btn" onClick={addPin}>
                <Plus size={13} /> Add Pin
              </button>
            </h3>
            <Table className="cb-admin-table">
              <thead>
                <tr>
                  <th>Pin ID</th>
                  <th>Pin Name</th>
                  <th style={{ width: 90 }}>X</th>
                  <th style={{ width: 90 }}>Y</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {draft.pins.map((pin, idx) => (
                  <tr key={idx}>
                    <td>
                      <input
                        type="text"
                        className="cb-prop-input"
                        style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                        value={pin.id}
                        onChange={(e) => updatePin(idx, { id: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="cb-prop-input"
                        style={{ width: '100%' }}
                        value={pin.name}
                        onChange={(e) => updatePin(idx, { name: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="cb-prop-input"
                        style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                        value={pin.x}
                        onChange={(e) => updatePin(idx, { x: Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="cb-prop-input"
                        style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                        value={pin.y}
                        onChange={(e) => updatePin(idx, { y: Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="cb-tool-btn"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => removePin(idx)}
                        title="Remove pin"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {/* Properties Table */}
          <Card className="cb-admin-card">
            <h3 className="cb-admin-card-title">
              <span>3. Editable Properties ({draft.properties.length})</span>
              <button type="button" className="cb-file-btn" onClick={addProperty}>
                <Plus size={13} /> Add Property
              </button>
            </h3>
            {draft.properties.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                No editable properties defined. Click &quot;Add Property&quot; if this component should be configurable.
              </div>
            ) : (
              <Table className="cb-admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Label</th>
                    <th style={{ width: 95 }}>Type</th>
                    <th style={{ width: 70 }}>Unit</th>
                    <th>Default / Options</th>
                    <th style={{ width: 84 }}>Min</th>
                    <th style={{ width: 84 }}>Max</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {draft.properties.map((prop, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          className="cb-prop-input"
                          style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                          value={prop.id}
                          onChange={(e) => updateProp(idx, { id: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="cb-prop-input"
                          style={{ width: '100%' }}
                          value={prop.label}
                          onChange={(e) => updateProp(idx, { label: e.target.value })}
                        />
                      </td>
                      <td>
                        <select
                          className="cb-prop-input"
                          style={{ width: '100%' }}
                          value={prop.type}
                          onChange={(e) =>
                            updateProp(idx, {
                              type: e.target.value as DeviceProperty['type'],
                            })
                          }
                        >
                          <option value="number">number</option>
                          <option value="boolean">boolean</option>
                          <option value="select">select</option>
                          <option value="string">string</option>
                        </select>
                      </td>
                      <td>
                        {prop.type === 'number' ? (
                          <input
                            type="text"
                            className="cb-prop-input"
                            style={{ width: '100%' }}
                            value={prop.unit ?? ''}
                            placeholder="Ω, V..."
                            onChange={(e) =>
                              updateProp(idx, {
                                unit: e.target.value.trim() ? e.target.value : undefined,
                              })
                            }
                          />
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        {prop.type === 'boolean' ? (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(prop.default)}
                              onChange={(e) => updateProp(idx, { default: e.target.checked })}
                            />
                            <span>{prop.default ? 'true' : 'false'}</span>
                          </label>
                        ) : prop.type === 'number' ? (
                          <input
                            type="number"
                            step="any"
                            className="cb-prop-input"
                            style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                            value={Number(prop.default)}
                            onChange={(e) =>
                              updateProp(idx, { default: Number(e.target.value) })
                            }
                          />
                        ) : prop.type === 'select' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <input
                              type="text"
                              className="cb-prop-input"
                              style={{ width: '100%' }}
                              placeholder="Options: red, green, blue"
                              value={(prop.options ?? []).map((o) => o.value).join(', ')}
                              onChange={(e) => {
                                const vals = e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                const opts = vals.map((v) => ({ label: v, value: v }));
                                updateProp(idx, {
                                  options: opts,
                                  default: opts.some((o) => o.value === prop.default)
                                    ? prop.default
                                    : opts[0]?.value ?? '',
                                });
                              }}
                            />
                            <input
                              type="text"
                              className="cb-prop-input"
                              style={{ width: '100%' }}
                              placeholder="Default value"
                              value={String(prop.default)}
                              onChange={(e) => updateProp(idx, { default: e.target.value })}
                            />
                          </div>
                        ) : (
                          <input
                            type="text"
                            className="cb-prop-input"
                            style={{ width: '100%' }}
                            value={String(prop.default)}
                            onChange={(e) => updateProp(idx, { default: e.target.value })}
                          />
                        )}
                      </td>
                      <td>
                        {prop.type === 'number' ? (
                          <input
                            type="number"
                            step="any"
                            className="cb-prop-input"
                            style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                            value={prop.min ?? ''}
                            onChange={(e) =>
                              updateProp(idx, {
                                min: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                          />
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        {prop.type === 'number' ? (
                          <input
                            type="number"
                            step="any"
                            className="cb-prop-input"
                            style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                            value={prop.max ?? ''}
                            onChange={(e) =>
                              updateProp(idx, {
                                max: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                          />
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="cb-tool-btn"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => removeProperty(idx)}
                          title="Remove property"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </form>
      </section>
    </div>
  );
};
