import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { validateDevicesRegistry } from '../../registry/deviceLoader';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { compileNetlist } from '../netlist';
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
  it('rejects an active matrix over budget without returning partial outputs', () => {
    const parts = Array.from({ length: 256 }, (_, i) => ({
      ...part(`r-${i}`, 'resistor'),
      x: 200 * i,
    }));
    const withinBudget = solveCircuit('Bench', parts.slice(0, -1), [], deviceMap);
    expect(withinBudget.converged).toBe(true);

    const overBudget = solveCircuit('Bench', parts, [], deviceMap);
    expect(overBudget.running).toBe(false);
    expect(overBudget.converged).toBe(false);
    expect(overBudget.componentOutputs).toEqual({});
    expect(overBudget.warnings).toContainEqual(expect.objectContaining({
      code: 'SIMULATION_LIMIT',
    }));
  });

  it('joins all three touching terminals in either insertion order', () => {
    const a = part('a', 'resistor');
    const b = part('b', 'resistor');
    const c = { ...part('c', 'resistor'), y: 40 };
    for (const parts of [[a,b,c], [c,b,a]]) {
      const nets = compileNetlist('test', parts, [], deviceMap).pinNetMap;
      expect(nets['a:1']).toBe(nets['c:2']);
      expect(nets['b:1']).toBe(nets['c:2']);
      expect(nets['a:2']).not.toBe(nets['b:2']);
    }
  });

  it('connects only touching pins, even on a tightly spaced header', () => {
    const sensor = part('s', 'ultrasonic-distance-sensor');
    const resistor = { ...part('r', 'resistor'), x: -3.75, y: 38 };
    const nets = () => compileNetlist('Contact', [sensor, resistor], [], deviceMap).pinNetMap;
    const connected = nets();
    expect(connected['r:2']).toBe(connected['s:vcc']);
    expect(new Set(deviceMap[sensor.deviceId].pins.map(pin => connected['s:' + pin.id])).size).toBe(4);
    resistor.y += 1;
    const separated = nets();
    expect(separated['r:2']).not.toBe(separated['s:vcc']);
  });

  it('maps every model in devices.json to a SIMULATION_MODELS handler', () => {
    for (const device of registry.devices) {
      expect(SIMULATION_MODELS[device.model]).toBeDefined();
      expect(typeof SIMULATION_MODELS[device.model].stamp).toBe('function');
    }
  });

  it('simulates the TMP36 voltage for the selected temperature', () => {
    const parts = [
      part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      part('temp', 'tmp36', { temperatureC: 30 }),
      part('load', 'resistor', { resistance: 100000 }),
    ];
    const wires = [
      wire('vcc', 'ps1', 'pos', 'temp', 'vcc'),
      wire('gnd', 'ps1', 'neg', 'temp', 'gnd'),
      wire('signal', 'temp', 'out', 'load', '1'),
      wire('return', 'load', '2', 'ps1', 'neg'),
    ];
    const result = solveCircuit('TMP36', parts, wires, deviceMap);
    expect(result.converged).toBe(true);
    expect(result.componentOutputs.temp.pinVoltages.out).toBeCloseTo(0.792, 2);
  });

  it('varies the LDR output with light and switches digital sensor outputs', () => {
    const parts = [
      part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      part('ldr', 'ldr-module', { lightLevel: 80 }),
      part('pir', 'pir-motion-sensor', { motionDetected: true }),
      part('load1', 'resistor', { resistance: 100000 }),
      part('load2', 'resistor', { resistance: 100000 }),
    ];
    const wires = [
      wire('ldr-vcc', 'ps1', 'pos', 'ldr', 'vcc'),
      wire('pir-vcc', 'ps1', 'pos', 'pir', 'vcc'),
      wire('ldr-gnd', 'ps1', 'neg', 'ldr', 'gnd'),
      wire('pir-gnd', 'ps1', 'neg', 'pir', 'gnd'),
      wire('ldr-signal', 'ldr', 'out', 'load1', '1'),
      wire('pir-signal', 'pir', 'out', 'load2', '1'),
      wire('load1-gnd', 'load1', '2', 'ps1', 'neg'),
      wire('load2-gnd', 'load2', '2', 'ps1', 'neg'),
    ];
    const result = solveCircuit('Sensors', parts, wires, deviceMap);
    expect(result.converged).toBe(true);
    expect(result.componentOutputs.ldr.pinVoltages.out).toBeCloseTo(3.96, 2);
    expect(result.componentOutputs.pir.pinVoltages.out).toBeCloseTo(4.95, 1);
  });

  it('models the two-lead photoresistor in a voltage divider', () => {
    const simulateAt = (lightLevel: number) => {
      const parts = [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
        part('ldr', 'photoresistor', { lightLevel }),
        part('pull-down', 'resistor', { resistance: 10000 }),
      ];
      const wires = [
        wire('ldr-vcc', 'ps1', 'pos', 'ldr', '1'),
        wire('ldr-a0', 'ldr', '2', 'pull-down', '1'),
        wire('a0-gnd', 'pull-down', '2', 'ps1', 'neg'),
      ];
      return solveCircuit('Photoresistor divider', parts, wires, deviceMap);
    };

    const dark = simulateAt(0);
    const bright = simulateAt(100);
    expect(dark.converged).toBe(true);
    expect(bright.converged).toBe(true);
    expect(dark.componentOutputs.ldr.pinVoltages['2']).toBeCloseTo(5 * 10_000 / 110_000, 2);
    expect(bright.componentOutputs.ldr.pinVoltages['2']).toBeCloseTo(5 * 10_000 / 11_000, 2);
  });

  it('switches the digital LDR output at its darkness threshold', () => {
    const simulateAt = (lightLevel: number) => {
      const parts = [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
        part('ldr', 'ldr-digital-module', { lightLevel, threshold: 50 }),
        part('ao-load', 'resistor', { resistance: 100000 }),
        part('do-load', 'resistor', { resistance: 100000 }),
      ];
      const wires = [
        wire('vcc', 'ps1', 'pos', 'ldr', 'vcc'),
        wire('gnd', 'ps1', 'neg', 'ldr', 'gnd'),
        wire('ao', 'ldr', 'ao', 'ao-load', '1'),
        wire('do', 'ldr', 'do', 'do-load', '1'),
        wire('ao-gnd', 'ao-load', '2', 'ps1', 'neg'),
        wire('do-gnd', 'do-load', '2', 'ps1', 'neg'),
      ];
      return solveCircuit('Digital LDR', parts, wires, deviceMap);
    };
    const dark = simulateAt(20);
    const bright = simulateAt(80);
    expect(dark.converged).toBe(true);
    expect(bright.converged).toBe(true);
    expect(dark.componentOutputs.ldr.pinVoltages.ao).toBeCloseTo(0.99, 1);
    expect(dark.componentOutputs.ldr.pinVoltages.do).toBeGreaterThan(4);
    expect(bright.componentOutputs.ldr.pinVoltages.ao).toBeCloseTo(3.96, 1);
    expect(bright.componentOutputs.ldr.pinVoltages.do).toBeCloseTo(0, 1);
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

  it('evaluates full truth tables for all 2-input and 1-input logic gates', () => {
    const twoInputCases: Array<{
      deviceId: string;
      expected: [boolean, boolean, boolean, boolean]; // (0,0), (0,1), (1,0), (1,1)
    }> = [
      { deviceId: 'and-gate', expected: [false, false, false, true] },
      { deviceId: 'or-gate', expected: [false, true, true, true] },
      { deviceId: 'nand-gate', expected: [true, true, true, false] },
      { deviceId: 'nor-gate', expected: [true, false, false, false] },
      { deviceId: 'xor-gate', expected: [false, true, true, false] },
      { deviceId: 'xnor-gate', expected: [true, false, false, true] },
    ];

    const inputs: Array<[boolean, boolean]> = [
      [false, false],
      [false, true],
      [true, false],
      [true, true],
    ];

    for (const { deviceId, expected } of twoInputCases) {
      inputs.forEach(([inA, inB], idx) => {
        const res = solveCircuit(
          `${deviceId}-${idx}`,
          [
            part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
            part('swA', 'switch', { closed: inA }),
            part('swB', 'switch', { closed: inB }),
            part('u1', deviceId),
          ],
          [
            wire('w1', 'ps1', 'pos', 'swA', '1'),
            wire('w2', 'swA', '2', 'u1', 'a'),
            wire('w3', 'ps1', 'pos', 'swB', '1'),
            wire('w4', 'swB', '2', 'u1', 'b'),
          ],
          deviceMap
        );

        expect(res.converged).toBe(true);
        expect(res.componentOutputs.u1.logicInputs).toEqual({ a: inA, b: inB });
        expect(res.componentOutputs.u1.logicOutput).toBe(expected[idx]);
        expect(res.componentOutputs.u1.pinVoltages.y).toBeCloseTo(
          expected[idx] ? 5 : 0,
          1
        );
      });
    }

    const singleInputCases: Array<{ deviceId: string; expected: [boolean, boolean] }> = [
      { deviceId: 'not-gate', expected: [true, false] },
      { deviceId: 'buffer-gate', expected: [false, true] },
    ];

    for (const { deviceId, expected } of singleInputCases) {
      [false, true].forEach((inVal, idx) => {
        const res = solveCircuit(
          `${deviceId}-${idx}`,
          [
            part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
            part('sw1', 'switch', { closed: inVal }),
            part('u1', deviceId),
          ],
          [
            wire('w1', 'ps1', 'pos', 'sw1', '1'),
            wire('w2', 'sw1', '2', 'u1', 'in'),
          ],
          deviceMap
        );

        expect(res.converged).toBe(true);
        expect(res.componentOutputs.u1.logicInputs).toEqual({ in: inVal });
        expect(res.componentOutputs.u1.logicOutput).toBe(expected[idx]);
        expect(res.componentOutputs.u1.pinVoltages.y).toBeCloseTo(
          expected[idx] ? 5 : 0,
          1
        );
      });
    }
  });

  it('propagates cascaded logic gates to drive LEDs and respects supply state & overcurrent', () => {
    // Half-adder: Sum = A XOR B, Carry = A AND B, with A=1, B=1 -> Sum=0, Carry=1 (LED lights)
    const halfAdder = solveCircuit(
      'Half Adder 1+1',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
        part('swA', 'switch', { closed: true }),
        part('swB', 'switch', { closed: true }),
        part('uSum', 'xor-gate'),
        part('uCarry', 'and-gate'),
        part('rCarry', 'resistor', { resistance: 150, powerRating: 0.25 }),
        part('dCarry', 'led', { color: 'green', forwardVoltage: 2, maxCurrent: 0.02 }),
        part('uInv', 'not-gate'),
      ],
      [
        wire('w1', 'ps1', 'pos', 'swA', '1'),
        wire('w2', 'ps1', 'pos', 'swB', '1'),
        wire('w3', 'swA', '2', 'uSum', 'a'),
        wire('w4', 'swB', '2', 'uSum', 'b'),
        wire('w5', 'swA', '2', 'uCarry', 'a'),
        wire('w6', 'swB', '2', 'uCarry', 'b'),
        wire('w7', 'uCarry', 'y', 'rCarry', '1'),
        wire('w8', 'rCarry', '2', 'dCarry', 'anode'),
        wire('w9', 'dCarry', 'cathode', 'ps1', 'neg'),
        wire('w10', 'uSum', 'y', 'uInv', 'in'),
      ],
      deviceMap
    );

    expect(halfAdder.converged).toBe(true);
    expect(halfAdder.componentOutputs.uSum.logicOutput).toBe(false);
    expect(halfAdder.componentOutputs.uCarry.logicOutput).toBe(true);
    expect(halfAdder.componentOutputs.uInv.logicOutput).toBe(true);
    expect(halfAdder.componentOutputs.dCarry.ledBrightness).toBeGreaterThan(0.5);
    expect(halfAdder.warnings).toEqual([]);

    // Supply turned OFF de-energizes logic gate outputs
    const poweredOff = solveCircuit(
      'Supply Off',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: false }),
        part('u1', 'not-gate'),
      ],
      [wire('w1', 'u1', 'in', 'ps1', 'neg')],
      deviceMap
    );
    expect(poweredOff.converged).toBe(true);
    expect(poweredOff.componentOutputs.u1.logicOutput).toBe(false);
    expect(poweredOff.componentOutputs.u1.pinVoltages.y).toBeCloseTo(0, 4);

    // Output shorted directly to ground while HIGH triggers OVERCURRENT warning
    const shortedOut = solveCircuit(
      'Gate Output Short',
      [
        part('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
        part('u1', 'not-gate'),
      ],
      [
        wire('w1', 'u1', 'in', 'ps1', 'neg'),
        wire('w2', 'u1', 'y', 'ps1', 'neg'),
      ],
      deviceMap
    );
    expect(shortedOut.converged).toBe(true);
    expect(shortedOut.componentOutputs.u1.overcurrent).toBe(true);
    expect(
      shortedOut.warnings.some((w) => w.code === 'OVERCURRENT' && w.partIds?.includes('u1'))
    ).toBe(true);

    // Custom 3.3V logic highVoltage and 1.65V threshold
    const lowVoltageLogic = solveCircuit(
      '3.3V Logic',
      [
        part('ps1', 'power-supply', { voltage: 3.3, currentLimit: 1, on: true }),
        part('sw1', 'switch', { closed: true }),
        part('u1', 'buffer-gate', { highVoltage: 3.3, threshold: 1.65 }),
      ],
      [
        wire('w1', 'ps1', 'pos', 'sw1', '1'),
        wire('w2', 'sw1', '2', 'u1', 'in'),
      ],
      deviceMap
    );
    expect(lowVoltageLogic.converged).toBe(true);
    expect(lowVoltageLogic.componentOutputs.u1.logicOutput).toBe(true);
    expect(lowVoltageLogic.componentOutputs.u1.pinVoltages.y).toBeCloseTo(3.3, 1);
  });
});
