import { afterEach, describe, expect, it, vi } from 'vitest';
import rootDevicesRaw from '../../../devices.json';
import {
  getDefaultDeviceProperties,
  loadDevicesFromUrl,
  validateDevicesRegistry,
} from '../deviceLoader';

function makeValidRegistry() {
  return structuredClone(rootDevicesRaw) as {
    version: number;
    devices: Array<Record<string, unknown>>;
  };
}

describe('deviceLoader', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('validates the actual root devices.json successfully', () => {
    const registry = validateDevicesRegistry(rootDevicesRaw);
    expect(registry.version).toBe(1);
    expect(registry.devices.map((d) => d.id)).toEqual(
      expect.arrayContaining([
        'resistor',
        'led-rgb',
        'power-supply',
        'capacitor',
        'diode',
        'led',
        'potentiometer',
        'switch',
        'push-button',
        'npn-transistor',
        'dc-motor',
        'multimeter',
        'battery-9v',
        'battery-pack',
        'and-gate',
        'or-gate',
        'not-gate',
        'nand-gate',
        'nor-gate',
        'xor-gate',
        'xnor-gate',
        'buffer-gate',
        'breadboard',
        'breadboard-power',
      ])
    );

    const resistor = registry.devices[0];
    expect(resistor.pins).toEqual([
      { id: '1', name: 'Terminal 1', x: 0, y: 20 },
      { id: '2', name: 'Terminal 2', x: 0, y: -20 },
    ]);
    expect(getDefaultDeviceProperties(resistor)).toEqual({
      resistance: 1000,
      powerRating: 0.25,
    });

    const rgbLed = registry.devices[1];
    expect(rgbLed.pins).toHaveLength(4);
    expect(getDefaultDeviceProperties(rgbLed)).toEqual({
      vfRed: 2.0,
      vfGreen: 3.0,
      vfBlue: 3.0,
      maxCurrent: 0.02,
    });

    const supply = registry.devices[2];
    expect(getDefaultDeviceProperties(supply)).toEqual({
      voltage: 5,
      currentLimit: 1,
      on: true,
    });
  });

  it('keeps the ESP32 Wi-Fi credential and relay field metadata', () => {
    const registry = validateDevicesRegistry(rootDevicesRaw);
    const esp32 = registry.devices.find((device) => device.id === 'esp32-devkit-v1');
    expect(esp32?.properties.find((property) => property.id === 'wifiPassword')).toMatchObject({
      inputType: 'password',
      description: expect.stringContaining('8–63'),
    });
    expect(esp32?.properties.find((property) => property.id === 'wifiRelayUrl')).toMatchObject({
      description: expect.stringContaining('token'),
    });
  });

  it('returns fresh independent property maps from getDefaultDeviceProperties', () => {
    const registry = validateDevicesRegistry(rootDevicesRaw);
    const resistor = registry.devices[0];
    const propsA = getDefaultDeviceProperties(resistor);
    const propsB = getDefaultDeviceProperties(resistor);
    propsA.resistance = 4700;
    expect(propsB.resistance).toBe(1000);
  });

  it('supports select and string property schemas when valid', () => {
    const data = makeValidRegistry();
    data.devices.push({
      id: 'custom-chip',
      name: 'Custom Chip',
      category: 'Logic',
      refPrefix: 'U',
      model: 'customChip',
      art: 'art/chip.svg',
      pins: [{ id: '1', name: 'Pin 1', x: 0, y: 0 }],
      properties: [
        {
          id: 'mode',
          label: 'Mode',
          type: 'select',
          default: 'fast',
          options: [
            { label: 'Fast', value: 'fast' },
            { label: 'Slow', value: 'slow' },
          ],
        },
        {
          id: 'tag',
          label: 'Tag',
          type: 'string',
          default: 'U1',
        },
      ],
    });

    const parsed = validateDevicesRegistry(data);
    const custom = parsed.devices.find((d) => d.id === 'custom-chip');
    expect(custom).toBeDefined();
    expect(getDefaultDeviceProperties(custom!)).toEqual({
      mode: 'fast',
      tag: 'U1',
    });
  });

  describe('loadDevicesFromUrl', () => {
    it('fetches and validates devices from /devices.json by default', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => rootDevicesRaw,
      });
      vi.stubGlobal('fetch', fetchMock);

      const devices = await loadDevicesFromUrl();
      expect(fetchMock).toHaveBeenCalledWith('/devices.json');
      expect(devices.map((d) => d.id)).toEqual(
        expect.arrayContaining(['resistor', 'led-rgb', 'power-supply'])
      );
    });

    it('throws descriptive error when HTTP response is not ok', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 404,
          statusText: 'Not Found',
        })
      );

      await expect(loadDevicesFromUrl('/missing.json')).rejects.toThrow(/404/);
    });

    it('throws validation error when fetched payload is malformed', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({ version: 2, devices: [] }),
        })
      );

      await expect(loadDevicesFromUrl()).rejects.toThrow(/version/i);
    });
  });

  describe('schema rejection', () => {
    it('rejects non-object roots', () => {
      expect(() => validateDevicesRegistry(null)).toThrow(/JSON object/i);
      expect(() => validateDevicesRegistry([])).toThrow(/JSON object/i);
      expect(() => validateDevicesRegistry('bad')).toThrow(/JSON object/i);
    });

    it('rejects version !== 1', () => {
      const data = makeValidRegistry();
      data.version = 2;
      expect(() => validateDevicesRegistry(data)).toThrow(/version/i);
    });

    it('rejects missing or empty devices array', () => {
      expect(() => validateDevicesRegistry({ version: 1 })).toThrow(/devices/i);
      expect(() => validateDevicesRegistry({ version: 1, devices: [] })).toThrow(/devices/i);
    });

    it('rejects duplicate device ids', () => {
      const data = makeValidRegistry();
      data.devices.push(structuredClone(data.devices[0]));
      expect(() => validateDevicesRegistry(data)).toThrow(/Duplicate device id/i);
    });

    it.each(['id', 'name', 'category', 'refPrefix', 'model', 'art'] as const)(
      'rejects missing required device field "%s"',
      (field) => {
        const data = makeValidRegistry();
        delete data.devices[0][field];
        expect(() => validateDevicesRegistry(data)).toThrow(new RegExp(field));
      }
    );

    it('rejects non-finite pin x/y coordinates', () => {
      const dataNan = makeValidRegistry();
      (dataNan.devices[0].pins as Array<Record<string, unknown>>)[0].x = Number.NaN;
      expect(() => validateDevicesRegistry(dataNan)).toThrow(/finite number/i);

      const dataInf = makeValidRegistry();
      (dataInf.devices[0].pins as Array<Record<string, unknown>>)[0].y = Number.POSITIVE_INFINITY;
      expect(() => validateDevicesRegistry(dataInf)).toThrow(/finite number/i);

      const dataStr = makeValidRegistry();
      (dataStr.devices[0].pins as Array<Record<string, unknown>>)[0].x = '0';
      expect(() => validateDevicesRegistry(dataStr)).toThrow(/finite number/i);
    });

    it('rejects duplicate pin ids on the same device', () => {
      const data = makeValidRegistry();
      const pins = data.devices[0].pins as Array<Record<string, unknown>>;
      pins[1].id = pins[0].id;
      expect(() => validateDevicesRegistry(data)).toThrow(/Duplicate pin id/i);
    });

    it('rejects invalid property type, unit, min/max, and defaults', () => {
      const badType = makeValidRegistry();
      (badType.devices[0].properties as Array<Record<string, unknown>>)[0].type = 'color';
      expect(() => validateDevicesRegistry(badType)).toThrow(/invalid type/i);

      const badUnit = makeValidRegistry();
      (badUnit.devices[0].properties as Array<Record<string, unknown>>)[0].unit = '';
      expect(() => validateDevicesRegistry(badUnit)).toThrow(/unit/i);

      const badMinMax = makeValidRegistry();
      const prop = (badMinMax.devices[0].properties as Array<Record<string, unknown>>)[0];
      prop.min = 1000;
      prop.max = 100;
      expect(() => validateDevicesRegistry(badMinMax)).toThrow(/min .* cannot exceed max/i);

      const badDefaultRange = makeValidRegistry();
      (badDefaultRange.devices[0].properties as Array<Record<string, unknown>>)[0].default = 0.001;
      expect(() => validateDevicesRegistry(badDefaultRange)).toThrow(/less than min/i);

      const badDefaultType = makeValidRegistry();
      (badDefaultType.devices[2].properties as Array<Record<string, unknown>>)[2].default = 'yes';
      expect(() => validateDevicesRegistry(badDefaultType)).toThrow(/must be a boolean/i);

      const badMinOnBool = makeValidRegistry();
      (badMinOnBool.devices[2].properties as Array<Record<string, unknown>>)[2].min = 0;
      expect(() => validateDevicesRegistry(badMinOnBool)).toThrow(/only valid for "number"/i);
    });

    it('allows an empty-string option value for an explicit no-selection state', () => {
      const data = makeValidRegistry();
      data.devices[0].properties = [
        {
          id: 'mode',
          label: 'Mode',
          type: 'select',
          default: '',
          options: [{ label: 'None', value: '' }],
        },
      ];

      const parsed = validateDevicesRegistry(data);
      expect(parsed.devices[0].properties[0]).toMatchObject({
        default: '',
        options: [{ label: 'None', value: '' }],
      });
    });

    it('rejects select properties without matching default or options', () => {
      const data = makeValidRegistry();
      data.devices[0].properties = [
        {
          id: 'mode',
          label: 'Mode',
          type: 'select',
          default: 'nonexistent',
          options: [{ label: 'A', value: 'a' }],
        },
      ];
      expect(() => validateDevicesRegistry(data)).toThrow(/option values/i);

      const noOpts = makeValidRegistry();
      noOpts.devices[0].properties = [
        {
          id: 'mode',
          label: 'Mode',
          type: 'select',
          default: 'a',
          options: [],
        },
      ];
      expect(() => validateDevicesRegistry(noOpts)).toThrow(/options/i);
    });
  });
});
