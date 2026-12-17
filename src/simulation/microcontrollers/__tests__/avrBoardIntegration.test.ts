import { describe, expect, it } from 'vitest';
import rawDevices from '../../../../devices.json';
import { renderDeviceArt } from '../../../art/artRegistry';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';
import { getSchematicSymbol } from '../../../utils/schematicSymbols';
import type { PlacedPart } from '../../../types/circuit';
import { SIMULATION_MODELS } from '../../models';
import { AVRRuntime } from '../arduino/avr/AVRRuntime';
import { validateCompilationRequest } from '../arduino/compiler/ArduinoCompiler';
import { ARDUINO_NANO_BOARD } from '../arduino/boards/ArduinoNano';
import {
  ARDUINO_PRO_MINI_BOARD,
  ARDUINO_PRO_MINI_3V3_BOARD,
} from '../arduino/boards/ArduinoProMini';

const devices = validateDevicesRegistry(rawDevices).devices;
const deviceById = new Map(devices.map((device) => [device.id, device]));

describe('ATmega328P board integrations', () => {
  it.each([
    [ARDUINO_NANO_BOARD, 'arduino:avr:nano'],
    [ARDUINO_PRO_MINI_BOARD, 'arduino:avr:pro:cpu=16MHzatmega328'],
    [ARDUINO_PRO_MINI_3V3_BOARD, 'arduino:avr:pro:cpu=8MHzatmega328'],
  ] as const)('%s keeps its registry, schematic, runtime, and compiler target aligned', (board, fqbn) => {
    const device = deviceById.get(board.deviceId);
    expect(device).toBeDefined();
    expect(device?.pins.map((pin) => pin.id).sort()).toEqual(
      board.pins.map((pin) => pin.pinId).sort()
    );

    const part: PlacedPart = {
      id: 'u1', deviceId: board.deviceId, x: 0, y: 0, rotation: 0,
      properties: { usbPowered: true },
    };
    const schematic = getSchematicSymbol(device!, part);
    expect(Object.keys(schematic.pins).sort()).toEqual(device!.pins.map((pin) => pin.id).sort());
    expect(renderDeviceArt(device!.art, { device: device!, part }).bounds).toBeDefined();

    const runtime = new AVRRuntime(board);
    expect(runtime.clockDomain.clockHz).toBe(board.clockHz);
    runtime.dispose();

    expect(validateCompilationRequest({
      boardId: board.id,
      files: [{ name: 'sketch.ino', content: 'void setup() {} void loop() {}' }],
    }).fqbn).toBe(fqbn);
  });

  it('maps Nano and Pro Mini ADC6/ADC7 as analog-only channels', () => {
    for (const board of [ARDUINO_NANO_BOARD, ARDUINO_PRO_MINI_BOARD, ARDUINO_PRO_MINI_3V3_BOARD]) {
      expect(board.pins.find((pin) => pin.pinId === 'a6')).toMatchObject({
        adcChannel: 6, capabilities: ['analog'],
      });
      expect(board.pins.find((pin) => pin.pinId === 'a7')).toMatchObject({
        adcChannel: 7, capabilities: ['analog'],
      });
    }
  });

  it('keeps Nano duplicate reset pad electrically tied to reset', () => {
    const shorts = SIMULATION_MODELS.arduinoNano.getInternalShorts?.({
      id: 'u1', deviceId: 'arduino-nano', x: 0, y: 0, rotation: 0, properties: {},
    });
    expect(shorts).toContainEqual(['reset2', 'reset']);
  });
});
