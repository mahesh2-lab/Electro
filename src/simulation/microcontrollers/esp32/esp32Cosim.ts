/** Minimal protobuf codec for the ESP emulator's co-simulation messages. */
type ProtoValue = number | bigint | Uint8Array;
type ProtoField = { number: number; wire: number; value: ProtoValue };

function varint(value: number | bigint): number[] {
  let remaining = BigInt(value);
  if (remaining < 0n) throw new Error('Protobuf varints must be unsigned.');
  const bytes: number[] = [];
  while (remaining > 0x7fn) {
    bytes.push(Number(remaining & 0x7fn) | 0x80);
    remaining >>= 7n;
  }
  bytes.push(Number(remaining));
  return bytes;
}

function fieldVarint(number: number, value: number | bigint): number[] {
  return [...varint(number << 3), ...varint(value)];
}

function fieldBytes(number: number, value: Uint8Array | number[]): number[] {
  const bytes = Array.from(value);
  return [...varint((number << 3) | 2), ...varint(bytes.length), ...bytes];
}

function fieldString(number: number, value: string): number[] {
  return fieldBytes(number, new TextEncoder().encode(value));
}

function decodeVarint(bytes: Uint8Array, start: number): { value: bigint; next: number } {
  let value = 0n;
  let shift = 0n;
  for (let index = start; index < bytes.length && shift <= 63n; index += 1) {
    const byte = bytes[index];
    value |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value, next: index + 1 };
    shift += 7n;
  }
  throw new Error('Malformed ESP co-simulation protobuf varint.');
}

function fields(bytes: Uint8Array): ProtoField[] {
  const result: ProtoField[] = [];
  for (let offset = 0; offset < bytes.length;) {
    const key = decodeVarint(bytes, offset);
    offset = key.next;
    const number = Number(key.value >> 3n);
    const wire = Number(key.value & 7n);
    if (wire === 0) {
      const decoded = decodeVarint(bytes, offset);
      offset = decoded.next;
      result.push({ number, wire, value: decoded.value });
    } else if (wire === 2) {
      const length = decodeVarint(bytes, offset);
      offset = length.next;
      const end = offset + Number(length.value);
      if (end > bytes.length) throw new Error('Malformed ESP co-simulation protobuf field.');
      result.push({ number, wire, value: bytes.slice(offset, end) });
      offset = end;
    } else if (wire === 1 || wire === 5) {
      offset += wire === 1 ? 8 : 4;
      if (offset > bytes.length) throw new Error('Malformed ESP co-simulation fixed field.');
    } else {
      throw new Error(`Unsupported ESP co-simulation protobuf wire type ${wire}.`);
    }
  }
  return result;
}

function firstField(source: readonly ProtoField[], number: number): ProtoField | undefined {
  return source.find((field) => field.number === number);
}

function numeric(source: readonly ProtoField[], number: number): number | undefined {
  const value = firstField(source, number)?.value;
  return typeof value === 'bigint' ? Number(value) : undefined;
}

function nested(source: readonly ProtoField[], number: number): Uint8Array | undefined {
  const value = firstField(source, number)?.value;
  return value instanceof Uint8Array ? value : undefined;
}

function wrapMessage(payloadField: number, payload: number[], timeNs?: bigint): Uint8Array {
  const envelope = [
    ...(timeNs === undefined ? [] : fieldVarint(1, timeNs)),
    ...fieldBytes(payloadField, payload),
  ];
  return new Uint8Array(envelope);
}

export interface EspI2cRequest {
  correlationId: bigint;
  address: number;
  write: number[];
  readLength: number;
}

export interface EspSpiRequest {
  correlationId: bigint;
  bus: number;
  chipSelectSlot: number;
  write: number[];
  readLength: number;
}

export interface EspPwmState {
  gpio: number;
  periodNs: bigint;
  highNs: bigint;
}

export interface EspCosimMessages {
  registration(
    addresses: readonly number[],
    analogGpios: readonly number[],
    sclGpio: number,
    sdaGpio: number,
    pwmGpios?: readonly number[],
    spiChipSelectGpios?: readonly number[],
  ): Uint8Array;
  analogDrive(gpio: number, millivolts: number, timeNs: bigint): Uint8Array;
  decodeFrame(frame: Uint8Array): { topic: string; payload: Uint8Array } | null;
  decodeI2cRequest(payload: Uint8Array): EspI2cRequest | null;
  i2cReply(correlationId: bigint, readLength: number, timeNs: bigint, acknowledged?: boolean): Uint8Array;
  decodeSpiRequest(payload: Uint8Array): EspSpiRequest | null;
  spiReply(correlationId: bigint, readBytes: readonly number[], timeNs: bigint, acknowledged?: boolean): Uint8Array;
  decodePwmState(payload: Uint8Array): EspPwmState | null;
}

