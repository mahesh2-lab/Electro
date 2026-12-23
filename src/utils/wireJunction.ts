import type { DeviceDefinition, PlacedPart } from '../types/circuit';

export const WIRE_JUNCTION_DEVICE_ID = 'wire-junction';
export const WIRE_JUNCTION_PIN_ID = 'j';
export const WIRE_JUNCTION_MODEL = 'wireJunction';

export const WIRE_JUNCTION_DEVICE: DeviceDefinition = {
  id: WIRE_JUNCTION_DEVICE_ID,
  name: 'Wire Junction',
  category: 'Interconnect',
  refPrefix: 'J',
  model: WIRE_JUNCTION_MODEL,
  art: 'art/wire-junction.svg',
  pins: [{ id: WIRE_JUNCTION_PIN_ID, name: 'Junction', x: 0, y: 0 }],
  properties: [],
};

export function isWireJunction(part: Pick<PlacedPart, 'deviceId'>): boolean {
  return part.deviceId === WIRE_JUNCTION_DEVICE_ID;
}
