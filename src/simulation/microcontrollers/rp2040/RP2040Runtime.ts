import { buildFullPinStateMap } from '../core/pinStates';
import { ConsoleLogger, LogLevel, RP2040, Simulator } from 'rp2040js';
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
import { bootromB1 } from './bootromB1';
import { PICO_BUILTIN_LED_PIN_ID } from './PicoPinMap';
import { RASPBERRY_PI_PICO_BOARD } from './RaspberryPiPico';
import { RP2040ADCAdapter } from './RP2040ADCAdapter';
import { RP2040GPIOAdapter } from './RP2040GPIOAdapter';
import { RP2040SerialAdapter } from './RP2040SerialAdapter';
import { parseRp2040Firmware, type ParsedRp2040Firmware } from './picoFirmware';

/** Cap instructions per slice to keep browser/worker execution responsive at 125 MHz */
const MAX_INSTRUCTIONS_PER_SLICE = 600_000;
const MAX_CYCLES_PER_SLICE = 3_125_000; // 25 ms @ 125 MHz

export const RP2040_RUNTIME_CAPABILITIES: RuntimeCapabilities = {
  executionMode: 'browser-worker',
  supportedFirmwareFormats: ['uf2'],
  canStepInstruction: true,
  canStepCycles: true,
  canPauseResume: true,
  hasSerialMonitor: true,
  supportsPullUp: true,
  supportsPullDown: true,
  supportedPeripherals: {
    gpio: 'emulated',
    adc: 'emulated',
    pwm: 'emulated',
    uart: 'emulated',
    timers: 'emulated',
    interrupts: 'emulated',
    watchdog: 'emulated',
    spi: 'partial',
    i2c: 'partial',
    eeprom: 'unsupported',
  },
};

interface Rp2040HardwareStack {
  clock: Simulator['clock'];
  rp2040: RP2040;
  gpio: RP2040GPIOAdapter;
  adc: RP2040ADCAdapter;
  serial: RP2040SerialAdapter;
}

/**
 * Pure Raspberry Pi Pico (RP2040 / ARM Cortex-M0+) runtime built on rp2040js.
 * Preserves loaded flash image across resets (since rp2040.reset() clears flash)
 * and uses SimulationClock nanosecond alarms for sub-slice WFI sleep and PWM accuracy.
 */
export class RP2040Runtime implements MicrocontrollerRuntime {
  readonly boardId: string;
  readonly backendId = 'rp2040js';
  readonly capabilities: RuntimeCapabilities = RP2040_RUNTIME_CAPABILITIES;
  readonly clockDomain: SimulationClockDomain;

  private parsedFirmware: ParsedRp2040Firmware | null = null;
  private firmwareFormat: FirmwareArtifact['format'] | undefined;
  private firmwareLoaded = false;
  private initialized = false;
  private paused = false;
  private disposed = false;
  private lastError: string | null = null;
  private executedCyclesTotal = 0;

  private hw: Rp2040HardwareStack | null = null;
  private externalVoltages: Record<string, number> = {};
  private externalConnected: Record<string, boolean> = {};
  private currentVcc: number;
  private currentAref?: number;
  private lastPinStates: Record<string, McuPinElectricalState> = {};
  private lastFloatingPins: string[] = [];

  constructor(readonly board: BoardDefinition = RASPBERRY_PI_PICO_BOARD) {
    this.boardId = board.id;
    this.currentVcc = board.vcc;
    this.clockDomain = {
      boardId: board.id,
      clockHz: board.clockHz,
      maxCyclesPerSlice: MAX_CYCLES_PER_SLICE,
      timeScale: 1.0,
    };
  }

  loadFirmware(firmware: FirmwareArtifact | string): void {
    this.assertNotDisposed();
    this.parsedFirmware = parseRp2040Firmware(firmware, this.board.flashBytes);
    this.firmwareFormat =
      typeof firmware === 'string' ? 'intel-hex' : firmware.format;
    this.firmwareLoaded = true;
    this.lastError = null;
    this.initialize();
  }

  initialize(): void {
    this.assertNotDisposed();
    this.hw?.gpio.dispose();

    const simulator = new Simulator();
    const clock = simulator.clock;
    const rp2040 = simulator.rp2040;
    rp2040.logger = new ConsoleLogger(LogLevel.Error, true);
    rp2040.loadBootrom(bootromB1);

    if (this.parsedFirmware) {
      rp2040.flash.fill(0xff);
      for (const seg of this.parsedFirmware.flashWrites) {
        rp2040.flash.set(seg.data, seg.offset);
      }
      rp2040.core.PC = 0x10000000;
      if (this.parsedFirmware.entryPointOverride !== undefined) {
        rp2040.core.PC = this.parsedFirmware.entryPointOverride;
      }
    }

    const gpio = new RP2040GPIOAdapter(rp2040, this.board.pins, this.board.vcc);
    const adc = new RP2040ADCAdapter(
      rp2040,
      this.board.pins,
      this.board.adcReferenceV ?? this.board.vcc
    );
    const serial = new RP2040SerialAdapter(rp2040);

    this.hw = { clock, rp2040, gpio, adc, serial };
    this.executedCyclesTotal = 0;
    this.initialized = true;
    this.paused = false;
    this.lastError = null;

    gpio.applyExternalInputs(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc
    );
    adc.applyAnalogVoltages(
      this.externalVoltages,
      this.externalConnected,
      this.currentAref ?? this.board.adcReferenceV ?? this.currentVcc
    );
    this.lastPinStates = buildFullPinStateMap(
      this.board,
      this.currentVcc,
      gpio.collectSliceStates(this.currentVcc).pinStates
    );
  }

