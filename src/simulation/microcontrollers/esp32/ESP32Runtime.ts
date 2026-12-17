import { runtimeBackendRegistry } from '../core/RuntimeBackendRegistry';
import type {
  BoardDefinition,
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuPinElectricalState,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  MicrocontrollerRuntime,
  RuntimeBackend,
  RuntimeCapabilities,
  SimulationClockDomain,
} from '../core/types';
import type { WasmEmulator } from './vendor/esp_emu.js';
import { espCosimMessages } from './esp32Cosim';

const MAX_CYCLES_PER_SLICE = 2_000_000;
const WIFI_SSID = 'myssid';
const WIFI_PASSWORD = '';
const OUTPUT_OHMS = 40;
const INPUT_OHMS = 1e8;
const COSIM_PEER = 'cirkit';
const MAX_COSIM_MESSAGES_PER_SLICE = 256;

export const ESP32_RUNTIME_CAPABILITIES: RuntimeCapabilities = {
  executionMode: 'browser-worker',
  supportedFirmwareFormats: ['bin'],
  canStepInstruction: false,
  canStepCycles: true,
  canPauseResume: true,
  hasSerialMonitor: true,
  supportsPullUp: true,
  supportsPullDown: true,
  supportedPeripherals: {
    gpio: 'emulated',
    // ADC inputs, PWM waveforms and bus transactions use co-simulation.
    adc: 'emulated',
    pwm: 'emulated',
    uart: 'emulated',
    // The ESP emulator services I2C transactions and connected LCD targets.
    i2c: 'emulated',
    // Basic transfers and a wired MOSI/MISO loopback work; device-specific
    // slave models are not yet available.
    spi: 'partial',
    timers: 'emulated',
    interrupts: 'emulated',
    // Wi-Fi is an emulated AP; internet needs the external relay. The vendored
    // BLE controller API is not yet connected to simulated BLE peripherals.
    wifi: 'partial',
    ble: 'partial',
    // No analog DAC output or capacitive touch bridge is exposed to circuits.
    dac: 'unsupported',
    touch: 'unsupported',
  },
};

type EmulatorConstructor = new (chip: string) => WasmEmulator;
let Emulator: EmulatorConstructor | null = null;

/** Called by the dedicated browser worker after loading Espressif's WASM module. */
export function setESP32EmulatorConstructor(ctor: EmulatorConstructor): void {
  Emulator = ctor;
}

export class ESP32Runtime implements MicrocontrollerRuntime {
  readonly boardId: string;
  readonly backendId = 'esp32-wasm';
  readonly capabilities = ESP32_RUNTIME_CAPABILITIES;
  readonly clockDomain: SimulationClockDomain;

  private emulator: WasmEmulator | null = null;
  private firmwareLoaded = false;
  private firmwareFormat: FirmwareArtifact['format'] | undefined;
  private initialized = false;
  private paused = true;
  private disposed = false;
  private currentVcc: number;
  private externalVoltages: Record<string, number> = {};
  private externalConnected: Record<string, boolean> = {};
  private pinStates: Record<string, McuPinElectricalState> = {};
  private lastError: string | null = null;
  private serialBaudRate = 115200;
  private i2cSlaveAddresses: number[] = [];
  private spiLoopback = false;
  private cosimRegistrationKey = '';
  private pendingI2cWriteEvents: Array<{ address: number; bytes: number[] }> = [];
  private pendingSpiTransferEvents: Array<{ bus: number; chipSelectSlot: number; write: number[]; readLength: number }> = [];
  private pwmByGpio: Record<number, { periodNs: bigint; highNs: bigint }> = {};
  private wifiConfig: NonNullable<BoardDefinition['wifiSimulation']>;

  constructor(readonly board: BoardDefinition) {
    this.boardId = board.id;
    this.currentVcc = board.vcc;
    this.wifiConfig = {
      ssid: board.wifiSimulation?.ssid ?? WIFI_SSID,
      password: board.wifiSimulation?.password ?? WIFI_PASSWORD,
      internetAccess: board.wifiSimulation?.internetAccess ?? false,
      relayUrl: board.wifiSimulation?.relayUrl ?? '',
    };
    this.clockDomain = {
      boardId: board.id,
      clockHz: board.clockHz,
      maxCyclesPerSlice: MAX_CYCLES_PER_SLICE,
      timeScale: 1,
    };
  }

