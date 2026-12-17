import type {
  DeviceDefinition,
  DevicePin,
  DeviceProperty,
  DevicesRegistryFile,
  PlacedPart,
  PropertyValue,
} from '../types/circuit';
import {
  generateBreadboardPins,
  parseBreadboardSize,
} from '../utils/breadboard';

const VALID_PROPERTY_TYPES = new Set<DeviceProperty['type']>([
  'number',
  'boolean',
  'select',
  'string',
]);

// Keep the electrical anchors aligned with the left-edge header drawn by
// renderI2cLcdArt. Older database rows still have the original bottom pins.
const I2C_LCD_PHYSICAL_PINS: DevicePin[] = [
  { id: 'vcc', name: 'VCC', x: -75.3175, y: -16.6857 },
  { id: 'gnd', name: 'GND', x: -75.3175, y: -21.3206 },
  { id: 'sda', name: 'SDA', x: -75.3175, y: -12.0508 },
  { id: 'scl', name: 'SCL', x: -75.3175, y: -7.416 },
];

const KEYPAD_PHYSICAL_PIN_X: Record<string, number> = {
  r1: -28,
  r2: -20,
  r3: -12,
  r4: -4,
  c1: 4,
  c2: 12,
  c3: 20,
  c4: 28,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(
  obj: Record<string, unknown>,
  field: string,
  context: string
): string {
  const val = obj[field];
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`${context} is missing required non-empty string field "${field}".`);
  }
  return val;
}

function validatePin(rawPin: unknown, index: number, deviceId: string, seenPinIds: Set<string>): DevicePin {
  const context = `Pin at index ${index} on device "${deviceId}"`;
  if (!isPlainObject(rawPin)) {
    throw new Error(`${context} must be an object.`);
  }

  const id = assertNonEmptyString(rawPin, 'id', context);
  if (seenPinIds.has(id)) {
    throw new Error(`Duplicate pin id "${id}" on device "${deviceId}".`);
  }
  seenPinIds.add(id);

  const name = assertNonEmptyString(rawPin, 'name', `Pin "${id}" on device "${deviceId}"`);

  const { x, y } = rawPin;
  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw new Error(`Invalid pin "${id}" on device "${deviceId}": "x" must be a finite number.`);
  }
  if (typeof y !== 'number' || !Number.isFinite(y)) {
    throw new Error(`Invalid pin "${id}" on device "${deviceId}": "y" must be a finite number.`);
  }

  return { id, name, x, y };
}

function readOptionalNumericConstraint(
  rawProp: Record<string, unknown>,
  field: 'min' | 'max' | 'step',
  typedType: DeviceProperty['type'],
  propCtx: string,
  positiveOnly = false
): number | undefined {
  const rawVal = rawProp[field];
  if (rawVal === undefined) return undefined;
  if (typedType !== 'number') {
    throw new Error(`${propCtx} specifies "${field}" which is only valid for "number" properties.`);
  }
  if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || (positiveOnly && rawVal <= 0)) {
    throw new Error(
      `${propCtx} has invalid "${field}"; expected a finite${positiveOnly ? ' positive' : ''} number.`
    );
  }
  return rawVal;
}

