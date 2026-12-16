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
import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type {
  MicrocontrollerBoardDefinition,
  MicrocontrollerRuntime,
  McuExecutionSliceResult,
  McuPinElectricalState,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
} from '../../core/types';
import { ARDUINO_UNO_BOARD } from '../boards/ArduinoUno';
import { AVRADCAdapter } from './AVRADCAdapter';
import { AVRGPIOAdapter } from './AVRGPIOAdapter';
import { AVRSerialAdapter } from './AVRSerialAdapter';
import { AVRTimerAdapter } from './AVRTimerAdapter';
import { parseIntelHexToProgMem } from './intelHex';

const MAX_CYCLES_PER_SLICE = 2_000_000;

interface AvrHardwareStack {
  cpu: CPU;
  clock: AVRClock;
  watchdog: AVRWatchdog;
  eeprom: AVREEPROM;
  gpio: AVRGPIOAdapter;
  adc: AVRADCAdapter;
  timers: AVRTimerAdapter;
  serial: AVRSerialAdapter;
}

/**
 * Pure ATmega328P / AVR execution backend built on avr8js.
 * Independent of React, DOM, and Next.js server APIs.
 */
export class AVRRuntime implements MicrocontrollerRuntime {
  readonly boardId: string;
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
  private currentVcc: number;
  private currentAref?: number;
  private lastPinStates: Record<string, McuPinElectricalState> = {};
  private lastFloatingPins: string[] = [];

  constructor(readonly board: MicrocontrollerBoardDefinition = ARDUINO_UNO_BOARD) {
    this.boardId = board.id;
    this.currentVcc = board.vcc;
    this.progMem = new Uint16Array(board.flashBytes / 2);
    this.progMem.fill(0xffff);
    this.eepromBackend = new EEPROMMemoryBackend(board.eepromBytes);
  }

  loadFirmware(intelHex: string): void {
    this.assertNotDisposed();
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

    this.hw = { cpu, clock, watchdog, eeprom, gpio, adc, timers, serial };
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
    this.lastPinStates = this.buildFullPinStateMap(
      gpio.collectSliceStates(this.board.clockHz, this.currentVcc).pinStates
    );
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
      initialized: this.initialized,
      running: this.initialized && this.firmwareLoaded && !this.paused && !this.disposed,
      paused: this.paused,
      firmwareLoaded: this.firmwareLoaded,
      totalCycles: hw?.cpu.cycles ?? 0,
      simTimeMs: hw ? (hw.cpu.cycles / this.board.clockHz) * 1000 : 0,
      pc: hw?.cpu.pc ?? 0,
      baudRate: hw?.serial.usart.baudRate || 9600,
      pinStates: { ...this.lastPinStates },
    };
  }

  getDiagnostics(): McuRuntimeDiagnostics {
    const hw = this.hw;
    return {
      boardId: this.boardId,
      mcu: this.board.mcu,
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

  private finalizeSlice(hw: AvrHardwareStack, cyclesExecuted: number): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } = hw.gpio.collectSliceStates(
      this.board.clockHz,
      this.currentVcc
    );
    const fullPinStates = this.buildFullPinStateMap(gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;

    const serialOut = hw.serial.drainSlice();
    const d13 = fullPinStates.d13;
    const builtInLedDuty = d13?.mode === 'output_high' || d13?.mode === 'output_low'
      ? d13.dutyCycle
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
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private buildIdleSliceResult(hw: AvrHardwareStack): McuExecutionSliceResult {
    const { pinStates: gpioStates, floatingInputPins } = hw.gpio.collectSliceStates(
      this.board.clockHz,
      this.currentVcc
    );
    const fullPinStates = this.buildFullPinStateMap(gpioStates);
    this.lastPinStates = fullPinStates;
    this.lastFloatingPins = floatingInputPins;
    const d13 = fullPinStates.d13;
    const builtInLedDuty = d13?.mode === 'output_high' || d13?.mode === 'output_low'
      ? d13.dutyCycle
      : 0;

    return {
      cyclesExecuted: 0,
      totalCycles: hw.cpu.cycles,
      simTimeMs: (hw.cpu.cycles / this.board.clockHz) * 1000,
      pinStates: fullPinStates,
      serialTxBytes: [],
      txActive: false,
      rxActive: false,
      baudRate: hw.serial.usart.baudRate || 9600,
      builtInLedHigh: builtInLedDuty >= 0.5,
      builtInLedDuty,
      pc: hw.cpu.pc,
      ...(this.lastError ? { runtimeError: this.lastError } : {}),
    };
  }

  private buildFullPinStateMap(
    gpioStates: Record<string, McuPinElectricalState>
  ): Record<string, McuPinElectricalState> {
    const out: Record<string, McuPinElectricalState> = { ...gpioStates };
    for (const pin of this.board.pins) {
      if (out[pin.pinId]) continue;
      if (pin.pinId === '5v' || pin.pinId === 'ioref') {
        out[pin.pinId] = {
          pinId: pin.pinId,
          mode: 'power',
          drivenVoltage: this.currentVcc,
          dutyCycle: 1,
          impedanceOhms: 0.1,
        };
      } else if (pin.pinId === '3v3') {
        out[pin.pinId] = {
          pinId: pin.pinId,
          mode: 'power',
          drivenVoltage: 3.3,
          dutyCycle: 1,
          impedanceOhms: 0.2,
        };
      } else if (pin.capabilities.includes('ground')) {
        out[pin.pinId] = {
          pinId: pin.pinId,
          mode: 'ground',
          drivenVoltage: 0,
          dutyCycle: 0,
          impedanceOhms: 0.01,
        };
      } else {
        out[pin.pinId] = {
          pinId: pin.pinId,
          mode: 'input',
          drivenVoltage: 0,
          dutyCycle: 0,
          impedanceOhms: 1e8,
        };
      }
    }
    return out;
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error(`AVRRuntime for "${this.boardId}" has been disposed.`);
    }
  }
}

microcontrollerRegistry.registerRuntimeFactory(
  ARDUINO_UNO_BOARD.id,
  (board) => new AVRRuntime(board)
);
