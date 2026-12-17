import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import { renderDeviceArt } from '../../art/artRegistry';
import { getDevicePins, validateDevicesRegistry } from '../../registry/deviceLoader';
import { solveCircuit } from '../../simulation/mnaSolver';
import { useCircuitStore } from '../../store/useCircuitStore';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import {
  BREADBOARD_SIZES,
  BreadboardSize,
  generateBreadboardPins,
} from '../breadboard';
import { getPinWorldPos } from '../geometry';
import { routeSchematicCircuit } from '../schematicLayout';
import { getSchematicSymbol } from '../schematicSymbols';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((d) => [d.id, d])
);

const ALL_SIZES: BreadboardSize[] = ['mini', 'half', 'full', 'large'];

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

describe('Breadboard components (4 sizes + integrated power supply)', () => {
  it('registers breadboard and breadboard-power in devices.json under Prototyping', () => {
    const bb = deviceMap.breadboard;
    const bbPwr = deviceMap['breadboard-power'];
    expect(bb).toBeDefined();
    expect(bb.category).toBe('Prototyping');
    expect(bb.model).toBe('breadboard');

    expect(bbPwr).toBeDefined();
    expect(bbPwr.category).toBe('Prototyping');
    expect(bbPwr.model).toBe('breadboardSupply');

    const sizeProp = bb.properties.find((p) => p.id === 'size');
    expect(sizeProp?.options?.map((o) => o.value)).toEqual(['mini', 'half', 'full', 'large']);
  });

  it('generates exact pin counts, unique IDs, and 5px-grid coordinates for all 4 sizes', () => {
    const expectedPlainCounts: Record<BreadboardSize, number> = {
      mini: 170,
      half: 420,
      full: 830,
      large: 1660,
    };
    const expectedSupplyCounts: Record<BreadboardSize, number> = {
      mini: 180, // 170 tie-points + 2x5 power output bus
      half: 420,
      full: 830,
      large: 1660,
    };

    for (const size of ALL_SIZES) {
      expect(BREADBOARD_SIZES[size]).toBeDefined();

      const plainPart = makePart('bb', 'breadboard', { size });
      const plainPins = getDevicePins(deviceMap.breadboard, plainPart);
      expect(plainPins).toHaveLength(expectedPlainCounts[size]);
      expect(new Set(plainPins.map((p) => p.id)).size).toBe(plainPins.length);

      const supplyPart = makePart('bbp', 'breadboard-power', { size });
      const supplyPins = getDevicePins(deviceMap['breadboard-power'], supplyPart);
      expect(supplyPins).toHaveLength(expectedSupplyCounts[size]);
      expect(new Set(supplyPins.map((p) => p.id)).size).toBe(supplyPins.length);
    }

    expect(BREADBOARD_SIZES.half.bodyWidth).toBe(330);
    expect(BREADBOARD_SIZES.half.bodyHeight).toBe(212);
    const halfPins = Object.fromEntries(
      generateBreadboardPins('half', false).map((p) => [p.id, p])
    );
    expect(halfPins.tp_n1).toMatchObject({ x: -145, y: -95 });
    expect(halfPins.tp_p1).toMatchObject({ x: -145, y: -85 });
    expect(halfPins.j1).toMatchObject({ x: -145, y: -55 });
    expect(halfPins.f1).toMatchObject({ x: -145, y: -15 });
    expect(halfPins.e1).toMatchObject({ x: -145, y: 15 });
    expect(halfPins.a1).toMatchObject({ x: -145, y: 55 });
    expect(halfPins.bp_n1).toMatchObject({ x: -145, y: 85 });
    expect(halfPins.bp_p1).toMatchObject({ x: -145, y: 95 });
    expect(halfPins.a30).toMatchObject({ x: 145, y: 55 });

    for (const size of ALL_SIZES) {
      const supplyPart = makePart('bbp', 'breadboard-power', { size });
      for (const rot of [0, 90, 180, 270]) {
        const rotated = { ...supplyPart, x: 100, y: 120, rotation: rot };
        for (const pin of generateBreadboardPins(size, true)) {
          const wp = getPinWorldPos(rotated, pin);
          expect(Math.abs(wp.x % 5)).toBe(0);
          expect(Math.abs(wp.y % 5)).toBe(0);
        }
      }
    }
  });

  it('renders SVG art cleanly for all 4 sizes and both variants', () => {
    for (const size of ALL_SIZES) {
      const bb = makePart('bb', 'breadboard', { size });
      const bbArt = renderDeviceArt(deviceMap.breadboard.art, {
        device: deviceMap.breadboard,
        part: bb,
      });
      expect(bbArt.bounds.maxX).toBeGreaterThan(bbArt.bounds.minX);
      expect(bbArt.element).toBeTruthy();

      const bbp = makePart('bbp', 'breadboard-power', {
        size,
        powerOn: true,
        topRailVoltage: '5',
        bottomRailVoltage: '3.3',
      });
      const bbpArt = renderDeviceArt(deviceMap['breadboard-power'].art, {
        device: deviceMap['breadboard-power'],
        part: bbp,
        isRunning: true,
        simOutput: { pinVoltages: {}, currents: {}, supplyVoltage: 5, supplyMode: 'CV' },
      });
      expect(bbpArt.bounds.minX).toBeLessThan(bbArt.bounds.minX);
      expect(bbpArt.element).toBeTruthy();
    }
  });

  it('conducts current through breadboard strips and isolates separate columns/rows', () => {
    const parts = [
      makePart('ps1', 'power-supply', { voltage: 5, currentLimit: 1, on: true }),
      makePart('bb1', 'breadboard', { size: 'half' }),
      makePart('r1', 'resistor', { resistance: 220, powerRating: 0.5 }),
      makePart('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
    ];
    const wires = [
      makeWire('w1', 'ps1', 'pos', 'bb1', 'tp_p1'),
      makeWire('w2', 'bb1', 'tp_p15', 'bb1', 'a5'),
      makeWire('w3', 'bb1', 'e5', 'r1', '1'),
      makeWire('w4', 'r1', '2', 'bb1', 'f5'),
      makeWire('w5', 'bb1', 'j5', 'd1', 'anode'),
      makeWire('w6', 'd1', 'cathode', 'bb1', 'bp_n5'),
      makeWire('w7', 'bb1', 'bp_n20', 'ps1', 'neg'),
    ];

    const res = solveCircuit('Breadboard Routing', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(res.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.5);
    expect(res.componentOutputs.r1.currents['1']).toBeCloseTo((5 - 2) / 220, 2);

    // Adjacent column a6 and opposing rail tp_n1 are isolated (0 V)
    expect(res.componentOutputs.bb1.pinVoltages.a6).toBeCloseTo(0, 4);
    expect(res.componentOutputs.bb1.pinVoltages.tp_n1).toBeCloseTo(0, 4);
  });

  it('energizes top (5V) and bottom (3.3V) rails independently on Breadboard (Power Supply)', () => {
    const parts = [
      makePart('bbp1', 'breadboard-power', {
        size: 'full',
        powerOn: true,
        topRailVoltage: '5',
        bottomRailVoltage: '3.3',
        currentLimit: 0.7,
      }),
      makePart('rTop', 'resistor', { resistance: 1000, powerRating: 0.25 }),
      makePart('rBot', 'resistor', { resistance: 1000, powerRating: 0.25 }),
    ];
    const wires = [
      makeWire('w1', 'bbp1', 'tp_p10', 'rTop', '1'),
      makeWire('w2', 'rTop', '2', 'bbp1', 'tp_n10'),
      makeWire('w3', 'bbp1', 'bp_p25', 'rBot', '1'),
      makeWire('w4', 'rBot', '2', 'bbp1', 'bp_n25'),
    ];

    const res = solveCircuit('MB102 Dual Rail', parts, wires, deviceMap);
    expect(res.converged).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(res.componentOutputs.bbp1.supplyMode).toBe('CV');
    expect(res.componentOutputs.bbp1.pinVoltages.tp_p40).toBeCloseTo(5.0, 2);
    expect(res.componentOutputs.bbp1.pinVoltages.bp_p40).toBeCloseTo(3.3, 2);
    expect(res.componentOutputs.rTop.currents['1']).toBeCloseTo(0.005, 4);
    expect(res.componentOutputs.rBot.currents['1']).toBeCloseTo(0.0033, 4);
  });

  it('supports Mini (170) with integrated power supply and turns off when powerOn is false', () => {
    const partsOn = [
      makePart('bbp1', 'breadboard-power', {
        size: 'mini',
        powerOn: true,
        topRailVoltage: '3.3',
        currentLimit: 0.7,
      }),
      makePart('r1', 'resistor', { resistance: 330, powerRating: 0.25 }),
    ];
    const wires = [
      makeWire('w1', 'bbp1', 'pwr_p1', 'bbp1', 'a3'),
      makeWire('w2', 'bbp1', 'e3', 'r1', '1'),
      makeWire('w3', 'r1', '2', 'bbp1', 'pwr_n4'),
    ];

    const resOn = solveCircuit('Mini + Supply ON', partsOn, wires, deviceMap);
    expect(resOn.converged).toBe(true);
    expect(resOn.componentOutputs.bbp1.supplyMode).toBe('CV');
    expect(resOn.componentOutputs.r1.currents['1']).toBeCloseTo(0.01, 3);

    const partsOff = [
      makePart('bbp1', 'breadboard-power', {
        size: 'mini',
        powerOn: false,
        topRailVoltage: '3.3',
        currentLimit: 0.7,
      }),
      makePart('r1', 'resistor', { resistance: 330, powerRating: 0.25 }),
    ];
    const resOff = solveCircuit('Mini + Supply OFF', partsOff, wires, deviceMap);
    expect(resOff.componentOutputs.bbp1.supplyMode).toBe('OFF');
    expect(resOff.componentOutputs.r1.currents['1']).toBeCloseTo(0, 5);
  });

  it('detects short circuits and current-limit overload on Breadboard (Power Supply)', () => {
    const shortParts = [
      makePart('bbp1', 'breadboard-power', {
        size: 'half',
        powerOn: true,
        topRailVoltage: '5',
        bottomRailVoltage: '0',
        currentLimit: 0.7,
      }),
    ];
    const shortWires = [makeWire('w1', 'bbp1', 'tp_p1', 'bbp1', 'tp_n1')];
    const shortRes = solveCircuit('MB102 Short', shortParts, shortWires, deviceMap);
    expect(shortRes.warnings.some((w) => w.code === 'SHORT_CIRCUIT')).toBe(true);
    expect(shortRes.componentOutputs.bbp1.overcurrent).toBe(true);

    const ocParts = [
      makePart('bbp1', 'breadboard-power', {
        size: 'half',
        powerOn: true,
        topRailVoltage: '5',
        bottomRailVoltage: '0',
        currentLimit: 0.5,
      }),
      makePart('r1', 'resistor', { resistance: 2, powerRating: 20 }),
    ];
    const ocWires = [
      makeWire('w1', 'bbp1', 'tp_p1', 'r1', '1'),
      makeWire('w2', 'r1', '2', 'bbp1', 'tp_n1'),
    ];
    const ocRes = solveCircuit('MB102 CC', ocParts, ocWires, deviceMap);
    expect(ocRes.converged).toBe(true);
    expect(ocRes.componentOutputs.bbp1.supplyMode).toBe('CC');
    expect(ocRes.componentOutputs.bbp1.supplyCurrent).toBeCloseTo(0.5, 2);
    expect(ocRes.warnings.some((w) => w.code === 'OVERCURRENT')).toBe(true);
  });

  it('solves Large (1660 pts) breadboard quickly and routes compact schematic symbols', () => {
    const parts = [
      makePart('bbp1', 'breadboard-power', {
        size: 'large',
        powerOn: true,
        topRailVoltage: '5',
        bottomRailVoltage: '3.3',
        currentLimit: 0.7,
      }),
      makePart('r1', 'resistor', { resistance: 1000, powerRating: 0.25 }),
    ];
    const wires = [
      makeWire('w1', 'bbp1', '2_tp_p10', 'r1', '1'),
      makeWire('w2', 'r1', '2', 'bbp1', '2_tp_n10'),
    ];

    const t0 = performance.now();
    const res = solveCircuit('Large 1660 Solve', parts, wires, deviceMap);
    const elapsed = performance.now() - t0;
    expect(res.converged).toBe(true);
    expect(res.componentOutputs.r1.currents['1']).toBeCloseTo(0.005, 3);
    expect(elapsed).toBeLessThan(200);

    const sym = getSchematicSymbol(
      deviceMap['breadboard-power'],
      parts[0],
      res.componentOutputs.bbp1,
      true,
      new Set(['2_tp_p10', '2_tp_n10'])
    );
    expect(Object.keys(sym.pins)).toEqual(['2_tp_p10', '2_tp_n10']);
    const scene = routeSchematicCircuit(parts, wires, deviceMap, res, true);
    expect(scene.nodes).toHaveLength(2);
    expect(scene.wires).toHaveLength(2);
  });

  it('prunes wires referencing removed pins when resizing a breadboard in the store', () => {
    const store = useCircuitStore.getState();
    store.resetProject();
    store.setDevices(registry.devices);

    const bb = store.addPart('breadboard', 200, 200)!;
    store.updatePartProperty(bb.id, 'size', 'full');
    const r = store.addPart('resistor', 400, 200)!;
    // Connect to col 50 (only exists on full/large, not on mini!)
    store.addWire({ partId: bb.id, pinId: 'a50' }, { partId: r.id, pinId: '1' }, []);
    // Also connect to a5 (exists on mini!)
    store.addWire({ partId: bb.id, pinId: 'a5' }, { partId: r.id, pinId: '2' }, []);
    expect(useCircuitStore.getState().wires).toHaveLength(2);

    store.updatePartProperty(bb.id, 'size', 'mini');
    const remaining = useCircuitStore.getState().wires;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].from.pinId).toBe('a5');
  });
});