function validateProperty(
  rawProp: unknown,
  index: number,
  deviceId: string,
  seenPropIds: Set<string>
): DeviceProperty {
  const context = `Property at index ${index} on device "${deviceId}"`;
  if (!isPlainObject(rawProp)) {
    throw new Error(`${context} must be an object.`);
  }

  const id = assertNonEmptyString(rawProp, 'id', context);
  if (seenPropIds.has(id)) {
    throw new Error(`Duplicate property id "${id}" on device "${deviceId}".`);
  }
  seenPropIds.add(id);

  const propCtx = `Property "${id}" on device "${deviceId}"`;
  const label = assertNonEmptyString(rawProp, 'label', propCtx);

  const type = rawProp.type;
  if (typeof type !== 'string' || !VALID_PROPERTY_TYPES.has(type as DeviceProperty['type'])) {
    throw new Error(
      `${propCtx} has invalid type "${String(type)}"; expected one of number, boolean, select, string.`
    );
  }
  const typedType = type as DeviceProperty['type'];

  let unit: string | undefined;
  if (rawProp.unit !== undefined) {
    if (typeof rawProp.unit !== 'string' || rawProp.unit.trim().length === 0) {
      throw new Error(`${propCtx} has invalid "unit"; when provided it must be a non-empty string.`);
    }
    unit = rawProp.unit;
  }

  const min = readOptionalNumericConstraint(rawProp, 'min', typedType, propCtx);
  const max = readOptionalNumericConstraint(rawProp, 'max', typedType, propCtx);
  if (min !== undefined && max !== undefined && min > max) {
    throw new Error(`${propCtx} has invalid range: min (${min}) cannot exceed max (${max}).`);
  }
  const step = readOptionalNumericConstraint(rawProp, 'step', typedType, propCtx, true);

  let options: { label: string; value: string }[] | undefined;
  if (typedType === 'select') {
    if (!Array.isArray(rawProp.options) || rawProp.options.length === 0) {
      throw new Error(`${propCtx} of type "select" must define a non-empty "options" array.`);
    }
    options = rawProp.options.map((opt, optIdx) => {
      if (!isPlainObject(opt)) {
        throw new Error(`${propCtx} option at index ${optIdx} must be an object.`);
      }
      const optLabel = assertNonEmptyString(opt, 'label', `${propCtx} option[${optIdx}]`);
      const optValue = opt.value;
      if (typeof optValue !== 'string') {
        throw new Error(`${propCtx} option[${optIdx}] is missing a string "value".`);
      }
      return { label: optLabel, value: optValue };
    });
  } else if (rawProp.options !== undefined) {
    throw new Error(`${propCtx} specifies "options" which is only valid for "select" properties.`);
  }

  const def = rawProp.default;
  if (def === undefined) {
    throw new Error(`${propCtx} is missing required "default" value.`);
  }

  if (typedType === 'number') {
    if (typeof def !== 'number' || !Number.isFinite(def)) {
      throw new Error(`${propCtx} default must be a finite number.`);
    }
    if (min !== undefined && def < min) {
      throw new Error(`${propCtx} default (${def}) is less than min (${min}).`);
    }
    if (max !== undefined && def > max) {
      throw new Error(`${propCtx} default (${def}) is greater than max (${max}).`);
    }
  } else if (typedType === 'boolean') {
    if (typeof def !== 'boolean') {
      throw new Error(`${propCtx} default must be a boolean.`);
    }
  } else if (typedType === 'string') {
    if (typeof def !== 'string') {
      throw new Error(`${propCtx} default must be a string.`);
    }
  } else if (typedType === 'select') {
    if (typeof def !== 'string' || !options!.some((o) => o.value === def)) {
      throw new Error(
        `${propCtx} default "${String(def)}" must match one of the option values.`
      );
    }
  }

  const result: DeviceProperty = {
    id,
    label,
    type: typedType,
    default: def as number | boolean | string,
  };
  if (unit !== undefined) result.unit = unit;
  if (min !== undefined) result.min = min;
  if (max !== undefined) result.max = max;
  if (step !== undefined) result.step = step;
  if (options !== undefined) result.options = options;
  if (rawProp.inputType !== undefined) {
    if (typedType !== 'string' || (rawProp.inputType !== 'text' && rawProp.inputType !== 'password')) {
      throw new Error(`${propCtx} has invalid "inputType"; expected text or password on a string property.`);
    }
    result.inputType = rawProp.inputType;
  }
  if (rawProp.description !== undefined) {
    if (typeof rawProp.description !== 'string') {
      throw new Error(`${propCtx} has invalid "description"; expected a string.`);
    }
    result.description = rawProp.description;
  }
  return result;
}

function validateDevice(
  rawDevice: unknown,
  index: number,
  seenDeviceIds: Set<string>
): DeviceDefinition {
  const baseContext = `Device at index ${index}`;
  if (!isPlainObject(rawDevice)) {
    throw new Error(`${baseContext} must be an object.`);
  }

  const id = assertNonEmptyString(rawDevice, 'id', baseContext);
  if (seenDeviceIds.has(id)) {
    throw new Error(`Duplicate device id "${id}" in devices registry.`);
  }
  seenDeviceIds.add(id);

  const devContext = `Device "${id}"`;
  const name = assertNonEmptyString(rawDevice, 'name', devContext);
  const category = assertNonEmptyString(rawDevice, 'category', devContext);
  const refPrefix = assertNonEmptyString(rawDevice, 'refPrefix', devContext);
  const model = assertNonEmptyString(rawDevice, 'model', devContext);
  const art = assertNonEmptyString(rawDevice, 'art', devContext);

  if (!Array.isArray(rawDevice.pins)) {
    throw new Error(`${devContext} must have a "pins" array.`);
  }
  const seenPinIds = new Set<string>();
  const pins = rawDevice.pins.map((p, idx) => validatePin(p, idx, id, seenPinIds));

  if (!Array.isArray(rawDevice.properties)) {
    throw new Error(`${devContext} must have a "properties" array.`);
  }
  const seenPropIds = new Set<string>();
  const properties = rawDevice.properties.map((p, idx) =>
    validateProperty(p, idx, id, seenPropIds)
  );

  let customSvg: string | undefined;
  if (rawDevice.customSvg !== undefined) {
    if (typeof rawDevice.customSvg !== 'string') {
      throw new Error(`${devContext} field "customSvg" must be a string when provided.`);
    }
    if (rawDevice.customSvg.trim().length > 0) {
      customSvg = rawDevice.customSvg;
    }
  }

  return {
    id,
    name,
    category,
    refPrefix,
    model,
    art,
    pins,
    properties,
    ...(customSvg !== undefined ? { customSvg } : {}),
  };
}

