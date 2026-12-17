import { describe, expect, it } from 'vitest';
import type { WasmEmulator } from '../vendor/esp_emu.js';
import { ESP32_DEVKIT_V1_BOARD } from '../ESP32DevKitV1';
import { ESP32Runtime, setESP32EmulatorConstructor } from '../ESP32Runtime';
import { espCosimMessages } from '../esp32Cosim';

type Inbound = { peer: string; data: Uint8Array };

class FakeEmulator {
  static instances: FakeEmulator[] = [];
  readonly inbound: Inbound[] = [];
  readonly outbound: Uint8Array[] = [];
  private cycleCount = 0;
  wifiConfig: [string, string] | null = null;
  relayUrl: string | null = null;

  constructor() { FakeEmulator.instances.push(this); }
  free() {}
  load_default_rom() {}
  load_firmware() {}
  set_wifi_config(ssid: string, password: string) { this.wifiConfig = [ssid, password]; }
  net_set_relay(url: string) { this.relayUrl = url; }
  cosim_attach() {}
  cosim_has_consumer() { return true; }
  cosim_awaiting_device() { return false; }
  cosim_links() {}
  cosim_push_inbound(peer: string, data: Uint8Array) { this.inbound.push({ peer, data }); }
  cosim_service() {}
  cosim_take_outbound() { return this.outbound.shift() ?? new Uint8Array(); }
  cosim_unplug() {}
  run_until(cycles: number) { this.cycleCount += cycles; return ''; }
  cycles() { return this.cycleCount; }
  emulated_us() { return this.cycleCount / 240; }
  pc() { return this.cycleCount; }
  gpio_set_input() {}
  gpio_state() { return new Uint32Array(4); }
  uart_input() {}
  needs_restart() { return false; }
  restart() { this.cycleCount = 0; }
  faulted() { return false; }
  fault_report() { return ''; }
}

function varint(value: number | bigint): number[] {
  let remaining = BigInt(value);
  const bytes: number[] = [];
  while (remaining > 0x7fn) {
    bytes.push(Number(remaining & 0x7fn) | 0x80);
    remaining >>= 7n;
  }
  bytes.push(Number(remaining));
  return bytes;
}

function varintField(number: number, value: number | bigint): number[] {
  return [...varint(number << 3), ...varint(value)];
}

function bytesField(number: number, value: number[]): number[] {
  return [...varint((number << 3) | 2), ...varint(value.length), ...value];
}

function spiRequestFrame(): Uint8Array {
  const transfer = [
    ...varintField(1, 2), // SPI2_HOST
    ...varintField(2, 0), // default VSPI select slot
    ...bytesField(3, [0xa5]),
    ...varintField(4, 1),
  ];
  const request = [...varintField(1, 7), ...bytesField(3, transfer)];
  const payload = bytesField(7, request);
  const topic = new TextEncoder().encode('@cirkit');
  return new Uint8Array([topic.length, 0, ...topic, ...payload]);
}

function i2cRequestFrame(): Uint8Array {
  const transaction = [
    ...varintField(2, 0x27),
    ...bytesField(3, [0x44]),
    ...varintField(4, 0),
  ];
  const request = [...varintField(1, 3), ...bytesField(2, transaction)];
  const payload = bytesField(7, request);
  const topic = new TextEncoder().encode('@cirkit');
  return new Uint8Array([topic.length, 0, ...topic, ...payload]);
}

describe('ESP32 runtime bus bridge', () => {
  it('uses per-board Wi-Fi credentials and connects the configured internet relay', () => {
    FakeEmulator.instances = [];
    setESP32EmulatorConstructor(FakeEmulator as unknown as new (chip: string) => WasmEmulator);
    const runtime = new ESP32Runtime(ESP32_DEVKIT_V1_BOARD);
    runtime.configureWifiSimulation({
      ssid: 'Lab Network',
      password: 'test-pass-123',
      internetAccess: true,
      relayUrl: 'ws://127.0.0.1:8787',
    });
    runtime.initialize();
    const emulator = FakeEmulator.instances[FakeEmulator.instances.length - 1]!;
    expect(emulator.wifiConfig).toEqual(['Lab Network', 'test-pass-123']);
    expect(emulator.relayUrl).toBe('ws://127.0.0.1:8787');
    runtime.dispose();
  });

  it('acknowledges an attached I2C LCD and echoes a wired SPI loopback', () => {
    FakeEmulator.instances = [];
    setESP32EmulatorConstructor(FakeEmulator as unknown as new (chip: string) => WasmEmulator);

    const runtime = new ESP32Runtime(ESP32_DEVKIT_V1_BOARD);
    runtime.loadFirmware({
      format: 'bin',
      boardId: ESP32_DEVKIT_V1_BOARD.id,
      toolchainId: 'custom',
      payload: 'AQIDBA==',
      encoding: 'base64',
    });
    runtime.setPinInputVoltages({}, {}, 3.3, undefined, [0x27], true);

    const emulator = FakeEmulator.instances[FakeEmulator.instances.length - 1]!;
    emulator.inbound.length = 0;
    emulator.outbound.push(i2cRequestFrame());
    emulator.outbound.push(spiRequestFrame());
    const result = runtime.executeCycles(100);

    expect(result.i2cWriteEvents).toEqual([{ address: 0x27, bytes: [0x44] }]);
    expect(result.spiTransferEvents).toEqual([{
      bus: 2,
      chipSelectSlot: 0,
      write: [0xa5],
      readLength: 1,
    }]);
    expect(emulator.inbound.slice(-2)).toEqual([
      { peer: 'cirkit', data: espCosimMessages.i2cReply(3n, 0, 0n, true) },
      { peer: 'cirkit', data: espCosimMessages.spiReply(7n, [0xa5], 0n, true) },
    ]);
    runtime.dispose();
  });
});
