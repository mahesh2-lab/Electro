import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { validateDevicesRegistry } from '../../registry/deviceLoader';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { solveCircuit } from '../mnaSolver';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((device) => [device.id, device])
);

function part(id: string, deviceId: string, properties: PlacedPart['properties'] = {}): PlacedPart {
  const definition = deviceMap[deviceId];
  return {
    id,
    deviceId,
    x: 0,
    y: 0,
    rotation: 0,
    properties: {
      ...Object.fromEntries(definition.properties.map((property) => [property.id, property.default])),
      ...properties,
    },
  };
}

function wire(id: string, fromPart: string, fromPin: string, toPart: string, toPin: string): Wire {
  return {
    id,
    from: { partId: fromPart, pinId: fromPin },
    to: { partId: toPart, pinId: toPin },
    points: [],
    color: '#16a34a',
    style: 'orthogonal',
  };
}

describe('seven-segment display electrical model', () => {
  it.each(['cathode', 'anode'])('lights a segment in common-%s mode', (commonType) => {
    const parts = [
      part('supply', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      part('display', 'seven-segment-display', { commonType }),
      part('resistor', 'resistor', { resistance: 330 }),
    ];
    const wires = commonType === 'cathode'
      ? [
          wire('w1', 'supply', 'pos', 'resistor', '1'),
          wire('w2', 'resistor', '2', 'display', 'a'),
          wire('w3', 'display', 'com1', 'supply', 'neg'),
        ]
      : [
          wire('w1', 'supply', 'pos', 'display', 'com1'),
          wire('w2', 'display', 'a', 'resistor', '1'),
          wire('w3', 'resistor', '2', 'supply', 'neg'),
        ];

    const result = solveCircuit(`Seven segment ${commonType}`, parts, wires, deviceMap);
    expect(result.converged).toBe(true);
    expect(result.componentOutputs.display.segmentBrightness?.a).toBeGreaterThan(0.1);
    expect(result.componentOutputs.display.segmentBrightness?.b).toBeLessThan(0.001);
  });
});
