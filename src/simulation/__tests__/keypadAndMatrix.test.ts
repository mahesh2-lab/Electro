import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { renderDeviceArt } from '../../art/artRegistry';
import { getDevicePins, validateDevicesRegistry } from '../../registry/deviceLoader';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { getPinWorldPos } from '../../utils/geometry';
import { getSchematicSymbol } from '../../utils/schematicSymbols';
import { solveCircuit } from '../mnaSolver';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((d) => [d.id, d])
);

function makePart(
  id: string,
  deviceId: string,
  properties: Record<string, number | boolean | string> = {}
): PlacedPart {
  const def = deviceMap[deviceId];
  const defaults: Record<string, number | boolean | string> = {};
  for (const p of def.properties) {
    defaults[p.id] = p.default;
  }
  return {
    id,
    deviceId,
    x: 0,
    y: 0,
    rotation: 0,
    properties: { ...defaults, ...properties },
  };
}

function makeWire(
  id: string,
  p1: string,
  pin1: string,
  p2: string,
  pin2: string
): Wire {
  return {
    id,
    from: { partId: p1, pinId: pin1 },
    to: { partId: p2, pinId: pin2 },
    points: [],
    color: '#16a34a',
    style: 'orthogonal',
  };
}

describe('4x4 Matrix Keypad and 8x8 LED Matrix Display', () => {
  it('registers keypad-4x4 and led-matrix-8x8 with physical header spacing, SVG art, and schematic symbols', () => {
    const keypad = deviceMap['keypad-4x4'];
    const matrix = deviceMap['led-matrix-8x8'];

    expect(keypad).toBeDefined();
    expect(keypad.category).toBe('Input');
    expect(keypad.pins).toHaveLength(8);

    expect(matrix).toBeDefined();
    expect(matrix.category).toBe('Output');
    expect(matrix.pins).toHaveLength(16);

    for (const dev of [keypad, matrix]) {
      const part = makePart(dev.id, dev.id);
      for (const rot of [0, 90, 180, 270]) {
        const rotated = { ...part, x: 100, y: 120, rotation: rot };
        const pins = getDevicePins(dev, rotated).map(pin => getPinWorldPos(rotated, pin));
        expect(pins).toHaveLength(dev.pins.length);
        for (const [index, wp] of pins.entries()) {
          if (dev === matrix) {
            expect(Math.abs(wp.x % 5)).toBe(0);
            expect(Math.abs(wp.y % 5)).toBe(0);
          } else if (index > 0) {
            const previous = pins[index - 1];
            expect(Math.hypot(wp.x - previous.x, wp.y - previous.y)).toBe(8);
          }
        }
      }

      const art = renderDeviceArt(dev.art, {
        device: dev,
        part,
        isRunning: true,
      });
      expect(art.element).toBeTruthy();
      expect(art.bounds.maxX).toBeGreaterThan(art.bounds.minX);

      const sym = getSchematicSymbol(dev, part);
      expect(sym.element).toBeTruthy();
      expect(Object.keys(sym.pins)).toHaveLength(dev.pins.length);
    }
  });

  it('closes the exact row/column crosspoint on keypad-4x4 while isolating all other pins', () => {
    const baseParts = (pressedKey: string) => [
      makePart('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      makePart('kp1', 'keypad-4x4', { pressedKey }),
      makePart('rCol2', 'resistor', { resistance: 1000, powerRating: 0.25 }),
      makePart('rCol3', 'resistor', { resistance: 1000, powerRating: 0.25 }),
    ];
    const wires = [
      makeWire('w1', 'ps1', 'pos', 'kp1', 'r2'),
      makeWire('w2', 'ps1', 'pos', 'kp1', 'r4'),
      makeWire('w3', 'kp1', 'c2', 'rCol2', '1'),
      makeWire('w4', 'rCol2', '2', 'ps1', 'neg'),
      makeWire('w5', 'kp1', 'c3', 'rCol3', '1'),
      makeWire('w6', 'rCol3', '2', 'ps1', 'neg'),
    ];

    // Released -> no column conducts
    const idleRes = solveCircuit('Keypad Idle', baseParts(''), wires, deviceMap);
    expect(idleRes.converged).toBe(true);
    expect(idleRes.componentOutputs.kp1.pinVoltages.c2).toBeCloseTo(0, 4);
    expect(idleRes.componentOutputs.kp1.pinVoltages.c3).toBeCloseTo(0, 4);

    // Key '5' (row 2, col 2) -> c2 rises to ~5V while c3 stays ~0V
    const key5Res = solveCircuit('Keypad Key 5', baseParts('5'), wires, deviceMap);
    expect(key5Res.converged).toBe(true);
    expect(key5Res.componentOutputs.kp1.pinVoltages.c2).toBeGreaterThan(4.9);
    expect(key5Res.componentOutputs.kp1.pinVoltages.c3).toBeCloseTo(0, 4);

    // Key '#' (row 4, col 3) -> c3 rises to ~5V while c2 returns to ~0V
    const keyHashRes = solveCircuit('Keypad Key #', baseParts('#'), wires, deviceMap);
    expect(keyHashRes.converged).toBe(true);
    expect(keyHashRes.componentOutputs.kp1.pinVoltages.c3).toBeGreaterThan(4.9);
    expect(keyHashRes.componentOutputs.kp1.pinVoltages.c2).toBeCloseTo(0, 4);
  });

  it('illuminates only targeted (row, col) pixels on led-matrix-8x8 and flags overcurrent', () => {
    const parts = [
      makePart('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      makePart('mat1', 'led-matrix-8x8', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      makePart('rRow1', 'resistor', { resistance: 220, powerRating: 0.25 }),
      makePart('rRow5', 'resistor', { resistance: 220, powerRating: 0.25 }),
    ];
    const wires = [
      makeWire('w1', 'ps1', 'pos', 'rRow1', '1'),
      makeWire('w2', 'rRow1', '2', 'mat1', 'r1'),
      makeWire('w3', 'ps1', 'pos', 'rRow5', '1'),
      makeWire('w4', 'rRow5', '2', 'mat1', 'r5'),
      makeWire('w5', 'mat1', 'c2', 'ps1', 'neg'),
      makeWire('w6', 'mat1', 'c7', 'ps1', 'neg'),
    ];

    const res = solveCircuit('8x8 Matrix Pattern', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.warnings).toEqual([]);

    const leds = res.componentOutputs.mat1.matrixLeds ?? [];
    expect(leds).toHaveLength(64);

    // Expected lit pixels: (row 0, col 1), (row 0, col 6), (row 4, col 1), (row 4, col 6)
    const expectedLit = new Set([0 * 8 + 1, 0 * 8 + 6, 4 * 8 + 1, 4 * 8 + 6]);
    leds.forEach((brightness, idx) => {
      if (expectedLit.has(idx)) {
        expect(brightness).toBeGreaterThan(0.25);
      } else {
        expect(brightness).toBe(0);
      }
    });

    // Direct 5V drive without current-limiting resistor triggers overcurrent warning
    const unsafeParts = [
      makePart('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      makePart('mat1', 'led-matrix-8x8', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
    ];
    const unsafeWires = [
      makeWire('wu1', 'ps1', 'pos', 'mat1', 'r1'),
      makeWire('wu2', 'mat1', 'c1', 'ps1', 'neg'),
    ];
    const overRes = solveCircuit('8x8 Matrix Overcurrent', unsafeParts, unsafeWires, deviceMap);
    expect(overRes.warnings.some((w) => w.code === 'OVERCURRENT')).toBe(true);
    expect(overRes.componentOutputs.mat1.overcurrent).toBe(true);
  });

  it('connects keypad-4x4 key press directly through led-matrix-8x8 pixels', () => {
    const parts = [
      makePart('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      makePart('kp1', 'keypad-4x4', { pressedKey: 'A' }),
      makePart('rLim', 'resistor', { resistance: 220, powerRating: 0.25 }),
      makePart('mat1', 'led-matrix-8x8', { color: 'green', forwardVoltage: 2.2, maxCurrent: 0.02 }),
    ];
    const wires = [
      makeWire('w1', 'ps1', 'pos', 'kp1', 'r1'),
      makeWire('w2', 'kp1', 'c4', 'rLim', '1'),
      makeWire('w3', 'rLim', '2', 'mat1', 'r3'),
      makeWire('w4', 'mat1', 'c4', 'ps1', 'neg'),
    ];

    const res = solveCircuit('Keypad -> Matrix', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    const leds = res.componentOutputs.mat1.matrixLeds ?? [];
    expect(leds[2 * 8 + 3]).toBeGreaterThan(0.5);
    expect(leds[0]).toBe(0);
  });
});
