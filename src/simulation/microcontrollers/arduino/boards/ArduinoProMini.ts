import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type { BoardDefinition, McuPinDefinition } from '../../core/types';
import { ARDUINO_UNO_PINS } from './ArduinoPinMap';

const PRO_MINI_COMMON_PINS: readonly McuPinDefinition[] = [
  ...ARDUINO_UNO_PINS.filter((p) => !['ioref', 'gnd3', '3v3', 'aref'].includes(p.pinId)),
  { pinId: 'a6', label: 'A6 (ADC6, analog only)', arduinoPin: 20, adcChannel: 6, capabilities: ['analog'] },
  { pinId: 'a7', label: 'A7 (ADC7, analog only)', arduinoPin: 21, adcChannel: 7, capabilities: ['analog'] },
  { pinId: 'reset2', label: 'RESET (second pad)', netAliasOf: 'reset', capabilities: ['reset'] },
];

export const ARDUINO_PRO_MINI_BOARD: BoardDefinition = {
  id: 'arduino-pro-mini', deviceId: 'arduino-pro-mini', name: 'Arduino Pro Mini (5V / 16MHz)',
  mcu: 'ATmega328P', architecture: 'avr', runtimeBackendId: 'avr8js', supportStatus: 'experimental',
  fqbn: 'arduino:avr:pro', clockHz: 16_000_000, vcc: 5,
  flashBytes: 32_768, sramBytes: 2_048, eepromBytes: 1_024,
  adcResolutionBits: 10, adcReferenceV: 5, defaultSerialBaud: 9600,
  supportedFirmwareFormats: ['intel-hex'],
  toolchains: [{ id: 'arduino-cli-avr', label: 'Arduino C++ (AVR Core)', framework: 'arduino', targetId: 'arduino:avr:pro:cpu=16MHzatmega328', outputFormat: 'intel-hex', sourceExtensions: ['.ino', '.h', '.hpp', '.c', '.cpp'] }],
  availablePeripherals: { gpio: 'emulated', adc: 'emulated', pwm: 'emulated', uart: 'emulated', timers: 'emulated', interrupts: 'emulated', eeprom: 'emulated', watchdog: 'emulated', spi: 'partial', i2c: 'emulated' },
  electrical: { logicHighV: 5, logicLowMaxV: 1.5, logicHighMinV: 3, outputImpedanceOhms: 30, pullUpImpedanceOhms: 35_000, inputHiZImpedanceOhms: 1e8, maxPinCurrentA: .04, maxRailCurrentA: .15, builtInLedPinId: 'd13', primaryVccPinId: '5v', groundPinIds: ['gnd1','gnd2'], powerRails: [{pinId:'5v',nominalVoltage:5,impedanceOhms:.1,maxCurrentA:.15,kind:'power'}] },
  pins: PRO_MINI_COMMON_PINS.map((p) => p.pinId === 'vin' ? { ...p, label: 'RAW' } : p),
};
microcontrollerRegistry.registerBoard(ARDUINO_PRO_MINI_BOARD);

/** 3.3V Pro Mini uses the same ATmega328P pinout at 8 MHz. */
export const ARDUINO_PRO_MINI_3V3_BOARD: BoardDefinition = {
  ...ARDUINO_PRO_MINI_BOARD,
  id: 'arduino-pro-mini-3v3',
  deviceId: 'arduino-pro-mini-3v3',
  name: 'Arduino Pro Mini (3.3V / 8MHz)',
  supportStatus: 'experimental',
  fqbn: 'arduino:avr:pro:cpu=8MHzatmega328',
  clockHz: 8_000_000,
  vcc: 3.3,
  adcReferenceV: 3.3,
  toolchains: [{
    ...ARDUINO_PRO_MINI_BOARD.toolchains[0],
    targetId: 'arduino:avr:pro:cpu=8MHzatmega328',
  }],
  electrical: {
    ...ARDUINO_PRO_MINI_BOARD.electrical,
    logicHighV: 3.3,
    logicHighMinV: 2.0,
    logicLowMaxV: 0.99,
    primaryVccPinId: '3v3',
    groundPinIds: ['gnd1', 'gnd2'],
    powerRails: [{ pinId: '3v3', nominalVoltage: 3.3, impedanceOhms: 0.1, maxCurrentA: 0.15, kind: 'power' }],
  },
  pins: PRO_MINI_COMMON_PINS
    .filter((p) => p.pinId !== '5v')
    .map((p) => p.pinId === 'vin' ? { ...p, label: 'RAW' } : p)
    .concat({ pinId: '3v3', label: 'VCC (3.3V)', capabilities: ['power'] }),
};
microcontrollerRegistry.registerBoard(ARDUINO_PRO_MINI_3V3_BOARD);
