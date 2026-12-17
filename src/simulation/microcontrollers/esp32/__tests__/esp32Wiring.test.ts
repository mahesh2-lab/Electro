import { describe, expect, it } from 'vitest';
import { pinKey } from '../../../netlist';
import { ESP32_DEVKIT_V1_BOARD } from '../ESP32DevKitV1';
import { ESP32_RUNTIME_CAPABILITIES } from '../ESP32Runtime';
import { hasEsp32SpiLoopback } from '../esp32Wiring';

describe('ESP32 SPI loopback wiring detection', () => {
  it('advertises emulated I2C and SPI controllers', () => {
    expect(ESP32_DEVKIT_V1_BOARD.availablePeripherals.i2c).toBe('emulated');
    expect(ESP32_DEVKIT_V1_BOARD.availablePeripherals.spi).toBe('partial');
    expect(ESP32_RUNTIME_CAPABILITIES.supportedPeripherals.i2c).toBe('emulated');
    expect(ESP32_RUNTIME_CAPABILITIES.supportedPeripherals.spi).toBe('partial');
  });

  it('recognizes a physical VSPI MOSI-to-MISO jumper', () => {
    const pinNetMap = {
      [pinKey('esp1', 'd23')]: 'net-loopback',
      [pinKey('esp1', 'd19')]: 'net-loopback',
    };
    expect(hasEsp32SpiLoopback(ESP32_DEVKIT_V1_BOARD, 'esp1', pinNetMap)).toBe(true);
  });

  it('does not enable loopback when MOSI and MISO are on separate nets', () => {
    const pinNetMap = {
      [pinKey('esp1', 'd23')]: 'net-mosi',
      [pinKey('esp1', 'd19')]: 'net-miso',
    };
    expect(hasEsp32SpiLoopback(ESP32_DEVKIT_V1_BOARD, 'esp1', pinNetMap)).toBe(false);
  });
});
