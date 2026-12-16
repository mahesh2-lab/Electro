import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type { MicrocontrollerBoardDefinition } from '../../core/types';
import { ARDUINO_UNO_PINS } from './ArduinoPinMap';

export const ARDUINO_UNO_BOARD: MicrocontrollerBoardDefinition = {
  id: 'arduino-uno',
  deviceId: 'arduino-uno',
  name: 'Arduino Uno R3',
  mcu: 'ATmega328P',
  architecture: 'avr',
  fqbn: 'arduino:avr:uno',
  clockHz: 16_000_000,
  vcc: 5.0,
  flashBytes: 32_768,
  sramBytes: 2_048,
  eepromBytes: 1_024,
  adcResolutionBits: 10,
  pins: ARDUINO_UNO_PINS,
};

microcontrollerRegistry.registerBoard(ARDUINO_UNO_BOARD);
