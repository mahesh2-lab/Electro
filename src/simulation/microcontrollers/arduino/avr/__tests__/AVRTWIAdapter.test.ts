import { CPU } from 'avr8js';
import { describe, expect, it } from 'vitest';
import { I2cLcdDecoder } from '../I2cLcdDecoder';
import { AVRTWIAdapter } from '../AVRTWIAdapter';

describe('AVR TWI and I²C LCD bridge', () => {
  it('collects writes for attached slave addresses and ignores missing devices', () => {
    const cpu = new CPU(new Uint16Array(16_384), 2_048);
    const adapter = new AVRTWIAdapter(cpu, 16_000_000);
    adapter.setSlaveAddresses([0x27]);
    const bus = adapter.twi.eventHandler;

    bus.start(false);
    bus.connectToSlave(0x27, true);
    bus.writeByte(0x48);
    bus.writeByte(0x49);
    bus.stop();
    bus.start(false);
    bus.connectToSlave(0x3f, true);
    bus.writeByte(0x00);
    bus.stop();

    expect(adapter.drainWriteEvents()).toEqual([
      { address: 0x27, bytes: [0x48, 0x49] },
    ]);
    expect(adapter.drainWriteEvents()).toEqual([]);
  });

  it('turns PCF8574 expander pulses into visible 16×2 LCD text', () => {
    const decoder = new I2cLcdDecoder();
    const bytes: number[] = [];
    const writeNibble = (nibble: number, data: boolean) => {
      const value = (nibble & 0xf0) | 0x08 | (data ? 0x01 : 0);
      bytes.push(value | 0x04, value);
    };
    const writeByte = (value: number, data: boolean) => {
      writeNibble(value & 0xf0, data);
      writeNibble((value << 4) & 0xf0, data);
    };
    const command = (value: number) => writeByte(value, false);

    for (const nibble of [0x30, 0x30, 0x30, 0x20]) writeNibble(nibble, false);
    for (const value of [0x28, 0x0c, 0x06, 0x01, 0x80]) command(value);
    writeByte('O'.charCodeAt(0), true);
    writeByte('K'.charCodeAt(0), true);

    const result = decoder.consume({ address: 0x27, bytes });
    expect(result.lines).toEqual(['OK              ', '                ']);
    expect(result.backlight).toBe(true);
  });
});
