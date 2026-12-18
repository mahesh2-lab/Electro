import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { renderDeviceArt } from '../../art/artRegistry';
import { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { routeSchematicCircuit } from '../schematicLayout';
import { getSchematicSymbol } from '../schematicSymbols';

const DEVICE_MAP: Record<string, DeviceDefinition> = Object.fromEntries(
  (rawRegistry.devices as unknown as DeviceDefinition[]).map((d) => [d.id, d])
);

describe('routeSchematicCircuit', () => {
  it('routes orthogonal wires around component symbol bodies without crossing through them', () => {
    const parts: PlacedPart[] = [
      {
        id: 'M1',
        deviceId: 'dc-motor',
        x: 200,
        y: 260,
        rotation: 0,
        properties: { ratedVoltage: 6 },
      },
      {
        id: 'PS1',
        deviceId: 'power-supply',
        x: 340,
        y: 260,
        rotation: 0,
        properties: { voltage: 5, currentLimit: 1, on: true },
      },
    ];
    const wires: Wire[] = [
      {
        id: 'W1',
        from: { partId: 'PS1', pinId: 'pos' },
        to: { partId: 'M1', pinId: 'pos' },
        points: [],
        color: '#dc2626',
        style: 'orthogonal',
      },
      {
        id: 'W2',
        from: { partId: 'PS1', pinId: 'neg' },
        to: { partId: 'M1', pinId: 'neg' },
        points: [],
        color: '#1e293b',
        style: 'orthogonal',
      },
    ];

    const scene = routeSchematicCircuit(parts, wires, DEVICE_MAP);
    expect(scene.nodes).toHaveLength(2);
    expect(scene.wires).toHaveLength(2);

    // Every routed wire segment point must lie outside all component interior bodyBounds
    for (const rw of scene.wires) {
      for (const pt of rw.points) {
        for (const node of scene.nodes) {
          const b = node.bodyBounds;
          const insideBody =
            pt.x > b.minX && pt.x < b.maxX && pt.y > b.minY && pt.y < b.maxY;
          expect(insideBody).toBe(false);
        }
      }
    }

    // Power rail flags PS1+ (up) and PS1- (down) generated cleanly
    expect(scene.powerFlags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'PS1+', direction: 'up' }),
        expect.objectContaining({ label: 'PS1-', direction: 'down' }),
      ])
    );
  });

  it('separates tightly stacked breadboard components so schematic symbols never overlap', () => {
    const parts: PlacedPart[] = [
      { id: 'R1', deviceId: 'resistor', x: 200, y: 200, rotation: 0, properties: {} },
      { id: 'D1', deviceId: 'led', x: 205, y: 202, rotation: 0, properties: {} },
    ];
    const scene = routeSchematicCircuit(parts, [], DEVICE_MAP);
    const [rNode, dNode] = scene.nodes;
    const sep = Math.hypot(rNode.x - dNode.x, rNode.y - dNode.y);
    expect(sep).toBeGreaterThanOrEqual(70);
  });

  it('renders circuit art and schematic symbols for all registered logic gates', () => {
    const logicGates = Object.values(DEVICE_MAP).filter((d) => d.category === 'Logic');
    expect(logicGates).toHaveLength(8);

    for (const def of logicGates) {
      const part: PlacedPart = {
        id: `p-${def.id}`,
        deviceId: def.id,
        x: 0,
        y: 0,
        rotation: 0,
        properties: { highVoltage: 5, threshold: 2.5 },
      };

      const art = renderDeviceArt(def.art, {
        device: def,
        part,
        isRunning: true,
        simOutput: {
          pinVoltages: { y: 5 },
          currents: {},
          logicInputs: def.pins.length === 2 ? { in: false } : { a: true, b: false },
          logicOutput: true,
        },
      });
      expect(art.bounds.maxX - art.bounds.minX).toBeGreaterThan(20);
      expect(art.element).toBeTruthy();

      const sym = getSchematicSymbol(def, part, {
        pinVoltages: { y: 5 },
        currents: {},
        logicOutput: true,
      }, true);
      for (const pin of def.pins) {
        expect(sym.pins[pin.id]).toBeDefined();
      }
      expect(sym.valueLabel).toBeTruthy();
    }
  });
});

it.each([
  ['arduino-uno', 'ATmega328P', 'd0'],
  ['rpi-pico', 'RP2040', 'vbus'],
])('keeps the right header on %s', (deviceId, label, pin) => {
  const symbol = getSchematicSymbol(DEVICE_MAP[deviceId], {
    id: 'U1', deviceId, x: 0, y: 0, rotation: 0, properties: {},
  });
  expect(symbol.valueLabel).toBe(label);
  expect(symbol.pins[pin].x).toBe(60);
});
