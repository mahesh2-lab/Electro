import type { AvrPortName, McuPinDefinition } from '../../core/types';

/**
 * Complete ATmega328P pin mapping for the Arduino Uno R3.
 * Maps CircuitBench device pin IDs -> AVR ports, bits, ADC channels, and timer PWM units.
 */
export const ARDUINO_UNO_PINS: readonly McuPinDefinition[] = [
  // Top digital header (right-to-left on physical Uno: D0..D7, gap, D8..D13, GND, AREF)
  {
    pinId: 'd0',
    label: 'D0 (RX)',
    arduinoPin: 0,
    port: 'D',
    bit: 0,
    capabilities: ['digital', 'uart_rx'],
  },
  {
    pinId: 'd1',
    label: 'D1 (TX)',
    arduinoPin: 1,
    port: 'D',
    bit: 1,
    capabilities: ['digital', 'uart_tx'],
  },
  {
    pinId: 'd2',
    label: 'D2 (INT0)',
    arduinoPin: 2,
    port: 'D',
    bit: 2,
    capabilities: ['digital'],
  },
  {
    pinId: 'd3',
    label: 'D3 (PWM ~)',
    arduinoPin: 3,
    port: 'D',
    bit: 3,
    pwmTimer: 'OC2B',
    capabilities: ['digital', 'pwm'],
  },
  {
    pinId: 'd4',
    label: 'D4',
    arduinoPin: 4,
    port: 'D',
    bit: 4,
    capabilities: ['digital'],
  },
  {
    pinId: 'd5',
    label: 'D5 (PWM ~)',
    arduinoPin: 5,
    port: 'D',
    bit: 5,
    pwmTimer: 'OC0B',
    capabilities: ['digital', 'pwm'],
  },
  {
    pinId: 'd6',
    label: 'D6 (PWM ~)',
    arduinoPin: 6,
    port: 'D',
    bit: 6,
    pwmTimer: 'OC0A',
    capabilities: ['digital', 'pwm'],
  },
  {
    pinId: 'd7',
    label: 'D7',
    arduinoPin: 7,
    port: 'D',
    bit: 7,
    capabilities: ['digital'],
  },
  {
    pinId: 'd8',
    label: 'D8',
    arduinoPin: 8,
    port: 'B',
    bit: 0,
    capabilities: ['digital'],
  },
  {
    pinId: 'd9',
    label: 'D9 (PWM ~)',
    arduinoPin: 9,
    port: 'B',
    bit: 1,
    pwmTimer: 'OC1A',
    capabilities: ['digital', 'pwm'],
  },
  {
    pinId: 'd10',
    label: 'D10 (PWM ~ / SS)',
    arduinoPin: 10,
    port: 'B',
    bit: 2,
    pwmTimer: 'OC1B',
    capabilities: ['digital', 'pwm', 'spi'],
  },
  {
    pinId: 'd11',
    label: 'D11 (PWM ~ / MOSI)',
    arduinoPin: 11,
    port: 'B',
    bit: 3,
    pwmTimer: 'OC2A',
    capabilities: ['digital', 'pwm', 'spi'],
  },
  {
    pinId: 'd12',
    label: 'D12 (MISO)',
    arduinoPin: 12,
    port: 'B',
    bit: 4,
    capabilities: ['digital', 'spi'],
  },
  {
    pinId: 'd13',
    label: 'D13 (SCK / LED)',
    arduinoPin: 13,
    port: 'B',
    bit: 5,
    capabilities: ['digital', 'spi'],
  },
  {
    pinId: 'gnd3',
    label: 'GND',
    capabilities: ['ground'],
  },
  {
    pinId: 'aref',
    label: 'AREF',
    capabilities: ['aref'],
  },

  // Bottom analog header (A0..A5)
  {
    pinId: 'a0',
    label: 'A0',
    arduinoPin: 14,
    port: 'C',
    bit: 0,
    adcChannel: 0,
    capabilities: ['analog', 'digital'],
  },
  {
    pinId: 'a1',
    label: 'A1',
    arduinoPin: 15,
    port: 'C',
    bit: 1,
    adcChannel: 1,
    capabilities: ['analog', 'digital'],
  },
  {
    pinId: 'a2',
    label: 'A2',
    arduinoPin: 16,
    port: 'C',
    bit: 2,
    adcChannel: 2,
    capabilities: ['analog', 'digital'],
  },
  {
    pinId: 'a3',
    label: 'A3',
    arduinoPin: 17,
    port: 'C',
    bit: 3,
    adcChannel: 3,
    capabilities: ['analog', 'digital'],
  },
  {
    pinId: 'a4',
    label: 'A4 (SDA)',
    arduinoPin: 18,
    port: 'C',
    bit: 4,
    adcChannel: 4,
    capabilities: ['analog', 'digital', 'i2c'],
  },
  {
    pinId: 'a5',
    label: 'A5 (SCL)',
    arduinoPin: 19,
    port: 'C',
    bit: 5,
    adcChannel: 5,
    capabilities: ['analog', 'digital', 'i2c'],
  },

  // Bottom power header
  {
    pinId: 'ioref',
    label: 'IOREF',
    capabilities: ['ioref'],
  },
  {
    pinId: 'reset',
    label: 'RESET',
    capabilities: ['reset'],
  },
  {
    pinId: '3v3',
    label: '3.3V',
    capabilities: ['power'],
  },
  {
    pinId: '5v',
    label: '5V',
    capabilities: ['power'],
  },
  {
    pinId: 'gnd1',
    label: 'GND',
    capabilities: ['ground'],
  },
  {
    pinId: 'gnd2',
    label: 'GND',
    capabilities: ['ground'],
  },
  {
    pinId: 'vin',
    label: 'VIN',
    capabilities: ['power'],
  },
] as const;

export const ARDUINO_UNO_GPIO_PINS = ARDUINO_UNO_PINS.filter(
  (p): p is McuPinDefinition & { port: AvrPortName; bit: number } =>
    p.port !== undefined && p.bit !== undefined
);

export const ARDUINO_UNO_ADC_PINS = ARDUINO_UNO_PINS.filter(
  (p): p is McuPinDefinition & { adcChannel: number } =>
    p.adcChannel !== undefined
);

export const ARDUINO_UNO_PIN_BY_ID: ReadonlyMap<string, McuPinDefinition> = new Map(
  ARDUINO_UNO_PINS.map((p) => [p.pinId, p])
);

export function getPortPins(
  pins: readonly McuPinDefinition[],
  port: AvrPortName
): readonly (McuPinDefinition & { port: AvrPortName; bit: number })[] {
  return pins.filter(
    (p): p is McuPinDefinition & { port: AvrPortName; bit: number } =>
      p.port === port && p.bit !== undefined
  );
}
