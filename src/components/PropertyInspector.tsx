"use client";

import React, { useCallback, useRef, useState } from "react";
import { Code2, Copy, RotateCw, Trash2, X } from "lucide-react";
import { microcontrollerRegistry } from "../simulation/microcontrollers/core/MicrocontrollerRegistry";
import "../simulation/microcontrollers/boards";
import { buildPartLabels } from "../simulation/netlist";
import { useArduinoStore } from "../store/useArduinoStore";
import { useCircuitStore } from "../store/useCircuitStore";
import { DeviceProperty, PlacedPart } from "../types/circuit";
import {
  formatEditableSi,
  formatValueWithUnit,
  parseValueWithUnit,
} from "../utils/units";
import { PanelSkeleton } from "./ui/CircuitLoader";

interface NumericPropertyFieldProps {
  part: PlacedPart;
  schema: DeviceProperty;
  onCommit: (value: number, recordHistory: boolean) => void;
}

const NumericPropertyField: React.FC<NumericPropertyFieldProps> = ({
  part,
  schema,
  onCommit,
}) => {
  const currentNum = Number(part.properties[schema.id] ?? schema.default);
  const [editState, setEditState] = useState<{
    partId: string;
    num: number;
    draft: string;
    error: string | null;
  } | null>(null);
  const [focused, setFocused] = useState(false);
  const historyRecordedRef = useRef(false);

  const activeEdit =
    editState &&
    editState.partId === part.id &&
    (focused || editState.num === currentNum)
      ? editState
      : null;
  const draft = activeEdit
    ? activeEdit.draft
    : formatEditableSi(currentNum, schema.unit ?? "");
  const error = activeEdit ? activeEdit.error : null;

  const handleTextChange = (raw: string) => {
    const parsed = parseValueWithUnit(raw, {
      min: schema.min,
      max: schema.max,
      unit: schema.unit,
      label: schema.label,
    });
    if (!parsed.ok) {
      setEditState({
        partId: part.id,
        num: currentNum,
        draft: raw,
        error: parsed.error,
      });
      return;
    }
    setEditState({
      partId: part.id,
      num: parsed.value,
      draft: raw,
      error: null,
    });
    onCommit(parsed.value, !historyRecordedRef.current);
    historyRecordedRef.current = true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setEditState(null);
      (e.target as HTMLInputElement).blur();
    } else if (e.key === "Enter" && !error) {
      (e.target as HTMLInputElement).blur();
    }
  };

  const showSlider =
    schema.min !== undefined &&
    schema.max !== undefined &&
    schema.max - schema.min <= 1000;
  const sliderStep =
    schema.step ??
    (schema.max !== undefined && schema.min !== undefined
      ? Number(((schema.max - schema.min) / 100).toPrecision(2))
      : 1);

  return (
    <div className="cb-prop-field">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <label
          className="cb-prop-label"
          htmlFor={`prop-${part.id}-${schema.id}`}
        >
          {schema.label}
        </label>
        <span
          style={{
            fontSize: 11,
            fontFamily: "var(--font-mono)",
            color: "var(--text-secondary)",
          }}
        >
          {formatValueWithUnit(currentNum, schema.unit ?? "")}
        </span>
      </div>

      {showSlider && (
        <input
          type="range"
          min={schema.min}
          max={schema.max}
          step={sliderStep}
          value={currentNum}
          aria-label={`${schema.label} slider`}
          onPointerDown={() => {
            historyRecordedRef.current = false;
          }}
          onChange={(e) => {
            onCommit(Number(e.target.value), !historyRecordedRef.current);
            historyRecordedRef.current = true;
          }}
        />
      )}

      <div className="cb-prop-input-wrap">
        <input
          id={`prop-${part.id}-${schema.id}`}
          type="text"
          className={`cb-prop-input ${error ? "invalid" : ""}`}
          style={{ flex: 1, fontFamily: "var(--font-mono)" }}
          value={draft}
          onFocus={() => {
            setFocused(true);
            historyRecordedRef.current = false;
            setEditState((prev) =>
              prev && prev.partId === part.id && prev.error
                ? prev
                : {
                    partId: part.id,
                    num: currentNum,
                    draft: formatEditableSi(currentNum, schema.unit ?? ""),
                    error: null,
                  },
            );
          }}
          onBlur={() => {
            setFocused(false);
            historyRecordedRef.current = false;
            // Keep error visible if user left invalid value, or format clean if valid
            if (!error) {
              setEditState(null);
            }
          }}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. 1k, 100u, 4.7M"
          aria-invalid={Boolean(error)}
        />
        {schema.unit && (
          <span className="cb-prop-unit-badge">{schema.unit}</span>
        )}
      </div>

      {error && (
        <div className="cb-prop-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
};

export const PropertyInspector: React.FC = React.memo(() => {
  const selectedCount = useCircuitStore((s) => s.selectedPartIds.length);
  const singleSelectedId = useCircuitStore((s) =>
    s.selectedPartIds.length === 1 ? s.selectedPartIds[0] : null,
  );
  const part = useCircuitStore(
    useCallback(
      (s) =>
        singleSelectedId
          ? s.parts.find((p) => p.id === singleSelectedId)
          : undefined,
      [singleSelectedId],
    ),
  );
  const def = useCircuitStore(
    useCallback(
      (s) => (part ? s.deviceMap[part.deviceId] : undefined),
      [part],
    ),
  );
  const refLabel = useCircuitStore(
    useCallback(
      (s) => {
        if (!singleSelectedId) return "";
        const labels = buildPartLabels(s.parts, s.deviceMap);
        return labels[singleSelectedId] ?? "";
      },
      [singleSelectedId],
    ),
  );
  const updatePartProperty = useCircuitStore((s) => s.updatePartProperty);
  const renamePart = useCircuitStore((s) => s.renamePart);
  const rotateSelected = useCircuitStore((s) => s.rotateSelected);
  const duplicateSelected = useCircuitStore((s) => s.duplicateSelected);
  const deleteSelected = useCircuitStore((s) => s.deleteSelected);
  const clearSelection = useCircuitStore((s) => s.clearSelection);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);

  const [nameEdit, setNameEdit] = useState<{
    partId: string;
    draft: string;
  } | null>(null);
  const nameHistoryRef = useRef(false);

  if (selectedCount === 0) return null;

  if (selectedCount > 1) {
    return (
      <div className="cb-inspector" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cb-inspector-head">
          <span className="cb-inspector-title">
            {selectedCount} Selected
          </span>
          <button
            type="button"
            className="cb-tool-btn"
            onClick={clearSelection}
            aria-label="Clear selection"
          >
            <X size={14} />
          </button>
        </div>
        <div
          className="cb-inspector-body"
          style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}
        >
          <button
            type="button"
            className="cb-file-btn"
            disabled={isSimulating}
            onClick={() => rotateSelected()}
            title="Rotate 90° (R)"
          >
            <RotateCw size={13} /> Rotate
          </button>
          <button
            type="button"
            className="cb-file-btn"
            disabled={isSimulating}
            onClick={duplicateSelected}
            title="Duplicate (Ctrl+D)"
          >
            <Copy size={13} /> Duplicate
          </button>
          <button
            type="button"
            className="cb-file-btn"
            style={{ color: "var(--danger)" }}
            disabled={isSimulating}
            onClick={deleteSelected}
            title="Delete (Del)"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  }

  if (!part) return null;

  if (!def) {
    if (!devicesLoading) return null;
    return (
      <div className="cb-inspector" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cb-inspector-head">
          <span className="cb-inspector-title">Component Properties</span>
        </div>
        <PanelSkeleton
          variant="inspector"
          label="Loading component properties…"
        />
      </div>
    );
  }

  const displayRefLabel = refLabel || def.refPrefix;

  return (
    <div className="cb-inspector" onMouseDown={(e) => e.stopPropagation()}>
      <div className="cb-inspector-head">
        <span className="cb-inspector-title">{def.name}</span>
        <div style={{ display: "flex", gap: 2 }}>
          <button
            type="button"
            className="cb-tool-btn"
            disabled={isSimulating}
            onClick={() => rotateSelected()}
            title="Rotate (R)"
            aria-label="Rotate"
          >
            <RotateCw size={13} />
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            disabled={isSimulating}
            onClick={duplicateSelected}
            title="Duplicate (Ctrl+D)"
            aria-label="Duplicate"
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            style={{ color: "var(--danger)" }}
            disabled={isSimulating}
            onClick={deleteSelected}
            title="Delete (Del)"
            aria-label="Delete"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="cb-inspector-body">
        <div className="cb-name-field">
          <label className="cb-name-badge" htmlFor={`part-name-${part.id}`}>
            Name
          </label>
          <input
            id={`part-name-${part.id}`}
            type="text"
            className="cb-name-input"
            aria-label="Component name"
            value={
              nameEdit && nameEdit.partId === part.id
                ? nameEdit.draft
                : (part.name ?? displayRefLabel)
            }
            placeholder={displayRefLabel}
            onFocus={() => {
              setNameEdit({
                partId: part.id,
                draft: part.name ?? displayRefLabel,
              });
              nameHistoryRef.current = false;
            }}
            onChange={(e) => {
              const next = e.target.value;
              setNameEdit({ partId: part.id, draft: next });
              renamePart(part.id, next, !nameHistoryRef.current);
              nameHistoryRef.current = true;
            }}
            onBlur={() => {
              setNameEdit(null);
              nameHistoryRef.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") {
                if (e.key === "Escape") {
                  setNameEdit(null);
                }
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        </div>

        {def.properties.map((schema) => {
          if (
            def.model === "batteryPack" &&
            schema.id === "switchOn" &&
            String(part.properties.builtInSwitch ?? "no") !== "yes"
          ) {
            return null;
          }
          if (
            def.model === "breadboardSupply" &&
            schema.id === "bottomRailVoltage" &&
            String(part.properties.size ?? "half") === "mini"
          ) {
            return null;
          }
          const val = part.properties[schema.id] ?? schema.default;

          if (schema.type === "boolean") {
            return (
              <label key={schema.id} className="cb-prop-check">
                <span>{schema.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) =>
                    updatePartProperty(part.id, schema.id, e.target.checked)
                  }
                />
              </label>
            );
          }

          if (schema.type === "select" || schema.type === "string") {
            const fieldId = `prop-${part.id}-${schema.id}`;
            return (
              <div key={schema.id} className="cb-prop-field">
                <label className="cb-prop-label" htmlFor={fieldId}>
                  {schema.label}
                </label>
                {schema.type === "select" && schema.options ? (
                  <select
                    id={fieldId}
                    className="cb-prop-input"
                    value={String(val ?? "")}
                    onChange={(e) =>
                      updatePartProperty(part.id, schema.id, e.target.value)
                    }
                  >
                    {schema.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={fieldId}
                    type={schema.inputType ?? "text"}
                    className="cb-prop-input"
                    value={String(val ?? "")}
                    onChange={(e) =>
                      updatePartProperty(part.id, schema.id, e.target.value)
                    }
                  />
                )}
                {schema.description && (
                  <small className="cb-prop-help">{schema.description}</small>
                )}
              </div>
            );
          }

          if (schema.type === "number") {
            return (
              <NumericPropertyField
                key={schema.id}
                part={part}
                schema={schema}
                onCommit={(numVal, recordHistory) =>
                  updatePartProperty(part.id, schema.id, numVal, recordHistory)
                }
              />
            );
          }

          return null;
        })}

        {microcontrollerRegistry.isMicrocontrollerDevice(def.id) && (
          <button
            type="button"
            className="cb-file-btn"
            style={{ width: "100%", justifyContent: "center", marginTop: 4 }}
            onClick={() => useArduinoStore.getState().openPanel(part.id)}
          >
            <Code2 size={14} />
            <span>Open Code & Serial</span>
          </button>
        )}
      </div>
    </div>
  );
});
PropertyInspector.displayName = "PropertyInspector";
