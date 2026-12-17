import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type { BoardDefinition, McuPinDefinition } from '../../core/types';
import { ARDUINO_UNO_PINS } from './ArduinoPinMap';

/** Nano and Uno share ATmega328P port mappings; the Nano also exposes ADC6/ADC7. */
const ARDUINO_NANO_PINS: readonly McuPinDefinition[] = [
  ...ARDUINO_UNO_PINS.filter((p) => !['ioref', 'gnd3'].includes(p.pinId)),
  { pinId: 'a6', label: 'A6 (ADC6)', arduinoPin: 20, adcChannel: 6, capabilities: ['analog'] },
  { pinId: 'a7', label: 'A7 (ADC7)', arduinoPin: 21, adcChannel: 7, capabilities: ['analog'] },
  { pinId: 'reset2', label: 'RESET (duplicate pad)', netAliasOf: 'reset', capabilities: ['reset'] },
];
export const ARDUINO_NANO_BOARD: BoardDefinition = {
  id: 'arduino-nano', deviceId: 'arduino-nano', name: 'Arduino Nano',
  mcu: 'ATmega328P', architecture: 'avr', runtimeBackendId: 'avr8js', supportStatus: 'experimental',
  fqbn: 'arduino:avr:nano', clockHz: 16_000_000, vcc: 5,
  flashBytes: 32_768, sramBytes: 2_048, eepromBytes: 1_024,
  adcResolutionBits: 10, adcReferenceV: 5, defaultSerialBaud: 9600,
  supportedFirmwareFormats: ['intel-hex'],
  toolchains: [{ id: 'arduino-cli-avr', label: 'Arduino C++ (AVR Core)', framework: 'arduino', targetId: 'arduino:avr:nano', outputFormat: 'intel-hex', sourceExtensions: ['.ino', '.h', '.hpp', '.c', '.cpp'] }],
  availablePeripherals: { gpio: 'emulated', adc: 'emulated', pwm: 'emulated', uart: 'emulated', timers: 'emulated', interrupts: 'emulated', eeprom: 'emulated', watchdog: 'emulated', spi: 'partial', i2c: 'emulated' },
  electrical: { logicHighV: 5, logicLowMaxV: 1.5, logicHighMinV: 3, outputImpedanceOhms: 30, pullUpImpedanceOhms: 35_000, inputHiZImpedanceOhms: 1e8, maxPinCurrentA: .04, maxRailCurrentA: .5, builtInLedPinId: 'd13', primaryVccPinId: '5v', groundPinIds: ['gnd1','gnd2'], powerRails: [{pinId:'5v',nominalVoltage:5,impedanceOhms:.1,maxCurrentA:.5,kind:'power'},{pinId:'3v3',nominalVoltage:3.3,impedanceOhms:.2,maxCurrentA:.15,kind:'power'}] },
  pins: ARDUINO_NANO_PINS,
};
microcontrollerRegistry.registerBoard(ARDUINO_NANO_BOARD);
