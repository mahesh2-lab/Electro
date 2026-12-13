import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { validateDevicesRegistry } from '../../registry/deviceLoader';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { solveCircuit } from '../mnaSolver';
import { SIMULATION_MODELS } from '../models';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((d) => [d.id, d])
);

function part(
  id: string,
  deviceId: string,
  properties: Record<string, number | boolean | string> = {}
): PlacedPart {
  const def = deviceMap[deviceId];
  const defaults: Record<string, number | boolean | string> = {};
  if (def) {
    for (const p of def.properties) {
      defaults[p.id] = p.default;
    }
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

function wire(
  id: string,
  p1Id: string,
  pin1: string,
  p2Id: string,
  pin2: string
): Wire {
  return {
    id,
    from: { partId: p1Id, pinId: pin1 },
    to: { partId: p2Id, pinId: pin2 },
    points: [],
    color: '#16a34a',
    style: 'orthogonal',
  };
}

describe('MNA DC Circuit Solver (devices.json registry)', () => {
  it('maps every model in devices.json to a SIMULATION_MODELS handler', () => {
    for (const device of registry.devices) {
      expect(SIMULATION_MODELS[device.model]).toBeDefined();
      expect(typeof SIMULATION_MODELS[device.model].stamp).toBe('function');
    }
  });

  it('operates benchSupply in CV mode when load current is below limit', () => {
    const parts = [
      part('ps1', 'power-supply', { voltage: 12, currentLimit: 2, on: true }),
      part('r1', 'resistor', { resistance: 24, powerRating: 10 }),
    ];
    const wires = [
      wire('w1', 'ps1', 'pos', 'r1', '1'),
      wire('w2', 'r1', '2', 'ps1', 'neg'),
    ];
    const res = solveCircuit('CV Mode', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.componentOutputs.ps1.supplyMode).toBe('CV');
    expect(res.componentOutputs.ps1.supplyVoltage).toBeCloseTo(12.0, 1);
    expect(res.componentOutputs.ps1.supplyCurrent).toBeCloseTo(0.5, 2);
    expect(res.componentOutputs.r1.currents['1']).toBeCloseTo(0.5, 2);
  });

  it('operates benchSupply in CC mode: holds current at limit and lowers voltage', () => {
    // 12V set, 1.5A limit, 4 ohm load wants 3A -> lowers V to 1.5A * 4ohm = 6.0V
    const parts = [
      part('ps1', 'power-supply', { voltage: 12, currentLimit: 1.5, on: true }),
      part('r1', 'resistor', { resistance: 4, powerRating: 20 }),
    ];
    const wires = [
      wire('w1', 'ps1', 'pos', 'r1', '1'),
      wire('w2', 'r1', '2', 'ps1', 'neg'),
    ];
    const res = solveCircuit('CC Mode', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.componentOutputs.ps1.supplyMode).toBe('CC');
    expect(res.componentOutputs.ps1.supplyCurrent).toBeCloseTo(1.5, 2);
    expect(res.componentOutputs.ps1.supplyVoltage).toBeCloseTo(6.0, 1);
    expect(res.warnings.some((w) => w.code === 'OVERCURRENT')).toBe(true);
  });

  it('turns off benchSupply output when on is false', () => {
    const parts = [
      part('ps1', 'power-supply', { voltage: 12, currentLimit: 2, on: false }),
      part('r1', 'resistor', { resistance: 100, powerRating: 1 }),
    ];
    const wires = [
      wire('w1', 'ps1', 'pos', 'r1', '1'),
      wire('w2', 'r1', '2', 'ps1', 'neg'),
    ];
    const res = solveCircuit('OFF Mode', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.componentOutputs.ps1.supplyMode).toBe('OFF');
    expect(res.componentOutputs.ps1.supplyVoltage).toBe(0);
    expect(res.componentOutputs.ps1.supplyCurrent).toBe(0);
    expect(Math.abs(res.componentOutputs.r1.currents['1'])).toBeLessThan(1e-5);
  });

  it('handles benchSupply short circuit and currentLimit === 0 safely', () => {
    // Low-resistance short circuit
    const shortRes = solveCircuit(
      'Short Resistor',
      [
        part('ps1', 'power-supply', { voltage: 12, currentLimit: 1.5, on: true }),
        part('r1', 'resistor', { resistance: 0.1, powerRating: 50 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(shortRes.converged).toBe(true);
    expect(shortRes.componentOutputs.ps1.supplyMode).toBe('CC');
    expect(shortRes.componentOutputs.ps1.supplyCurrent).toBeCloseTo(1.5, 2);
    expect(shortRes.componentOutputs.ps1.supplyVoltage).toBeCloseTo(0.15, 2);
    expect(shortRes.warnings.some((w) => w.code === 'SHORT_CIRCUIT')).toBe(true);

    // Direct terminal-to-terminal wire short
    const directShort = solveCircuit(
      'Direct Wire Short',
      [part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true })],
      [wire('w1', 'ps1', 'pos', 'ps1', 'neg')],
      deviceMap
    );
    expect(directShort.converged).toBe(true);
    expect(directShort.componentOutputs.ps1.supplyMode).toBe('CC');
    expect(directShort.componentOutputs.ps1.supplyVoltage).toBe(0);
    expect(directShort.warnings.some((w) => w.code === 'SHORT_CIRCUIT')).toBe(true);

    // Zero current limit (0 A clamp -> 0 V, 0 A, no NaN)
    const zeroLimit = solveCircuit(
      'Zero Current Limit',
      [
        part('ps1', 'power-supply', { voltage: 10, currentLimit: 0, on: true }),
        part('r1', 'resistor', { resistance: 100, powerRating: 1 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(zeroLimit.converged).toBe(true);
    expect(zeroLimit.componentOutputs.ps1.supplyMode).toBe('CC');
    expect(zeroLimit.componentOutputs.ps1.supplyCurrent).toBe(0);
    expect(zeroLimit.componentOutputs.ps1.supplyVoltage).toBeCloseTo(0, 4);
    expect(Number.isFinite(zeroLimit.componentOutputs.r1.currents['1'])).toBe(true);
  });

  it('solves resistor divider and warns OVERPOWER when powerRating is exceeded', () => {
    const parts = [
      part('ps1', 'power-supply', { voltage: 10, currentLimit: 2, on: true }),
      part('r1', 'resistor', { resistance: 100, powerRating: 0.25 }), // 5^2/100 = 0.25W <= 0.25W (safe)
      part('r2', 'resistor', { resistance: 100, powerRating: 0.125 }), // 5^2/100 = 0.25W > 0.125W (OVERPOWER)
    ];
    const wires = [
      wire('w1', 'ps1', 'pos', 'r1', '1'),
      wire('w2', 'r1', '2', 'r2', '1'),
      wire('w3', 'r2', '2', 'ps1', 'neg'),
    ];
    const res = solveCircuit('Resistor Divider', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.componentOutputs.r2.pinVoltages['1']).toBeCloseTo(5.0, 1);
    expect(res.componentOutputs.r1.powerWatts).toBeCloseTo(0.25, 2);
    expect(res.componentOutputs.r2.powerWatts).toBeCloseTo(0.25, 2);
    expect(res.componentOutputs.r1.overcurrent).toBe(false);
    expect(res.componentOutputs.r2.overcurrent).toBe(true);
    expect(
      res.warnings.some((w) => w.code === 'OVERPOWER' && w.partIds?.includes('r2'))
    ).toBe(true);
    expect(
      res.warnings.some((w) => w.code === 'OVERPOWER' && w.partIds?.includes('r1'))
    ).toBe(false);
  });

  it('lights rgbLedCommonCathode channels independently and combined, and warns on overcurrent', () => {
    // 1. Red channel independently: 5V, R=150 -> ~20mA
    const redOnly = solveCircuit(
      'RGB Red',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 2, on: true }),
        part('r1', 'resistor', { resistance: 150, powerRating: 0.25 }),
        part('d1', 'led-rgb', { vfRed: 2.0, vfGreen: 3.0, vfBlue: 3.0, maxCurrent: 0.02 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'd1', 'r'),
        wire('w3', 'd1', 'k', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(redOnly.converged).toBe(true);
    expect(redOnly.componentOutputs.d1.currents.r).toBeGreaterThan(0.015);
    expect(redOnly.componentOutputs.d1.currents.r).toBeLessThan(0.023);
    expect(redOnly.componentOutputs.d1.rgbBrightness?.r).toBeGreaterThan(0.8);
    expect(redOnly.componentOutputs.d1.rgbBrightness?.g).toBe(0);
    expect(redOnly.componentOutputs.d1.rgbBrightness?.b).toBe(0);
    expect(redOnly.componentOutputs.d1.overcurrent).toBe(false);

    // 2. Green channel independently: 5V, R=100, vfGreen=3.0 -> ~20mA
    const greenOnly = solveCircuit(
      'RGB Green',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 2, on: true }),
        part('r1', 'resistor', { resistance: 100, powerRating: 0.25 }),
        part('d1', 'led-rgb', { vfRed: 2.0, vfGreen: 3.0, vfBlue: 3.0, maxCurrent: 0.02 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'd1', 'g'),
        wire('w3', 'd1', 'k', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(greenOnly.converged).toBe(true);
    expect(greenOnly.componentOutputs.d1.currents.g).toBeGreaterThan(0.015);
    expect(greenOnly.componentOutputs.d1.rgbBrightness?.g).toBeGreaterThan(0.8);
    expect(greenOnly.componentOutputs.d1.rgbBrightness?.r).toBe(0);
    expect(greenOnly.componentOutputs.d1.rgbBrightness?.b).toBe(0);

    // 3. Blue channel independently: 5V, R=100, vfBlue=3.0 -> ~20mA
    const blueOnly = solveCircuit(
      'RGB Blue',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 2, on: true }),
        part('r1', 'resistor', { resistance: 100, powerRating: 0.25 }),
        part('d1', 'led-rgb', { vfRed: 2.0, vfGreen: 3.0, vfBlue: 3.0, maxCurrent: 0.02 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'd1', 'b'),
        wire('w3', 'd1', 'k', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(blueOnly.converged).toBe(true);
    expect(blueOnly.componentOutputs.d1.currents.b).toBeGreaterThan(0.015);
    expect(blueOnly.componentOutputs.d1.rgbBrightness?.b).toBeGreaterThan(0.8);
    expect(blueOnly.componentOutputs.d1.rgbBrightness?.r).toBe(0);
    expect(blueOnly.componentOutputs.d1.rgbBrightness?.g).toBe(0);

    // 4. All 3 channels combined
    const combined = solveCircuit(
      'RGB Combined',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 2, on: true }),
        part('rr', 'resistor', { resistance: 150, powerRating: 0.25 }),
        part('rg', 'resistor', { resistance: 100, powerRating: 0.25 }),
        part('rb', 'resistor', { resistance: 100, powerRating: 0.25 }),
        part('d1', 'led-rgb', { vfRed: 2.0, vfGreen: 3.0, vfBlue: 3.0, maxCurrent: 0.02 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'rr', '1'),
        wire('w2', 'rr', '2', 'd1', 'r'),
        wire('w3', 'ps1', 'pos', 'rg', '1'),
        wire('w4', 'rg', '2', 'd1', 'g'),
        wire('w5', 'ps1', 'pos', 'rb', '1'),
        wire('w6', 'rb', '2', 'd1', 'b'),
        wire('w7', 'd1', 'k', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(combined.converged).toBe(true);
    const out = combined.componentOutputs.d1;
    expect(out.rgbBrightness?.r).toBeGreaterThan(0.8);
    expect(out.rgbBrightness?.g).toBeGreaterThan(0.8);
    expect(out.rgbBrightness?.b).toBeGreaterThan(0.8);
    expect(out.currents.k).toBeCloseTo(
      -(out.currents.r + out.currents.g + out.currents.b),
      5
    );
    expect(out.overcurrent).toBe(false);

    // 5. Overcurrent on red channel (exceeds maxCurrent * 1.15)
    const overRes = solveCircuit(
      'RGB Overcurrent',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 2, on: true }),
        part('r1', 'resistor', { resistance: 50, powerRating: 0.5 }),
        part('d1', 'led-rgb', { vfRed: 2.0, maxCurrent: 0.02 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'd1', 'r'),
        wire('w3', 'd1', 'k', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(overRes.converged).toBe(true);
    expect(overRes.componentOutputs.d1.currents.r).toBeGreaterThan(0.02 * 1.15);
    expect(overRes.componentOutputs.d1.overcurrent).toBe(true);
    expect(
      overRes.warnings.some((w) => w.code === 'OVERCURRENT' && w.partIds?.includes('d1'))
    ).toBe(true);
  });

  it('warns clearly when an unknown model name or missing power supply is encountered', () => {
    const unknownDev: DeviceDefinition = {
      id: 'mystery',
      name: 'Mystery Part',
      category: 'Test',
      refPrefix: 'U',
      model: 'nonExistentModel',
      art: 'art/mystery.svg',
      pins: [{ id: '1', name: 'Pin 1', x: 0, y: 0 }],
      properties: [],
    };
    const customMap = { ...deviceMap, mystery: unknownDev };
    const res = solveCircuit(
      'Unknown Model',
      [part('u1', 'mystery')],
      [],
      customMap
    );
    expect(res.warnings.some((w) => w.code === 'UNKNOWN_MODEL' && w.message.includes('nonExistentModel'))).toBe(true);
    expect(res.warnings.some((w) => w.code === 'MISSING_POWER')).toBe(true);
  });

  it('simulates basic electronics components: diode, led, switch, push-button, potentiometer, capacitor, npn-transistor, dc-motor, multimeter', () => {
    // LED + Switch + Resistor + Multimeter
    const ledCircuit = solveCircuit(
      'LED Switch Circuit',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
        part('sw1', 'switch', { closed: true }),
        part('r1', 'resistor', { resistance: 150, powerRating: 0.25 }),
        part('d1', 'led', { color: 'green', forwardVoltage: 2.0, maxCurrent: 0.02 }),
        part('mm1', 'multimeter', { mode: 'V' }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'sw1', '1'),
        wire('w2', 'sw1', '2', 'r1', '1'),
        wire('w3', 'r1', '2', 'd1', 'anode'),
        wire('w4', 'd1', 'cathode', 'ps1', 'neg'),
        wire('w5', 'mm1', 'pos', 'd1', 'anode'),
        wire('w6', 'mm1', 'com', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(ledCircuit.converged).toBe(true);
    expect(ledCircuit.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.7);
    expect(ledCircuit.componentOutputs.mm1.meterValue).toBeCloseTo(2.0, 0);

    // Potentiometer + Capacitor + Push Button
    const potRes = solveCircuit(
      'Potentiometer + Capacitor',
      [
        part('ps1', 'power-supply', { voltage: 10, currentLimit: 1, on: true }),
        part('pot1', 'potentiometer', { resistance: 10000, wiper: 25 }),
        part('pb1', 'push-button', { pressed: false }),
        part('c1', 'capacitor', { capacitance: 100e-6 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'pot1', 't1'),
        wire('w2', 'pot1', 't3', 'ps1', 'neg'),
        wire('w3', 'ps1', 'pos', 'c1', 'pos'),
        wire('w4', 'c1', 'neg', 'ps1', 'neg'),
        wire('w5', 'pot1', 'wiper', 'pb1', '1a'),
      ],
      deviceMap
    );
    expect(potRes.componentOutputs.pot1.pinVoltages.wiper).toBeCloseTo(7.5, 1);

    // Diode + DC Motor
    const motorRes = solveCircuit(
      'Motor + Diode',
      [
        part('ps1', 'power-supply', { voltage: 6.7, currentLimit: 2, on: true }),
        part('d1', 'diode', { forwardVoltage: 0.7, maxCurrent: 1.0 }),
        part('m1', 'dc-motor', { resistance: 12, kv: 1000 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'd1', 'anode'),
        wire('w2', 'd1', 'cathode', 'm1', 'pos'),
        wire('w3', 'm1', 'neg', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(motorRes.componentOutputs.m1.motorRpm).toBeGreaterThan(5000);

    // NPN Transistor in forward active
    const npnRes = solveCircuit(
      'NPN Active',
      [
        part('ps1', 'power-supply', { voltage: 10, currentLimit: 1, on: true }),
        part('rb', 'resistor', { resistance: 220000, powerRating: 0.25 }),
        part('rc', 'resistor', { resistance: 1000, powerRating: 0.25 }),
        part('q1', 'npn-transistor', { beta: 100, vbe: 0.7 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'rb', '1'),
        wire('w2', 'rb', '2', 'q1', 'b'),
        wire('w3', 'ps1', 'pos', 'rc', '1'),
        wire('w4', 'rc', '2', 'q1', 'c'),
        wire('w5', 'q1', 'e', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(npnRes.componentOutputs.q1.currents.c).toBeGreaterThan(0.0025);
    expect(npnRes.componentOutputs.q1.pinVoltages.c).toBeGreaterThan(3.0);
  });

  it('flags overcurrent/overload across LED, resistor, reverse-polarized capacitor, and overloaded motor', () => {
    const res = solveCircuit(
      'Overload Spark Test',
      [
        part('ps1', 'power-supply', { voltage: 12, currentLimit: 5, on: true }),
        part('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
        part('r1', 'resistor', { resistance: 150, powerRating: 0.25 }),
        part('c1', 'capacitor', { capacitance: 100e-6 }),
        part('m1', 'dc-motor', { resistance: 4, kv: 1000 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'd1', 'anode'),
        wire('w2', 'd1', 'cathode', 'r1', '2'),
        wire('w3', 'r1', '1', 'ps1', 'neg'),
        // Reverse-polarize capacitor across supply
        wire('w4', 'ps1', 'pos', 'c1', 'neg'),
        wire('w5', 'c1', 'pos', 'ps1', 'neg'),
        // Overload motor (12 V / 4 ohm = 3 A > 2 A)
        wire('w6', 'ps1', 'pos', 'm1', 'pos'),
        wire('w7', 'm1', 'neg', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(res.componentOutputs.d1.overcurrent).toBe(true);
    expect(res.componentOutputs.r1.overcurrent).toBe(true);
    expect(res.componentOutputs.c1.overcurrent).toBe(true);
    expect(res.componentOutputs.m1.overcurrent).toBe(true);
  });

  it('powers circuits from a 9V battery with internal resistance', () => {
    const res = solveCircuit(
      '9V Battery Load',
      [
        part('b1', 'battery-9v', { voltage: 9, internalResistance: 1.5 }),
        part('r1', 'resistor', { resistance: 88.5, powerRating: 2 }),
      ],
      [
        wire('w1', 'b1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'b1', 'neg'),
      ],
      deviceMap
    );
    expect(res.converged).toBe(true);
    expect(res.warnings.some((w) => w.code === 'MISSING_POWER')).toBe(false);
    // 9V / (1.5 + 88.5) = 0.1A; terminal V = 9 - 0.1*1.5 = 8.85V
    expect(res.componentOutputs.b1.supplyCurrent).toBeCloseTo(0.1, 2);
    expect(res.componentOutputs.b1.supplyVoltage).toBeCloseTo(8.85, 2);
  });

  it('supports AA/AAA battery pack count scaling and built-in switch', () => {
    const onRes = solveCircuit(
      '3x AA Battery Pack ON',
      [
        part('bp1', 'battery-pack', {
          count: '3',
          cellType: 'AA',
          builtInSwitch: 'yes',
          switchOn: true,
        }),
        part('r1', 'resistor', { resistance: 45, powerRating: 1 }),
      ],
      [
        wire('w1', 'bp1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'bp1', 'neg'),
      ],
      deviceMap
    );
    expect(onRes.converged).toBe(true);
    expect(onRes.componentOutputs.bp1.supplyMode).toBe('CV');
    // 3 * 1.5V = 4.5V across ~45 + 0.45 ohm -> ~4.45V
    expect(onRes.componentOutputs.bp1.supplyVoltage).toBeCloseTo(4.455, 2);

    const offRes = solveCircuit(
      '3x AA Battery Pack OFF',
      [
        part('bp1', 'battery-pack', {
          count: '3',
          cellType: 'AA',
          builtInSwitch: 'yes',
          switchOn: false,
        }),
        part('r1', 'resistor', { resistance: 45, powerRating: 1 }),
      ],
      [
        wire('w1', 'bp1', 'pos', 'r1', '1'),
        wire('w2', 'r1', '2', 'bp1', 'neg'),
      ],
      deviceMap
    );
    expect(offRes.converged).toBe(true);
    expect(offRes.componentOutputs.bp1.supplyMode).toBe('OFF');
    expect(offRes.componentOutputs.bp1.supplyVoltage).toBe(0);
    expect(Math.abs(offRes.componentOutputs.r1.currents['1'])).toBeLessThan(1e-5);
  });
});