  start(): void {
    this.assertNotDisposed();
    if (!this.hw) {
      this.initialize();
    }
    this.paused = false;
  }

  stop(): void {
    if (this.disposed) return;
    this.paused = true;
  }

  setPinInputVoltages(
    voltages: Record<string, number>,
    connectedPins: Record<string, boolean> = {},
    vcc = this.board.vcc,
    aref?: number
  ): void {
    this.externalVoltages = { ...voltages };
    this.externalConnected = { ...connectedPins };
    this.currentVcc = vcc;
    this.currentAref = aref;

    if (this.hw) {
      this.hw.gpio.applyExternalInputs(
        this.externalVoltages,
        this.externalConnected,
        this.currentVcc
      );
      this.hw.adc.applyAnalogVoltages(
        this.externalVoltages,
        this.externalConnected,
        this.currentAref ?? this.board.adcReferenceV ?? this.currentVcc
      );
    }
  }

  sendSerialBytes(bytes: readonly number[]): void {
    if (this.disposed || !this.hw) return;
    this.hw.serial.enqueueRxBytes(bytes);
  }

  executeCycles(maxCycles: number): McuExecutionSliceResult {
    this.assertNotDisposed();
    if (!this.hw) this.initialize();
    const hw = this.hw!;

    if (!this.firmwareLoaded || this.paused) {
      return this.buildIdleSliceResult(hw);
    }

    const boundedCycles = Math.max(
      0,
      Math.min(MAX_CYCLES_PER_SLICE, Math.floor(maxCycles))
    );
    const sliceNanos = (boundedCycles / this.board.clockHz) * 1e9;
    const startNanos = hw.clock.nanos;
    const targetNanos = startNanos + sliceNanos;

    hw.gpio.beginSlice();
    hw.gpio.applyExternalInputs(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc
    );
    hw.adc.applyAnalogVoltages(
      this.externalVoltages,
      this.externalConnected,
      this.currentAref ?? this.board.adcReferenceV ?? this.currentVcc
    );

    let instrCount = 0;
    try {
      while (
        hw.clock.nanos < targetNanos &&
        instrCount < MAX_INSTRUCTIONS_PER_SLICE
      ) {
        const remainingNanos = targetNanos - hw.clock.nanos;
        if (hw.rp2040.core.waiting) {
          const nextAlarm = hw.clock.nanosToNextAlarm;
          const stepNanos =
            nextAlarm > 0
              ? Math.min(nextAlarm, remainingNanos)
              : remainingNanos;
          if (stepNanos <= 0) break;
          hw.clock.tick(stepNanos);
        } else {
          const clkHz = hw.rp2040.clkSys || this.board.clockHz;
          const cycleNanos = 1e9 / clkHz;
          const instrCycles = hw.rp2040.core.executeInstruction();
          hw.clock.tick(instrCycles * cycleNanos);
        }
        instrCount++;
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.paused = true;
    }

    // The scheduler budgets nominal board cycles. Firmware can change clkSys
    // during boot, but that only changes how many instructions fit in a slice.
    const nominalCycles = (nanos: number) => Math.round(nanos * this.board.clockHz / 1e9);
    this.executedCyclesTotal = nominalCycles(hw.clock.nanos);
    const cyclesExecuted = this.executedCyclesTotal - nominalCycles(startNanos);
    return this.finalizeSlice(hw, cyclesExecuted);
  }

  stepInstruction(): McuExecutionSliceResult {
    this.assertNotDisposed();
    if (!this.hw) this.initialize();
    const hw = this.hw!;

    if (!this.firmwareLoaded) {
      return this.buildIdleSliceResult(hw);
    }

    hw.gpio.beginSlice();
    hw.gpio.applyExternalInputs(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc
    );
    hw.adc.applyAnalogVoltages(
      this.externalVoltages,
      this.externalConnected,
      this.currentAref ?? this.board.adcReferenceV ?? this.currentVcc
    );

    let cyclesExecuted = 0;
    try {
      const clkHz = hw.rp2040.clkSys || this.board.clockHz;
      const cycleNanos = 1e9 / clkHz;
      cyclesExecuted = hw.rp2040.core.executeInstruction();
      hw.clock.tick(cyclesExecuted * cycleNanos);
      this.executedCyclesTotal = Math.round(hw.clock.nanos * this.board.clockHz / 1e9);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.paused = true;
    }

    return this.finalizeSlice(hw, cyclesExecuted);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    if (!this.disposed) {
      this.paused = false;
    }
  }

  reset(): void {
    if (this.disposed) return;
    this.initialize();
  }

  dispose(): void {
    this.disposed = true;
    this.paused = true;
    this.hw?.gpio.dispose();
    this.hw = null;
  }

  getState(): McuRuntimeSnapshot {
    const hw = this.hw;
    return {
      boardId: this.boardId,
      backendId: this.backendId,
      initialized: this.initialized,
      running:
        this.initialized && this.firmwareLoaded && !this.paused && !this.disposed,
      paused: this.paused,
      firmwareLoaded: this.firmwareLoaded,
      firmwareFormat: this.firmwareFormat,
      totalCycles: this.executedCyclesTotal,
      simTimeMs: hw ? hw.clock.nanos / 1e6 : 0,
      pc: hw?.rp2040.core.PC ?? 0,
      baudRate: hw?.rp2040.uart[0].baudRate || 115200,
      pinStates: { ...this.lastPinStates },
      capabilities: this.capabilities,
    };
  }

  getDiagnostics(): McuRuntimeDiagnostics {
    const hw = this.hw;
    return {
      boardId: this.boardId,
      backendId: this.backendId,
      mcu: this.board.mcu,
      architecture: this.board.architecture,
      clockHz: hw?.rp2040.clkSys ?? this.board.clockHz,
      totalCycles: this.executedCyclesTotal,
      simTimeMs: hw ? hw.clock.nanos / 1e6 : 0,
      pc: hw?.rp2040.core.PC ?? 0,
      sp: hw?.rp2040.core.SP ?? 0,
      sreg: hw?.rp2040.core.xPSR ?? 0,
      baudRate: hw?.rp2040.uart[0].baudRate || 115200,
      floatingInputPins: [...this.lastFloatingPins],
      adcVoltages: hw?.adc.getChannelVoltages() ?? {},
      lastError: this.lastError,
    };
  }

  private finalizeSlice(
    hw: Rp2040HardwareStack,
    cyclesExecuted: number
  ): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } =
      hw.gpio.collectSliceStates(this.currentVcc);
    const fullPinStates = buildFullPinStateMap(this.board, this.currentVcc, gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;

    const serialOut = hw.serial.drainSlice();
    const ledPin = fullPinStates[PICO_BUILTIN_LED_PIN_ID];
    const builtInLedDuty =
      ledPin?.mode === 'output_high' || ledPin?.mode === 'output_low'
        ? ledPin.dutyCycle
        : 0;

    return {
      cyclesExecuted,
      totalCycles: this.executedCyclesTotal,
      simTimeMs: hw.clock.nanos / 1e6,
      pinStates: fullPinStates,
      serialTxBytes: serialOut.txBytes,
      txActive: serialOut.txActive,
      rxActive: serialOut.rxActive,
      baudRate: serialOut.baudRate,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: hw.rp2040.core.PC,
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private buildIdleSliceResult(hw: Rp2040HardwareStack): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } =
      hw.gpio.collectSliceStates(this.currentVcc);
    const fullPinStates = buildFullPinStateMap(this.board, this.currentVcc, gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;

    const ledPin = fullPinStates[PICO_BUILTIN_LED_PIN_ID];
    const builtInLedDuty =
      ledPin?.mode === 'output_high' || ledPin?.mode === 'output_low'
        ? ledPin.dutyCycle
        : 0;

    return {
      cyclesExecuted: 0,
      totalCycles: this.executedCyclesTotal,
      simTimeMs: hw.clock.nanos / 1e6,
      pinStates: fullPinStates,
      serialTxBytes: [],
      txActive: false,
      rxActive: false,
      baudRate: hw.rp2040.uart[0].baudRate || 115200,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: hw.rp2040.core.PC,
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error(`RP2040Runtime for "${this.boardId}" has been disposed.`);
    }
  }
}

export const RP2040RuntimeBackend: RuntimeBackend = {
  id: 'rp2040js',
  displayName: 'rp2040js (ARM Cortex-M0+)',
  executionMode: 'browser-worker',
  supportedArchitectures: ['arm-cortex-m0plus'],
  supportedMcus: ['RP2040'],
  capabilities: RP2040_RUNTIME_CAPABILITIES,
  supportsBoard: (board) =>
    board.architecture === 'arm-cortex-m0plus' && board.mcu === 'RP2040',
  createRuntime: (board) => new RP2040Runtime(board),
};

runtimeBackendRegistry.registerBackend(RP2040RuntimeBackend);
