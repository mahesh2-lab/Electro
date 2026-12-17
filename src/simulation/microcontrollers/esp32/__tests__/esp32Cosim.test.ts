import { describe, expect, it } from 'vitest';
import { espCosimMessages } from '../esp32Cosim';

function varint(value: number | bigint): number[] {
  let n = BigInt(value);
  const bytes: number[] = [];
  while (n > 0x7fn) {
    bytes.push(Number(n & 0x7fn) | 0x80);
    n >>= 7n;
  }
  bytes.push(Number(n));
  return bytes;
}

function bytesField(number: number, value: number[]): number[] {
  return [...varint((number << 3) | 2), ...varint(value.length), ...value];
}

function varintField(number: number, value: number | bigint): number[] {
  return [...varint(number << 3), ...varint(value)];
}

describe('ESP co-simulation bridge messages', () => {
  it('drives an ADC pin with its circuit voltage in millivolts', () => {
    expect(Array.from(espCosimMessages.analogDrive(36, 1250, 1_000n))).toEqual([
      0x08, 0xe8, 0x07, // sim_time_ns = 1000
      0x6a, 0x05, // analog_drive envelope
      0x08, 0x24, // GPIO36
      0x10, 0xe2, 0x09, // 1250 mV
    ]);
  });

  it('decodes routed I2C write requests', () => {
    const i2cTransaction = new Uint8Array([
      0x10, 0x27, // addr = 0x27
      0x1a, 0x03, 0x3e, 0x08, 0x18, // write = 0x3e, 0x08, 0x18
      0x20, 0x00, // read_len = 0
    ]);
    const busRequest = new Uint8Array([
      0x08, 0x11, // correlation_id = 17
      0x12, i2cTransaction.length, ...i2cTransaction,
    ]);
    const payload = new Uint8Array([
      0x3a, busRequest.length, ...busRequest, // EmulatorMessage.bus_request
    ]);
    const frame = new Uint8Array([
      0x07, 0x00, ...new TextEncoder().encode('@cirkit'), ...payload,
    ]);

    const decodedFrame = espCosimMessages.decodeFrame(frame);
    expect(decodedFrame?.topic).toBe('@cirkit');
    expect(espCosimMessages.decodeI2cRequest(decodedFrame!.payload)).toEqual({
      correlationId: 17n,
      address: 0x27,
      write: [0x3e, 0x08, 0x18],
      readLength: 0,
    });
  });

  it('creates an acknowledged I2C reply and can NACK an unregistered target', () => {
    const reply = espCosimMessages.i2cReply(9n, 2, 1_000n);
    expect(Array.from(reply)).toEqual([
      0x08, 0xe8, 0x07, // sim_time_ns = 1000
      0x42, 0x0a, // bus_reply envelope
      0x08, 0x09, // correlation_id = 9
      0x10, 0x01, // ack
      0x1a, 0x02, 0xff, 0xff, // undriven I2C read
      0x20, 0x01, // BUS_OP_I2C
    ]);
    const nack = espCosimMessages.i2cReply(9n, 0, 1_000n, false);
    expect(Array.from(nack)).toEqual([
      0x08, 0xe8, 0x07,
      0x42, 0x06,
      0x08, 0x09,
      0x10, 0x00,
      0x20, 0x01,
    ]);
  });

  it('decodes an SPI request and returns looped-back MOSI bytes', () => {
    const transfer = [
      ...varintField(1, 2), // SPI2_HOST
      ...varintField(2, 1), // CS slot 1
      ...bytesField(3, [0x9f, 0x00]),
      ...varintField(4, 2),
    ];
    const request = [
      ...varintField(1, 17),
      ...bytesField(3, transfer),
    ];
    const payload = new Uint8Array(bytesField(7, request));
    const frame = new Uint8Array([
      0x07, 0x00, ...new TextEncoder().encode('@cirkit'), ...payload,
    ]);
    const decodedFrame = espCosimMessages.decodeFrame(frame)!;
    expect(espCosimMessages.decodeSpiRequest(decodedFrame.payload)).toEqual({
      correlationId: 17n,
      bus: 2,
      chipSelectSlot: 1,
      write: [0x9f, 0x00],
      readLength: 2,
    });

    const reply = espCosimMessages.spiReply(17n, [0x9f, 0x00], 1_000n, true);
    expect(Array.from(reply)).toEqual([
      0x08, 0xe8, 0x07, // sim_time_ns = 1000
      0x42, 0x0a, // bus_reply envelope
      0x08, 0x11, // correlation_id = 17
      0x10, 0x01, // ack = true (loopback target connected)
      0x1a, 0x02, 0x9f, 0x00,
      0x20, 0x02, // BUS_OP_SPI
    ]);
  });

  it('decodes the emulator-reported PWM period and high time', () => {
    const pwmState = [
      ...varintField(1, 18),
      ...varintField(2, 2_000_000),
      ...varintField(3, 500_000),
    ];
    const decoded = espCosimMessages.decodePwmState(new Uint8Array(bytesField(12, pwmState)));
    expect(decoded).toEqual({ gpio: 18, periodNs: 2_000_000n, highNs: 500_000n });
  });
});