  configureWifiSimulation(config: NonNullable<BoardDefinition['wifiSimulation']>): void {
    const ssid = config.ssid.trim();
    const password = config.password;
    if (!ssid || new TextEncoder().encode(ssid).length > 32) {
      throw new Error('Wi-Fi SSID must contain 1–32 UTF-8 bytes.');
    }
    if (password && (password.length < 8 || password.length > 63)) {
      throw new Error('Wi-Fi password must be empty or 8–63 characters.');
    }
    const relayUrl = config.relayUrl?.trim() ?? '';
    if (config.internetAccess && !relayUrl) {
      throw new Error('Enter the esp-emu-relay WebSocket URL to enable internet access.');
    }
    if (config.internetAccess) {
      let parsed: URL;
      try { parsed = new URL(relayUrl); } catch { throw new Error('Enter a valid Wi-Fi relay URL.'); }
      if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
        throw new Error('Wi-Fi relay URL must use ws:// or wss://.');
      }
    }
    this.wifiConfig = { ssid, password, internetAccess: config.internetAccess, relayUrl };
  }

  initialize(): void {
    this.assertUsable();
    if (!Emulator) {
      throw new Error('ESP32 browser emulator has not finished loading.');
    }
    this.emulator?.free();
    const emulator = new Emulator('esp32');
    emulator.load_default_rom();
    emulator.set_wifi_config(this.wifiConfig.ssid, this.wifiConfig.password);
    // The emulator's built-in soft AP/DHCP works offline. Internet traffic is
    // bridged only when the user opts in and provides a running esp-emu-relay.
    if (this.wifiConfig.internetAccess && this.wifiConfig.relayUrl) {
      emulator.net_set_relay(this.wifiConfig.relayUrl);
    }
    emulator.cosim_attach(1_000);
    this.emulator = emulator;
    this.initialized = true;
    this.paused = true;
    this.firmwareLoaded = false;
    this.firmwareFormat = undefined;
    this.pinStates = this.buildPinStates();
    this.cosimRegistrationKey = '';
    this.pendingI2cWriteEvents = [];
    this.pendingSpiTransferEvents = [];
    this.pwmByGpio = {};
    this.syncCosimRegistration();
  }

  loadFirmware(firmware: FirmwareArtifact | string): void {
    this.assertUsable();
    const payload = typeof firmware === 'string' ? firmware : firmware.payload;
    const format = typeof firmware === 'string' ? 'bin' : firmware.format;
    if (format !== 'bin') {
      throw new Error(`ESP32 browser runtime expects a merged flash .bin image, got "${format}".`);
    }
    if (typeof firmware !== 'string' && firmware.encoding !== 'base64') {
      throw new Error('ESP32 flash firmware must be base64 encoded.');
    }
    if (!payload.trim()) throw new Error('ESP32 firmware image is empty.');

    // Espressif's browser runner creates a fresh chip for each firmware load.
    // This also makes recompiling and reloading a sketch deterministic.
    this.initialize();
    const bytes = decodeBase64(payload);
    if (bytes.byteLength < 4) throw new Error('ESP32 firmware image is too small to be valid.');
    this.emulator!.load_firmware(bytes);
    this.firmwareLoaded = true;
    this.firmwareFormat = 'bin';
    this.paused = false;
    this.lastError = null;
    this.pinStates = this.buildPinStates();
  }

  start(): void { this.paused = false; }
  stop(): void { this.paused = true; }

  setPinInputVoltages(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vcc = this.board.vcc,
    _aref?: number,
    i2cSlaveAddresses: readonly number[] = [],
    spiLoopback = false,
  ): void {
    this.externalVoltages = { ...voltages };
    this.externalConnected = { ...connectedPins };
    this.currentVcc = vcc;
    this.i2cSlaveAddresses = [...new Set(i2cSlaveAddresses)].filter(
      (address) => Number.isInteger(address) && address >= 0 && address <= 0x7f,
    );
    this.spiLoopback = spiLoopback;
    this.syncCosimRegistration();
    this.driveAnalogInputs();
  }

  sendSerialBytes(bytes: readonly number[]): void {
    if (!this.emulator || this.disposed || bytes.length === 0) return;
    this.emulator.uart_input(new Uint8Array(bytes));
  }

  executeCycles(maxCycles: number): McuExecutionSliceResult {
    this.assertUsable();
    if (!this.emulator) this.initialize();
    const emulator = this.emulator!;
    const startCycles = emulator.cycles();
    let output = '';

    if (this.firmwareLoaded && !this.paused) {
      this.applyDigitalInputs();
      try {
        this.pumpCosim();
        let remaining = Math.max(0, Math.min(MAX_CYCLES_PER_SLICE, Math.floor(maxCycles)));
        let safety = 0;
        while (remaining > 0 && safety < MAX_COSIM_MESSAGES_PER_SLICE) {
          const before = emulator.cycles();
          output += emulator.run_until(remaining);
          const progressed = Math.max(0, emulator.cycles() - before);
          remaining -= progressed;
          this.pumpCosim();
          safety += 1;
          if (progressed === 0 && !emulator.cosim_awaiting_device()) break;
        }
        if (emulator.needs_restart()) emulator.restart();
        if (emulator.faulted()) {
          this.lastError = emulator.fault_report() || 'ESP32 firmware faulted.';
          this.paused = true;
        }
      } catch (error) {
        this.lastError = error instanceof Error ? error.message : String(error);
        this.paused = true;
      }
    }

    this.pinStates = this.buildPinStates();
    const serialTxBytes = output ? Array.from(new TextEncoder().encode(output)) : [];
    const i2cWriteEvents = this.pendingI2cWriteEvents;
    this.pendingI2cWriteEvents = [];
    const spiTransferEvents = this.pendingSpiTransferEvents;
    this.pendingSpiTransferEvents = [];
    const led = this.pinStates[this.board.electrical.builtInLedPinId ?? 'd2'];
    const builtInLedDuty = led?.dutyCycle ?? (led?.mode === 'output_high' ? 1 : 0);
    const totalCycles = emulator.cycles();

    return {
      cyclesExecuted: Math.max(0, totalCycles - startCycles),
      totalCycles,
      simTimeMs: emulator.emulated_us() / 1000,
      pinStates: { ...this.pinStates },
      serialTxBytes,
      i2cWriteEvents,
      spiTransferEvents,
      txActive: serialTxBytes.length > 0,
      rxActive: false,
      baudRate: this.serialBaudRate,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: emulator.pc(),
      wifiRelay: this.getWifiRelayStatus(),
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  stepInstruction(): McuExecutionSliceResult {
    throw new Error('The ESP32 emulator advances in cycle slices; instruction stepping is not supported.');
  }

  pause(): void { this.paused = true; }
  resume(): void { if (!this.disposed) this.paused = false; }
  reset(): void {
    this.assertUsable();
    if (this.firmwareLoaded) this.emulator?.restart();
    else this.initialize();
    this.paused = false;
    this.lastError = null;
    this.pinStates = this.buildPinStates();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.paused = true;
    this.emulator?.free();
    this.emulator = null;
  }

  getState(): McuRuntimeSnapshot {
    const emulator = this.emulator;
    return {
      boardId: this.boardId,
      backendId: this.backendId,
      initialized: this.initialized,
      running: this.firmwareLoaded && !this.paused && !this.disposed,
      paused: this.paused,
      firmwareLoaded: this.firmwareLoaded,
      firmwareFormat: this.firmwareFormat,
      totalCycles: emulator?.cycles() ?? 0,
      simTimeMs: emulator ? emulator.emulated_us() / 1000 : 0,
      pc: emulator?.pc() ?? 0,
      baudRate: this.serialBaudRate,
      pinStates: { ...this.pinStates },
      capabilities: this.capabilities,
    };
  }

  getDiagnostics(): McuRuntimeDiagnostics {
    const emulator = this.emulator;
    return {
      boardId: this.boardId,
      backendId: this.backendId,
      mcu: this.board.mcu,
      architecture: this.board.architecture,
      clockHz: this.board.clockHz,
      totalCycles: emulator?.cycles() ?? 0,
      simTimeMs: emulator ? emulator.emulated_us() / 1000 : 0,
      pc: emulator?.pc() ?? 0,
      sp: 0,
      sreg: 0,
      baudRate: this.serialBaudRate,
      floatingInputPins: this.board.pins
        .filter((pin) => pin.gpioNumber !== undefined && !this.externalConnected[pin.pinId])
        .map((pin) => pin.pinId),
      adcVoltages: Object.fromEntries(
        this.board.pins
          .filter((pin) => pin.gpioNumber !== undefined && pin.capabilities.includes('analog') && this.externalConnected[pin.pinId])
          .map((pin) => [pin.pinId, this.externalVoltages[pin.pinId] ?? 0]),
      ),
      lastError: this.lastError,
    };
  }

  private applyDigitalInputs(): void {
    const state = this.emulator!.gpio_state();
    for (const pin of this.board.pins) {
      const gpio = pin.gpioNumber;
      if (gpio === undefined || !this.externalConnected[pin.pinId]) continue;
      const mask = 1 << (gpio & 31);
      const outputEnable = gpio < 32 ? state[2] : state[3];
      if ((outputEnable & mask) !== 0) continue;
      this.emulator!.gpio_set_input(gpio, (this.externalVoltages[pin.pinId] ?? 0) >= this.board.electrical.logicHighMinV);
    }
  }

  private getI2cGpios(): { scl: number; sda: number } | null {
    const scl = this.board.pins.find((pin) => pin.capabilities.includes('i2c') && pin.gpioNumber === 22)?.gpioNumber;
    const sda = this.board.pins.find((pin) => pin.capabilities.includes('i2c') && pin.gpioNumber === 21)?.gpioNumber;
    return scl === undefined || sda === undefined ? null : { scl, sda };
  }

  private getAnalogGpios(): number[] {
    return this.board.pins
      .filter((pin) => pin.capabilities.includes('analog') && pin.gpioNumber !== undefined)
      .map((pin) => pin.gpioNumber!);
  }

  private getPwmGpios(): number[] {
    return this.board.pins
      .filter((pin) => pin.gpioNumber !== undefined && pin.capabilities.includes('pwm'))
      .map((pin) => pin.gpioNumber!);
  }

  private getConnectedSpiChipSelectGpios(): number[] {
    // Register the DevKit's default VSPI/HSPI select pads. Other SPI pins are
    // data/clock lines; treating every connected SPI-capable pad as CS shifts
    // the emulator's chip-select slot mapping and causes transfers to miss.
    const defaultSelectGpios = new Set([5, 15]);
    return this.board.pins
      .filter((pin) => pin.gpioNumber !== undefined && defaultSelectGpios.has(pin.gpioNumber))
      .map((pin) => pin.gpioNumber!)
      .filter((gpio, index, all) => all.indexOf(gpio) === index)
      .sort((a, b) => a - b);
  }

  private syncCosimRegistration(): void {
    const emulator = this.emulator;
    const i2c = this.getI2cGpios();
    if (!emulator || !i2c) return;
    const addresses = [...this.i2cSlaveAddresses].sort((a, b) => a - b);
    const pwmGpios = this.getPwmGpios();
    const spiChipSelectGpios = this.getConnectedSpiChipSelectGpios();
    const key = `${addresses.join(',')}|${this.getAnalogGpios().join(',')}|${pwmGpios.join(',')}|${spiChipSelectGpios.join(',')}`;
    if (key === this.cosimRegistrationKey) return;
    if (this.cosimRegistrationKey) emulator.cosim_unplug(COSIM_PEER);
    this.cosimRegistrationKey = key;
    emulator.cosim_push_inbound(
      COSIM_PEER,
      espCosimMessages.registration(addresses, this.getAnalogGpios(), i2c.scl, i2c.sda, pwmGpios, spiChipSelectGpios),
    );
    emulator.cosim_service();
    this.pumpCosim();
  }

  private driveAnalogInputs(): void {
    const emulator = this.emulator;
    if (!emulator) return;
    const timeNs = BigInt(Math.max(0, Math.floor(emulator.emulated_us()))) * 1_000n;
    for (const pin of this.board.pins) {
      if (
        pin.gpioNumber === undefined || !pin.capabilities.includes('analog') ||
        !this.externalConnected[pin.pinId]
      ) continue;
      const millivolts = Math.round(Math.max(0, Math.min(this.currentVcc, this.externalVoltages[pin.pinId] ?? 0)) * 1000);
      emulator.cosim_push_inbound(
        COSIM_PEER,
        espCosimMessages.analogDrive(pin.gpioNumber, millivolts, timeNs),
      );
    }
    emulator.cosim_service();
    this.pumpCosim();
  }

  private pumpCosim(): void {
    const emulator = this.emulator;
    if (!emulator) return;
    for (let count = 0; count < MAX_COSIM_MESSAGES_PER_SLICE; count += 1) {
      const frame = emulator.cosim_take_outbound();
      if (frame.length === 0) break;
      const decoded = espCosimMessages.decodeFrame(frame);
      if (!decoded) continue;
      // The emulator also emits broadcast lifecycle messages; only consume
      // requests addressed to Cirkit's virtual hardware bridge.
      if (decoded.topic !== `@${COSIM_PEER}`) continue;
      const request = espCosimMessages.decodeI2cRequest(decoded.payload);
      if (request) {
        const acknowledged = this.i2cSlaveAddresses.includes(request.address);
        if (request.write.length > 0) {
          this.pendingI2cWriteEvents.push({ address: request.address, bytes: request.write });
        }
        const timeNs = BigInt(Math.max(0, Math.floor(emulator.emulated_us()))) * 1_000n;
        emulator.cosim_push_inbound(
          COSIM_PEER,
          espCosimMessages.i2cReply(request.correlationId, request.readLength, timeNs, acknowledged),
        );
        emulator.cosim_service();
        continue;
      }

      const spiRequest = espCosimMessages.decodeSpiRequest(decoded.payload);
      if (spiRequest) {
        this.pendingSpiTransferEvents.push({
          bus: spiRequest.bus,
          chipSelectSlot: spiRequest.chipSelectSlot,
          write: spiRequest.write,
          readLength: spiRequest.readLength,
        });
        const timeNs = BigInt(Math.max(0, Math.floor(emulator.emulated_us()))) * 1_000n;
        const acknowledged = this.spiLoopback;
        const response = Array.from({ length: spiRequest.readLength }, (_, index) =>
          this.spiLoopback ? (spiRequest.write[index] ?? 0xff) : 0xff,
        );
        // The co-simulation bus expects a reply even for write-only transfers;
        // omitting it leaves firmware blocked awaiting the virtual SPI target.
        emulator.cosim_push_inbound(
          COSIM_PEER,
          espCosimMessages.spiReply(spiRequest.correlationId, response, timeNs, acknowledged),
        );
        emulator.cosim_service();
        continue;
      }

      const pwm = espCosimMessages.decodePwmState(decoded.payload);
      if (pwm) this.pwmByGpio[pwm.gpio] = { periodNs: pwm.periodNs, highNs: pwm.highNs };
    }
  }

  private getWifiRelayStatus(): NonNullable<McuExecutionSliceResult['wifiRelay']> {
    if (!this.wifiConfig.internetAccess) {
      return { configured: false, connected: null, unreachable: false, activeFlows: 0, refusedFlows: 0 };
    }
    const state = this.emulator?.net_relay_state?.();
    if (!state || typeof state !== 'object') {
      return { configured: true, connected: null, unreachable: false, activeFlows: 0, refusedFlows: 0 };
    }
    const relay = state as {
      connected?: unknown;
      unreachable?: unknown;
      flows?: unknown;
      refused?: unknown;
    };
    return {
      configured: true,
      connected: typeof relay.connected === 'boolean' ? relay.connected : null,
      unreachable: relay.unreachable === true,
      activeFlows: typeof relay.flows === 'number' && Number.isFinite(relay.flows) ? relay.flows : 0,
      refusedFlows: Array.isArray(relay.refused) ? relay.refused.length : 0,
    };
  }

  private buildPinStates(): Record<string, McuPinElectricalState> {
    const state = this.emulator?.gpio_state() ?? new Uint32Array(4);
    const states: Record<string, McuPinElectricalState> = {};
    for (const pin of this.board.pins) {
      const gpio = pin.gpioNumber;
      if (gpio !== undefined) {
        const mask = 1 << (gpio & 31);
        const output = gpio < 32 ? state[0] : state[1];
        const enabled = gpio < 32 ? state[2] : state[3];
        const isOutput = (enabled & mask) !== 0;
        const high = (output & mask) !== 0;
        states[pin.pinId] = {
          pinId: pin.pinId,
          mode: isOutput ? (high ? 'output_high' : 'output_low') : 'input',
          drivenVoltage: isOutput && high ? this.currentVcc : 0,
          driverVoltageNominal: isOutput ? this.currentVcc : undefined,
          dutyCycle: isOutput && high ? 1 : 0,
          impedanceOhms: isOutput ? OUTPUT_OHMS : INPUT_OHMS,
          floating: !isOutput && !this.externalConnected[pin.pinId],
          sampledHigh: !isOutput && this.externalConnected[pin.pinId]
            ? (this.externalVoltages[pin.pinId] ?? 0) >= this.board.electrical.logicHighMinV
            : undefined,
        };
        const pwm = this.pwmByGpio[gpio];
        if (pwm && pwm.periodNs > 0n) {
          const dutyCycle = Math.max(0, Math.min(1, Number(pwm.highNs) / Number(pwm.periodNs)));
          states[pin.pinId] = {
            ...states[pin.pinId],
            mode: dutyCycle >= 0.5 ? 'output_high' : 'output_low',
            drivenVoltage: dutyCycle * this.currentVcc,
            driverVoltageNominal: this.currentVcc,
            dutyCycle,
            pwmFrequencyHz: 1e9 / Number(pwm.periodNs),
            impedanceOhms: OUTPUT_OHMS,
            floating: false,
          };
        }
        continue;
      }

      const rail = this.board.electrical.powerRails?.find((item) => item.pinId === pin.pinId);
      const railVoltage = pin.pinId === this.board.electrical.primaryVccPinId
        ? this.currentVcc
        : rail?.nominalVoltage;
      states[pin.pinId] = pin.capabilities.includes('ground')
        ? { pinId: pin.pinId, mode: 'ground', drivenVoltage: 0, dutyCycle: 0, impedanceOhms: 0.01 }
        : rail
          ? { pinId: pin.pinId, mode: 'power', drivenVoltage: railVoltage ?? rail.nominalVoltage, dutyCycle: 1, impedanceOhms: rail.impedanceOhms }
          : { pinId: pin.pinId, mode: 'input', drivenVoltage: 0, dutyCycle: 0, impedanceOhms: INPUT_OHMS };
    }
    return states;
  }

  private assertUsable(): void {
    if (this.disposed) throw new Error('ESP32 runtime has been disposed.');
  }
}

function decodeBase64(payload: string): Uint8Array {
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const ESP32RuntimeBackend: RuntimeBackend = {
  id: 'esp32-wasm',
  displayName: 'Espressif ESP32 WebAssembly emulator',
  executionMode: 'browser-worker',
  supportedArchitectures: ['xtensa-lx6'],
  supportedMcus: ['ESP32-WROOM-32'],
  capabilities: ESP32_RUNTIME_CAPABILITIES,
  supportsBoard: (board) => board.architecture === 'xtensa-lx6' && board.mcu === 'ESP32-WROOM-32',
  createRuntime: (board) => new ESP32Runtime(board),
};

runtimeBackendRegistry.registerBackend(ESP32RuntimeBackend);
