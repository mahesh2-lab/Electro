"use client";

import React, { useMemo } from 'react';
import { buildPartLabels } from '../simulation/netlist';
import { useCircuitStore } from '../store/useCircuitStore';
import { formatValueWithUnit } from '../utils/units';
import { isWireJunction } from '../utils/wireJunction';
import { PanelSkeleton } from './ui/CircuitLoader';
import { Table } from './ui/table';

export const ComponentListView: React.FC = () => {
  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const viewTransition = useCircuitStore((s) => s.viewTransition);

  const bomParts = useMemo(() => parts.filter((p) => !isWireJunction(p)), [parts]);
  const partLabels = useMemo(() => buildPartLabels(parts, deviceMap), [parts, deviceMap]);
  const isBusy =
    projectLoading || devicesLoading || viewTransition === 'components';

  return (
    <div className="cb-bom-view">
      <div className="cb-bom-header">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 18 }}>Component List (BOM)</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            {isBusy
              ? 'Loading component list…'
              : `${bomParts.length} component${bomParts.length === 1 ? '' : 's'}, ${wires.length} wire${wires.length === 1 ? '' : 's'} in current design`}
          </p>
        </div>
      </div>

      {isBusy ? (
        <PanelSkeleton variant="bom" count={6} label="Loading component list…" />
      ) : bomParts.length === 0 ? (
        <div
          style={{
            padding: '40px 24px',
            border: '1px dashed var(--border-strong)',
            borderRadius: 5,
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: 13.5,
          }}
        >
          No components placed yet. Switch to Circuit view and drag parts from the sidebar.
        </div>
      ) : (
        <Table className="cb-bom-table">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Component</th>
              <th>Category</th>
              <th>Properties</th>
              <th>Position</th>
            </tr>
          </thead>
          <tbody>
            {bomParts.map((part) => {
              const def = deviceMap[part.deviceId];
              const refLabel = partLabels[part.id] ?? part.id;
              const propsStr = def
                ? def.properties
                    .map((prop) => {
                      const val = part.properties[prop.id] ?? prop.default;
                      const formatted =
                        prop.type === 'number'
                          ? formatValueWithUnit(Number(val), prop.unit ?? '')
                          : String(val);
                      return `${prop.label}: ${formatted}`;
                    })
                    .join(', ')
                : Object.entries(part.properties)
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(', ');
              return (
                <tr key={part.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{refLabel}</td>
                  <td>{def?.name ?? part.deviceId}</td>
                  <td>{def?.category ?? '—'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    {propsStr || '—'}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                    ({part.x}, {part.y}) {part.rotation}°
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
};
