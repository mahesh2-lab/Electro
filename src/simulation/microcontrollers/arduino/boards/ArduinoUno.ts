import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type { BoardDefinition } from '../../core/types';
import { ARDUINO_UNO_PINS } from './ArduinoPinMap';

export const ARDUINO_UNO_BOARD: BoardDefinition = {
  id: 'arduino-uno',
  deviceId: 'arduino-uno',
  name: 'Arduino Uno R3',
  mcu: 'ATmega328P',
  architecture: 'avr',
  runtimeBackendId: 'avr8js',
  supportStatus: 'supported',
  fqbn: 'arduino:avr:uno',
  clockHz: 16_000_000,
  vcc: 5.0,
  flashBytes: 32_768,
  sramBytes: 2_048,
  eepromBytes: 1_024,
  adcResolutionBits: 10,
  adcReferenceV: 5.0,
  defaultSerialBaud: 9600,
  supportedFirmwareFormats: ['intel-hex'],
  toolchains: [
    {
      id: 'arduino-cli-avr',
      label: 'Arduino C++ (AVR Core)',
      framework: 'arduino',
      targetId: 'arduino:avr:uno',
      outputFormat: 'intel-hex',
      sourceExtensions: ['.ino', '.h', '.hpp', '.c', '.cpp'],
    },
  ],
  availablePeripherals: {
    gpio: 'emulated',
    adc: 'emulated',
    pwm: 'emulated',
    uart: 'emulated',
    timers: 'emulated',
    interrupts: 'emulated',
    eeprom: 'emulated',
    watchdog: 'emulated',
    spi: 'partial',
    i2c: 'emulated',
  },
  electrical: {
    logicHighV: 5.0,
    logicLowMaxV: 1.5,
    logicHighMinV: 3.0,
    outputImpedanceOhms: 30,
    pullUpImpedanceOhms: 35_000,
    inputHiZImpedanceOhms: 1e8,
    maxPinCurrentA: 0.04,
    maxRailCurrentA: 0.5,
    builtInLedPinId: 'd13',
    primaryVccPinId: '5v',
    groundPinIds: ['gnd1', 'gnd2', 'gnd3'],
    powerRails: [
      { pinId: '5v', nominalVoltage: 5.0, impedanceOhms: 0.1, maxCurrentA: 0.5, kind: 'power' },
      { pinId: 'ioref', nominalVoltage: 5.0, impedanceOhms: 1.0, kind: 'ioref' },
      { pinId: '3v3', nominalVoltage: 3.3, impedanceOhms: 0.2, maxCurrentA: 0.15, kind: 'power' },
      { pinId: 'reset', nominalVoltage: 5.0, impedanceOhms: 10_000, pullUpImpedanceOhms: 10_000, kind: 'reset' },
    ],
  },
  pins: ARDUINO_UNO_PINS,
};

microcontrollerRegistry.registerBoard(ARDUINO_UNO_BOARD);
