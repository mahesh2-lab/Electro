import { buildFullPinStateMap } from '../../core/pinStates';
import {
  AVRClock,
  AVREEPROM,
  AVRWatchdog,
  CPU,
  EEPROMMemoryBackend,
  avrInstruction,
  clockConfig,
  eepromConfig,
  watchdogConfig,
} from 'avr8js';
import { runtimeBackendRegistry } from '../../core/RuntimeBackendRegistry';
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
} from '../../core/types';
import { ARDUINO_UNO_BOARD } from '../boards/ArduinoUno';
import { AVRADCAdapter } from './AVRADCAdapter';
import { AVRGPIOAdapter } from './AVRGPIOAdapter';
import { AVRSerialAdapter } from './AVRSerialAdapter';
import { AVRTWIAdapter } from './AVRTWIAdapter';
import { AVRTimerAdapter } from './AVRTimerAdapter';
import { parseIntelHexToProgMem } from './intelHex';

const MAX_CYCLES_PER_SLICE = 2_000_000;
const SUPPORTED_AVR_MCUS = new Set(['ATmega328P', 'ATmega328PB', 'ATmega2560']);

export const AVR_RUNTIME_CAPABILITIES: RuntimeCapabilities = {
  executionMode: 'browser-worker',
  supportedFirmwareFormats: ['intel-hex'],
  canStepInstruction: true,
  canStepCycles: true,
  canPauseResume: true,
  hasSerialMonitor: true,
  supportsPullUp: true,
  supportsPullDown: false,
  supportedPeripherals: {
    gpio: 'emulated',
    adc: 'emulated',
    pwm: 'emulated',
    uart: 'emulated',
    timers: 'emulated',
    interrupts: 'emulated',
    eeprom: 'emulated',
    watchdog: 'emulated',
    spi: 'partial',
    i2c: 'emulated',
  },
};

interface AvrHardwareStack {
  cpu: CPU;
  clock: AVRClock;
  watchdog: AVRWatchdog;
  eeprom: AVREEPROM;
  gpio: AVRGPIOAdapter;
  adc: AVRADCAdapter;
  timers: AVRTimerAdapter;
  serial: AVRSerialAdapter;
  twi: AVRTWIAdapter;
}

/**
 * Pure ATmega328P / AVR execution backend built on avr8js.
 * Independent of React, DOM, and Next.js server APIs.
 */
export class AVRRuntime implements MicrocontrollerRuntime {
  readonly boardId: string;
  readonly backendId = 'avr8js';
  readonly capabilities: RuntimeCapabilities = AVR_RUNTIME_CAPABILITIES;
  readonly clockDomain: SimulationClockDomain;

  private progMem: Uint16Array;
  private firmwareLoaded = false;
  private initialized = false;
  private paused = false;
  private disposed = false;
  private lastError: string | null = null;

  private hw: AvrHardwareStack | null = null;
  private eepromBackend: EEPROMMemoryBackend;

  private externalVoltages: Record<string, number> = {};
  private externalConnected: Record<string, boolean> = {};
  private externalI2cAddresses: number[] = [];
  private currentVcc: number;
  private currentAref?: number;
  private lastPinStates: Record<string, McuPinElectricalState> = {};
  private lastFloatingPins: string[] = [];

  constructor(readonly board: BoardDefinition = ARDUINO_UNO_BOARD) {
    this.boardId = board.id;
    this.currentVcc = board.vcc;
    this.clockDomain = {
      boardId: board.id,
      clockHz: board.clockHz,
      maxCyclesPerSlice: MAX_CYCLES_PER_SLICE,
      timeScale: 1.0,
    };
    this.progMem = new Uint16Array(board.flashBytes / 2);
    this.progMem.fill(0xffff);
    this.eepromBackend = new EEPROMMemoryBackend(board.eepromBytes);
  }

