import type { McuPinDefinition } from '../core/types';

/**
 * Complete physical DIP-40 + onboard LED GPIO mapping for the Raspberry Pi Pico (RP2040).
 * Maps Cirkit DevicePin IDs -> RP2040 GPIO indices (GP0..GP28), ADC0..ADC2 channels, and PWM slices.
 */
export const PICO_RP2040_PINS: readonly McuPinDefinition[] = [
  // Left header: Pin 1 -> Pin 20
  { pinId: 'gp0', label: 'GP0 (TX0)', arduinoPin: 0, gpioNumber: 0, pwmTimer: 'PWM0_A', capabilities: ['digital', 'pwm', 'uart_tx', 'i2c', 'spi'] },
  { pinId: 'gp1', label: 'GP1 (RX0)', arduinoPin: 1, gpioNumber: 1, pwmTimer: 'PWM0_B', capabilities: ['digital', 'pwm', 'uart_rx', 'i2c', 'spi'] },
  { pinId: 'gnd1', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp2', label: 'GP2', arduinoPin: 2, gpioNumber: 2, pwmTimer: 'PWM1_A', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp3', label: 'GP3', arduinoPin: 3, gpioNumber: 3, pwmTimer: 'PWM1_B', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp4', label: 'GP4', arduinoPin: 4, gpioNumber: 4, pwmTimer: 'PWM2_A', capabilities: ['digital', 'pwm', 'uart_tx', 'i2c', 'spi'] },
  { pinId: 'gp5', label: 'GP5', arduinoPin: 5, gpioNumber: 5, pwmTimer: 'PWM2_B', capabilities: ['digital', 'pwm', 'uart_rx', 'i2c', 'spi'] },
  { pinId: 'gnd2', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp6', label: 'GP6', arduinoPin: 6, gpioNumber: 6, pwmTimer: 'PWM3_A', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp7', label: 'GP7', arduinoPin: 7, gpioNumber: 7, pwmTimer: 'PWM3_B', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp8', label: 'GP8', arduinoPin: 8, gpioNumber: 8, pwmTimer: 'PWM4_A', capabilities: ['digital', 'pwm', 'uart_tx', 'i2c', 'spi'] },
  { pinId: 'gp9', label: 'GP9', arduinoPin: 9, gpioNumber: 9, pwmTimer: 'PWM4_B', capabilities: ['digital', 'pwm', 'uart_rx', 'i2c', 'spi'] },
  { pinId: 'gnd3', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp10', label: 'GP10', arduinoPin: 10, gpioNumber: 10, pwmTimer: 'PWM5_A', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp11', label: 'GP11', arduinoPin: 11, gpioNumber: 11, pwmTimer: 'PWM5_B', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp12', label: 'GP12', arduinoPin: 12, gpioNumber: 12, pwmTimer: 'PWM6_A', capabilities: ['digital', 'pwm', 'uart_tx', 'i2c', 'spi'] },
  { pinId: 'gp13', label: 'GP13', arduinoPin: 13, gpioNumber: 13, pwmTimer: 'PWM6_B', capabilities: ['digital', 'pwm', 'uart_rx', 'i2c', 'spi'] },
  { pinId: 'gnd4', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp14', label: 'GP14', arduinoPin: 14, gpioNumber: 14, pwmTimer: 'PWM7_A', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp15', label: 'GP15', arduinoPin: 15, gpioNumber: 15, pwmTimer: 'PWM7_B', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },

  // Right header: Pin 40 -> Pin 21 (top to bottom)
  { pinId: 'vbus', label: 'VBUS (5V)', capabilities: ['power'] },
  { pinId: 'vsys', label: 'VSYS', capabilities: ['power'] },
  { pinId: 'gnd7', label: 'GND', capabilities: ['ground'] },
  { pinId: '3v3_en', label: '3V3_EN', capabilities: ['power'] },
  { pinId: '3v3', label: '3V3 (OUT)', capabilities: ['power'] },
  { pinId: 'adc_vref', label: 'ADC_VREF', capabilities: ['aref'] },
  { pinId: 'gp28', label: 'GP28 (A2)', arduinoPin: 28, gpioNumber: 28, adcChannel: 2, pwmTimer: 'PWM6_A', capabilities: ['digital', 'analog', 'pwm'] },
  { pinId: 'agnd', label: 'AGND', capabilities: ['ground'] },
  { pinId: 'gp27', label: 'GP27 (A1)', arduinoPin: 27, gpioNumber: 27, adcChannel: 1, pwmTimer: 'PWM5_B', capabilities: ['digital', 'analog', 'pwm', 'i2c'] },
  { pinId: 'gp26', label: 'GP26 (A0)', arduinoPin: 26, gpioNumber: 26, adcChannel: 0, pwmTimer: 'PWM5_A', capabilities: ['digital', 'analog', 'pwm', 'i2c'] },
  { pinId: 'run', label: 'RUN (Reset)', capabilities: ['reset'] },
  { pinId: 'gp22', label: 'GP22', arduinoPin: 22, gpioNumber: 22, pwmTimer: 'PWM3_A', capabilities: ['digital', 'pwm'] },
  { pinId: 'gnd6', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp21', label: 'GP21', arduinoPin: 21, gpioNumber: 21, pwmTimer: 'PWM2_B', capabilities: ['digital', 'pwm', 'i2c'] },
  { pinId: 'gp20', label: 'GP20', arduinoPin: 20, gpioNumber: 20, pwmTimer: 'PWM2_A', capabilities: ['digital', 'pwm', 'i2c'] },
  { pinId: 'gp19', label: 'GP19', arduinoPin: 19, gpioNumber: 19, pwmTimer: 'PWM1_B', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gp18', label: 'GP18', arduinoPin: 18, gpioNumber: 18, pwmTimer: 'PWM1_A', capabilities: ['digital', 'pwm', 'i2c', 'spi'] },
  { pinId: 'gnd5', label: 'GND', capabilities: ['ground'] },
  { pinId: 'gp17', label: 'GP17', arduinoPin: 17, gpioNumber: 17, pwmTimer: 'PWM0_B', capabilities: ['digital', 'pwm', 'uart_rx', 'spi'] },
  { pinId: 'gp16', label: 'GP16', arduinoPin: 16, gpioNumber: 16, pwmTimer: 'PWM0_A', capabilities: ['digital', 'pwm', 'uart_tx', 'spi'] },
] as const;

/** Onboard green LED on Pico connected internally to RP2040 GPIO25 */
export const PICO_BUILTIN_LED_GPIO = 25;
export const PICO_BUILTIN_LED_PIN_ID = 'gp25';