export const espCosimMessages: EspCosimMessages = {
  registration(addresses, analogGpios, sclGpio, sdaGpio, pwmGpios = [], spiChipSelectGpios = []) {
    const claims: number[][] = [];
    for (const address of addresses) {
      const i2c = [
        ...fieldVarint(1, address),
        ...fieldVarint(2, sclGpio),
        ...fieldVarint(3, sdaGpio),
      ];
      claims.push(fieldBytes(2, i2c)); // Claim.i2c
    }
    for (const gpio of analogGpios) {
      claims.push(fieldBytes(5, fieldVarint(1, gpio))); // Claim.analog
    }
    if (pwmGpios.length > 0) {
      // Claim.gpio.pwm_pins: bit N requests waveform updates for GPIO N.
      const pwmMask = pwmGpios.reduce((mask, gpio) => mask | (1n << BigInt(gpio)), 0n);
      claims.push(fieldBytes(1, fieldVarint(3, pwmMask)));
    }
    for (const gpio of spiChipSelectGpios) {
      // Claim.spi.cs_pin. SPI devices are routed by the emulator from the
      // controller's configured chip-select pad.
      claims.push(fieldBytes(3, fieldVarint(1, gpio)));
    }
    const register = [
      ...fieldVarint(1, 1), // PROTO_VERSION_CURRENT
      ...fieldString(2, 'cirkit'),
      ...claims.flatMap((claim) => fieldBytes(3, claim)),
    ];
    return wrapMessage(4, register); // EmulatorMessage.register
  },

  analogDrive(gpio, millivolts, timeNs) {
    const drive = [...fieldVarint(1, gpio), ...fieldVarint(2, millivolts)];
    return wrapMessage(13, drive, timeNs); // EmulatorMessage.analog_drive
  },

  decodeFrame(frame) {
    if (frame.length < 2) return null;
    const topicLength = frame[0] | (frame[1] << 8);
    if (topicLength > frame.length - 2) return null;
    return {
      topic: new TextDecoder().decode(frame.slice(2, 2 + topicLength)),
      payload: frame.slice(2 + topicLength),
    };
  },

  decodeI2cRequest(payload) {
    const envelope = fields(payload);
    const requestBytes = nested(envelope, 7); // EmulatorMessage.bus_request
    if (!requestBytes) return null;
    const request = fields(requestBytes);
    const i2cBytes = nested(request, 2); // BusRequest.i2c
    const correlationId = firstField(request, 1)?.value;
    if (!i2cBytes || typeof correlationId !== 'bigint') return null;
    const transaction = fields(i2cBytes);
    const write = nested(transaction, 3);
    return {
      correlationId,
      address: numeric(transaction, 2) ?? -1,
      write: write ? Array.from(write) : [],
      readLength: numeric(transaction, 4) ?? 0,
    };
  },

  i2cReply(correlationId, readLength, timeNs, acknowledged = true) {
    const reply = [
      ...fieldVarint(1, correlationId),
      ...fieldVarint(2, acknowledged ? 1 : 0), // ACK/NACK
      // A registered but undriven target returns pulled-up bytes. A NACKed
      // transaction has no target data to return.
      ...(acknowledged && readLength > 0 ? fieldBytes(3, new Uint8Array(readLength).fill(0xff)) : []),
      ...fieldVarint(4, 1), // BUS_OP_I2C
    ];
    return wrapMessage(8, reply, timeNs); // EmulatorMessage.bus_reply
  },

  decodeSpiRequest(payload) {
    const envelope = fields(payload);
    const requestBytes = nested(envelope, 7); // EmulatorMessage.bus_request
    if (!requestBytes) return null;
    const request = fields(requestBytes);
    const spiBytes = nested(request, 3); // BusRequest.spi
    const correlationId = firstField(request, 1)?.value;
    if (!spiBytes || typeof correlationId !== 'bigint') return null;
    const transfer = fields(spiBytes);
    const write = nested(transfer, 3);
    return {
      correlationId,
      bus: numeric(transfer, 1) ?? 0,
      chipSelectSlot: numeric(transfer, 2) ?? 0,
      write: write ? Array.from(write) : [],
      readLength: numeric(transfer, 4) ?? 0,
    };
  },

  spiReply(correlationId, readBytes, timeNs, acknowledged = true) {
    const reply = [
      ...fieldVarint(1, correlationId),
      ...fieldVarint(2, acknowledged ? 1 : 0), // A connected SPI target answered.
      ...(readBytes.length > 0 ? fieldBytes(3, Uint8Array.from(readBytes, (byte) => byte & 0xff)) : []),
      ...fieldVarint(4, 2), // BUS_OP_SPI
    ];
    return wrapMessage(8, reply, timeNs);
  },

  decodePwmState(payload) {
    const envelope = fields(payload);
    const stateBytes = nested(envelope, 12); // EmulatorMessage.pwm_state
    if (!stateBytes) return null;
    const state = fields(stateBytes);
    const gpio = numeric(state, 1);
    if (gpio === undefined) return null;
    return {
      gpio,
      periodNs: numeric(state, 2) === undefined ? 0n : BigInt(numeric(state, 2)!),
      highNs: numeric(state, 3) === undefined ? 0n : BigInt(numeric(state, 3)!),
    };
  },
};