export class InvalidDevicesRegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidDevicesRegistryError';
  }
}

/**
 * Validates a parsed JSON payload representing the devices.json registry.
 * Throws an InvalidDevicesRegistryError if the schema or constraints are violated.
 */
export function validateDevicesRegistry(raw: unknown): DevicesRegistryFile {
  try {
    if (!isPlainObject(raw)) {
      throw new Error('Devices registry must be a JSON object.');
    }

    if (raw.version !== 1) {
      throw new Error(
        `Unsupported devices registry version "${String(raw.version)}"; expected version 1.`
      );
    }

    if (!Array.isArray(raw.devices) || raw.devices.length === 0) {
      throw new Error('Devices registry must contain a non-empty "devices" array.');
    }

    const seenDeviceIds = new Set<string>();
    const devices = raw.devices.map((d, idx) => validateDevice(d, idx, seenDeviceIds));

    return {
      version: 1,
      devices,
    };
  } catch (error) {
    if (error instanceof InvalidDevicesRegistryError) throw error;
    throw new InvalidDevicesRegistryError(
      error instanceof Error ? error.message : 'Invalid devices registry.'
    );
  }
}

/**
 * Fetches and validates the device registry from the given URL (default: '/devices.json').
 */
export async function loadDevicesFromUrl(url = '/devices.json'): Promise<DeviceDefinition[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to load devices registry from "${url}": ${response.status} ${response.statusText}`.trim()
    );
  }
  const raw: unknown = await response.json();
  const validated = validateDevicesRegistry(raw);
  return validated.devices;
}

/**
 * Validates and persists the device registry to `/api/devices` (PostgreSQL).
 */
export async function saveDevicesRegistry(
  devices: DeviceDefinition[]
): Promise<{ persistedTo: 'server' }> {
  const payload = validateDevicesRegistry({ version: 1, devices });
  const res = await fetch('/api/devices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`.trim();
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(`Failed to save device registry: ${message}`);
  }
  return { persistedTo: 'server' };
}

/**
 * Returns a fresh map of default property values keyed by property id for a device.
 */
export function getDefaultDeviceProperties(
  device: DeviceDefinition
): Record<string, PropertyValue> {
  const defaults: Record<string, PropertyValue> = {};
  for (const prop of device.properties) {
    defaults[prop.id] = prop.default;
  }
  return defaults;
}

export function getDeviceProp(
  device: DeviceDefinition,
  part: PlacedPart | undefined,
  propId: string,
  fallback: number
): number;
export function getDeviceProp(
  device: DeviceDefinition,
  part: PlacedPart | undefined,
  propId: string,
  fallback: boolean
): boolean;
export function getDeviceProp(
  device: DeviceDefinition,
  part: PlacedPart | undefined,
  propId: string,
  fallback: string
): string;
export function getDeviceProp(
  device: DeviceDefinition,
  part: PlacedPart | undefined,
  propId: string,
  fallback: PropertyValue
): PropertyValue {
  const expectedType = typeof fallback;
  const raw = part?.properties?.[propId];
  if (raw !== undefined && typeof raw === expectedType && (expectedType !== 'number' || Number.isFinite(raw))) {
    return raw;
  }
  const defProp = device.properties.find((p) => p.id === propId);
  if (defProp && typeof defProp.default === expectedType) {
    return defProp.default;
  }
  return fallback;
}

export function normalizeArtPath(artPath: string): string {
  return artPath.trim().replace(/^(\.\/|\/)+/, '');
}

/**
 * Returns the effective pins for a placed part (or default device definition).
 * Supports dynamic pin layouts (such as resizable breadboards) while keeping
 * standard devices fast with direct reference return.
 */
export function getDevicePins(
  device: DeviceDefinition,
  part?: Pick<PlacedPart, 'properties'>
): DevicePin[] {
  if (device.model === 'breadboard') {
    const size = parseBreadboardSize(
      part?.properties?.size ??
        device.properties.find((p) => p.id === 'size')?.default
    );
    return generateBreadboardPins(size, false);
  }
  if (device.model === 'breadboardSupply') {
    const size = parseBreadboardSize(
      part?.properties?.size ??
        device.properties.find((p) => p.id === 'size')?.default
    );
    return generateBreadboardPins(size, true);
  }
  if (device.model === 'i2cLcd16x2') {
    return I2C_LCD_PHYSICAL_PINS;
  }
  if (device.model === 'keypad4x4') {
    return device.pins.map((pin) => ({
      ...pin,
      x: KEYPAD_PHYSICAL_PIN_X[pin.id] ?? pin.x,
    }));
  }
  return device.pins;
}