  loadFirmware(firmware: FirmwareArtifact | string): void {
    this.assertNotDisposed();
    let intelHex: string;
    if (typeof firmware === 'string') {
      intelHex = firmware;
    } else {
      if (firmware.format !== 'intel-hex') {
        throw new Error(
          `AVRRuntime (${this.boardId}) does not support firmware format "${firmware.format}". Expected "intel-hex".`
        );
      }
      if (firmware.encoding === 'base64') {
        throw new Error(
          'AVRRuntime expects UTF-8 Intel HEX text payload rather than raw binary.'
        );
      }
      intelHex = firmware.payload;
    }

    this.progMem = parseIntelHexToProgMem(intelHex, this.board.flashBytes);
    this.firmwareLoaded = true;
    this.lastError = null;
    this.initialize();
  }

  initialize(): void {
    this.assertNotDisposed();
    const cpu = new CPU(this.progMem, this.board.sramBytes);
    const clock = new AVRClock(cpu, this.board.clockHz, clockConfig);
    const watchdog = new AVRWatchdog(cpu, watchdogConfig, clock);
    const eeprom = new AVREEPROM(cpu, this.eepromBackend, eepromConfig);
    const gpio = new AVRGPIOAdapter(cpu, this.board.pins, this.board.vcc);
    const adc = new AVRADCAdapter(cpu, this.board.pins, this.board.vcc);
    const timers = new AVRTimerAdapter(cpu);
    const serial = new AVRSerialAdapter(cpu, this.board.clockHz);
    const twi = new AVRTWIAdapter(cpu, this.board.clockHz);
    twi.setSlaveAddresses(this.externalI2cAddresses);

    this.hw = { cpu, clock, watchdog, eeprom, gpio, adc, timers, serial, twi };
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
      this.currentVcc,
      this.currentAref
    );
    this.lastPinStates = buildFullPinStateMap(
      this.board,
      this.currentVcc,
      gpio.collectSliceStates(this.board.clockHz, this.currentVcc).pinStates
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
    aref?: number,
    i2cSlaveAddresses: readonly number[] = []
  ): void {
    this.externalVoltages = { ...voltages };
    this.externalConnected = { ...connectedPins };
    this.currentVcc = vcc;
    this.currentAref = aref;
    this.externalI2cAddresses = [...i2cSlaveAddresses];

    if (this.hw) {
      this.hw.twi.setSlaveAddresses(this.externalI2cAddresses);
      this.hw.gpio.applyExternalInputs(
        this.externalVoltages,
        this.externalConnected,
        this.currentVcc
      );
      this.hw.adc.applyAnalogVoltages(
        this.externalVoltages,
        this.externalConnected,
        this.currentVcc,
        this.currentAref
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

    const boundedTarget = Math.max(
      0,
      Math.min(MAX_CYCLES_PER_SLICE, Math.floor(maxCycles))
    );
    const startCycles = hw.cpu.cycles;
    const targetCycle = startCycles + boundedTarget;

    hw.gpio.beginSlice();
    hw.gpio.applyExternalInputs(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc
    );
    hw.adc.applyAnalogVoltages(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc,
      this.currentAref
    );

    let steps = 0;
    const maxStepsGuard = Math.max(1024, boundedTarget + 64);

    try {
      while (hw.cpu.cycles < targetCycle && steps < maxStepsGuard) {
        avrInstruction(hw.cpu);
        hw.cpu.tick();
        steps++;
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.paused = true;
    }

    return this.finalizeSlice(hw, hw.cpu.cycles - startCycles);
  }

  stepInstruction(): McuExecutionSliceResult {
    this.assertNotDisposed();
    if (!this.hw) this.initialize();
    const hw = this.hw!;

    if (!this.firmwareLoaded) {
      return this.buildIdleSliceResult(hw);
    }

    const startCycles = hw.cpu.cycles;
    hw.gpio.beginSlice();
    hw.gpio.applyExternalInputs(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc
    );
    hw.adc.applyAnalogVoltages(
      this.externalVoltages,
      this.externalConnected,
      this.currentVcc,
      this.currentAref
    );

    try {
      avrInstruction(hw.cpu);
      hw.cpu.tick();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.paused = true;
    }

    return this.finalizeSlice(hw, hw.cpu.cycles - startCycles);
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
      firmwareFormat: this.firmwareLoaded ? 'intel-hex' : undefined,
      totalCycles: hw?.cpu.cycles ?? 0,
      simTimeMs: hw ? (hw.cpu.cycles / this.board.clockHz) * 1000 : 0,
      pc: hw?.cpu.pc ?? 0,
      baudRate: hw?.serial.usart.baudRate || 9600,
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
      clockHz: this.board.clockHz,
      totalCycles: hw?.cpu.cycles ?? 0,
      simTimeMs: hw ? (hw.cpu.cycles / this.board.clockHz) * 1000 : 0,
      pc: hw?.cpu.pc ?? 0,
      sp: hw?.cpu.SP ?? 0,
      sreg: hw?.cpu.SREG ?? 0,
      baudRate: hw?.serial.usart.baudRate || 9600,
      floatingInputPins: [...this.lastFloatingPins],
      adcVoltages: hw?.adc.getChannelVoltages() ?? {},
      lastError: this.lastError,
    };
  }

  private finalizeSlice(
    hw: AvrHardwareStack,
    cyclesExecuted: number
  ): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } =
      hw.gpio.collectSliceStates(this.board.clockHz, this.currentVcc);
    const fullPinStates = buildFullPinStateMap(this.board, this.currentVcc, gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;

    const serialOut = hw.serial.drainSlice();
    const ledPinId = this.board.electrical.builtInLedPinId ?? 'd13';
    const ledPin = fullPinStates[ledPinId];
    const builtInLedDuty =
      ledPin?.mode === 'output_high' || ledPin?.mode === 'output_low'
        ? ledPin.dutyCycle
        : 0;

    return {
      cyclesExecuted,
      totalCycles: hw.cpu.cycles,
      simTimeMs: (hw.cpu.cycles / this.board.clockHz) * 1000,
      pinStates: fullPinStates,
      serialTxBytes: serialOut.txBytes,
      txActive: serialOut.txActive,
      rxActive: serialOut.rxActive,
      baudRate: serialOut.baudRate,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: hw.cpu.pc,
      i2cWriteEvents: hw.twi.drainWriteEvents(),
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private buildIdleSliceResult(hw: AvrHardwareStack): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } =
      hw.gpio.collectSliceStates(this.board.clockHz, this.currentVcc);
    const fullPinStates = buildFullPinStateMap(this.board, this.currentVcc, gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;
    const ledPinId = this.board.electrical.builtInLedPinId ?? 'd13';
    const ledPin = fullPinStates[ledPinId];
    const builtInLedDuty =
      ledPin?.mode === 'output_high' || ledPin?.mode === 'output_low'
        ? ledPin.dutyCycle
        : 0;

    return {
      cyclesExecuted: 0,
      totalCycles: hw.cpu.cycles,
      simTimeMs: (hw.cpu.cycles / this.board.clockHz) * 1000,
      pinStates: fullPinStates,
      serialTxBytes: [],
      i2cWriteEvents: hw.twi.drainWriteEvents(),
      txActive: false,
      rxActive: false,
      baudRate: hw.serial.usart.baudRate || 9600,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: hw.cpu.pc,
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error(`AVRRuntime for "${this.boardId}" has been disposed.`);
    }
  }
}

export const AVRRuntimeBackend: RuntimeBackend = {
  id: 'avr8js',
  displayName: 'avr8js (ATmega AVR)',
  executionMode: 'browser-worker',
  supportedArchitectures: ['avr'],
  supportedMcus: Array.from(SUPPORTED_AVR_MCUS),
  capabilities: AVR_RUNTIME_CAPABILITIES,
  supportsBoard: (board) =>
    board.architecture === 'avr' && SUPPORTED_AVR_MCUS.has(board.mcu),
  createRuntime: (board) => new AVRRuntime(board),
};

runtimeBackendRegistry.registerBackend(AVRRuntimeBackend);
