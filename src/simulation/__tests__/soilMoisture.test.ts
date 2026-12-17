import { describe, expect, it } from 'vitest';
import rawRegistry from '../../../devices.json';
import type { DeviceDefinition, PlacedPart, Wire } from '../../types/circuit';
import { validateDevicesRegistry } from '../../registry/deviceLoader';
import { solveCircuit } from '../mnaSolver';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((device) => [device.id, device])
);

function part(id: string, deviceId: string, properties: Record<string, string | number | boolean> = {}): PlacedPart {
  const device = deviceMap[deviceId];
  const defaults = Object.fromEntries((device?.properties ?? []).map((property) => [property.id, property.default]));
  return { id, deviceId, x: 0, y: 0, rotation: 0, properties: { ...defaults, ...properties } };
}

function wire(id: string, fromPart: string, fromPin: string, toPart: string, toPin: string): Wire {
  return {
    id,
    from: { partId: fromPart, pinId: fromPin },
    to: { partId: toPart, pinId: toPin },
    points: [],
    color: '#16a34a',
    style: 'curved',
  };
}

function solveAtMoisture(moisture: number) {
  return solveCircuit(
    'Soil sensor verification',
    [
      part('u1', 'arduino-uno'),
      part('soil', 'soil-moisture-sensor', { moisture }),
      part('lcd1', 'i2c-lcd-16x2'),
    ],
    [
      wire('soil-vcc', 'soil', 'vcc', 'u1', '5v'),
      wire('soil-gnd', 'soil', 'gnd', 'u1', 'gnd1'),
      wire('soil-sig', 'soil', 'sig', 'u1', 'a0'),
      wire('lcd-sda', 'u1', 'a4', 'lcd1', 'sda'),
      wire('lcd-scl', 'u1', 'a5', 'lcd1', 'scl'),
      wire('lcd-vcc', 'lcd1', 'vcc', 'u1', '5v'),
      wire('lcd-gnd', 'lcd1', 'gnd', 'u1', 'gnd2'),
    ],
    deviceMap
  );
}

describe('soil moisture sensor ADC path', () => {
  it('produces a live Arduino A0 voltage without shorting the 5V rail', () => {
    const dry = solveAtMoisture(0);
    const wet = solveAtMoisture(100);
    const dryA0 = dry.componentOutputs.u1.pinVoltages.a0 ?? 0;
    const wetA0 = wet.componentOutputs.u1.pinVoltages.a0 ?? 0;

    expect(dry.converged).toBe(true);
    expect(wet.converged).toBe(true);
    expect(dryA0).toBeGreaterThan(2.5);
    expect(wetA0).toBeGreaterThan(0.5);
    expect(wetA0).toBeLessThan(dryA0);
    expect(dry.warnings.some((warning) => /regulator current/.test(warning.message))).toBe(false);
    expect(wet.warnings.some((warning) => /regulator current/.test(warning.message))).toBe(false);
  });
});
