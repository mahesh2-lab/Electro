import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from '../../types/circuit';
import '../microcontrollers/arduino/boards/ArduinoUno';
import {
  extractMcuInputVoltages,
  solveCircuitWithMcu,
  type McuSolveContext,
  type McuVisualIndicators,
} from '../microcontrollers/arduino/bridge/ArduinoHardwareBridge';
import {
  COMPILED_HASH_PROP,
  COMPILED_HEX_PROP,
} from '../microcontrollers/arduino/sketch';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type {
  McuPinElectricalState,
  McuRuntimeDiagnostics,
  MicrocontrollerBoardDefinition,
} from '../microcontrollers/core/types';
import { McuWorkerClient } from '../workers/McuWorkerClient';
import { RuntimeLogger, type RuntimeLogEntry } from '../diagnostics/SimulationDiagnostics';

export interface McuTelemetryUpdate {
  partId: string;
  boardId: string;
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  baudRate: number;
  paused: boolean;
  firmwareLoaded: boolean;
  serialTxText?: string;
  diagnostics?: McuRuntimeDiagnostics;
  runtimeError?: string;
}

export interface SimulationSchedulerCallbacks {
  getScene: () => {
    projectName: string;
    parts: PlacedPart[];
    wires: Wire[];
    deviceMap: Record<string, DeviceDefinition>;
  };
  getFirmwareHex?: (part: PlacedPart) => { hex: string | null; hash: string | null };
  onSimulationResult: (result: SimulationResult) => void;
  onMcuTelemetry?: (updates: McuTelemetryUpdate[]) => void;
  onSerialOutput?: (partId: string, chunk: string) => void;
  onLog?: (entry: RuntimeLogEntry) => void;
  onPausedChange?: (paused: boolean) => void;
}

interface ManagedMcu {
  partId: string;
  board: MicrocontrollerBoardDefinition;
  client: McuWorkerClient;
  firmwareHash: string | null;
  firmwareLoaded: boolean;
  pinStates: Record<string, McuPinElectricalState>;
  visual: McuVisualIndicators;
  heldInReset: boolean;
  lastResetLow: boolean;
  serialRxQueue: number[];
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  baudRate: number;
  runtimeError?: string;
}

const MAX_FRAME_DT_MS = 25;
const MIN_FRAME_DT_MS = 4;

function pinStateSignature(
  pinStatesByPart: Record<string, Record<string, McuPinElectricalState>>,
  visualByPart: Record<string, McuVisualIndicators>,
  heldInResetByPart: Record<string, boolean>
): string {
  const parts: string[] = [];
  for (const partId of Object.keys(pinStatesByPart).sort()) {
    const pins = pinStatesByPart[partId];
    const vis = visualByPart[partId];
    const reset = heldInResetByPart[partId] ? '1' : '0';
    const pinStr = Object.keys(pins)
      .sort()
      .map((pid) => {
        const s = pins[pid];
        const duty = Math.round(s.dutyCycle * 200);
        return `${pid}:${s.mode}:${duty}`;
      })
      .join(',');
    parts.push(
      `${partId}|r=${reset}|tx=${vis?.txActive ? 1 : 0}|rx=${vis?.rxActive ? 1 : 0}|${pinStr}`
    );
  }
  return parts.join(';');
}

function decodeSerialBytes(bytes: readonly number[]): string {
  if (bytes.length === 0) return '';
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8', { fatal: false }).decode(
      new Uint8Array(bytes)
    );
  }
  return String.fromCharCode(...bytes);
}

/**
 * Deterministic simulation coordinator that couples CircuitBench's MNA circuit solver
 * with Web Worker-isolated AVR microcontroller execution.
 */
export class SimulationScheduler {
  private readonly mcus = new Map<string, ManagedMcu>();
  private readonly logger = new RuntimeLogger();
  private running = false;
  private paused = false;
  private disposed = false;
  private rafId: number | null = null;
  private stepInFlight = false;
  private lastTickPerfMs = 0;
  private lastSolveSignature = '';
  private lastPartsRef: PlacedPart[] | null = null;
  private lastWiresRef: Wire[] | null = null;
  private lastResult: SimulationResult | null = null;
  private speedScale = 1.0;

  constructor(private readonly callbacks: SimulationSchedulerCallbacks) {}

  isRunning(): boolean {
    return this.running;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setSpeedScale(scale: number): void {
    this.speedScale = Math.max(0.1, Math.min(2.0, scale));
  }

  async start(): Promise<void> {
    if (this.disposed) return;
    await this.stop();
    this.running = true;
    this.paused = false;
    this.callbacks.onPausedChange?.(false);

    await this.syncMcuInstances();
    this.solveAndPublish(true);

    this.lastTickPerfMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scheduleNextTick();
  }

  async pause(): Promise<void> {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.cancelScheduledTick();
    await Promise.all(
      Array.from(this.mcus.values()).map((m) => m.client.pause())
    );
    this.callbacks.onPausedChange?.(true);
    this.publishTelemetry();
  }

  async resume(): Promise<void> {
    if (!this.running || !this.paused || this.disposed) return;
    this.paused = false;
    await Promise.all(
      Array.from(this.mcus.values()).map((m) => m.client.resume())
    );
    this.callbacks.onPausedChange?.(false);
    this.lastTickPerfMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scheduleNextTick();
  }

  async resetAll(): Promise<void> {
    for (const mcu of this.mcus.values()) {
      mcu.serialRxQueue.length = 0;
      mcu.runtimeError = undefined;
      await mcu.client.reset();
      const snap = await mcu.client.getDiagnostics();
      if (snap) {
        mcu.pinStates = snap.snapshot.pinStates;
        mcu.totalCycles = snap.snapshot.totalCycles;
        mcu.simTimeMs = snap.snapshot.simTimeMs;
        mcu.pc = snap.snapshot.pc;
      }
      mcu.visual = { txActive: false, rxActive: false, builtInLedDuty: 0 };
      if (this.paused) {
        await mcu.client.pause();
      }
    }
    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  async restart(): Promise<void> {
    await this.start();
  }

  async resetMcu(partId: string): Promise<void> {
    const mcu = this.mcus.get(partId);
    if (!mcu) return;
    mcu.serialRxQueue.length = 0;
    mcu.runtimeError = undefined;
    const snap = await mcu.client.reset();
    if (snap) {
      mcu.pinStates = snap.pinStates;
      mcu.totalCycles = snap.totalCycles;
      mcu.simTimeMs = snap.simTimeMs;
      mcu.pc = snap.pc;
    }
    mcu.visual = { txActive: false, rxActive: false, builtInLedDuty: 0 };
    if (this.paused) {
      await mcu.client.pause();
    }
    this.emitLog('info', 'avr', `MCU ${partId} reset.`, partId);
    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  async stepOnce(targetPartId?: string): Promise<void> {
    if (!this.running) {
      await this.start();
      await this.pause();
    } else if (!this.paused) {
      await this.pause();
    }

    const targets = targetPartId
      ? [this.mcus.get(targetPartId)].filter((m): m is ManagedMcu => Boolean(m))
      : Array.from(this.mcus.values());

    if (targets.length === 0) return;

    const currentResult =
      this.lastResult ?? this.solveAndPublish(true);

    for (const mcu of targets) {
      if (!mcu.firmwareLoaded) continue;
      const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, currentResult);
      const res = await mcu.client.stepInstruction({
        pinVoltages: inputs.pinVoltages,
        connectedPins: inputs.connectedPins,
        vcc: inputs.vcc,
        aref: inputs.aref,
      });
      this.applySliceResult(mcu, res);
    }

    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  /**
   * Executes an explicit number of CPU cycles deterministically (useful for tests
   * and headless stepping without animation frames).
   */
  async stepCyclesDeterministic(cycles: number): Promise<SimulationResult> {
    if (!this.running) {
      this.running = true;
      await this.syncMcuInstances();
      this.solveAndPublish(true);
    }

    const baseResult = this.lastResult ?? this.solveAndPublish(true);
    for (const mcu of this.mcus.values()) {
      const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, baseResult);
      if (inputs.resetLow && !mcu.lastResetLow) {
        await mcu.client.reset();
      }
      mcu.lastResetLow = inputs.resetLow;
      mcu.heldInReset = inputs.resetLow;

      if (!mcu.firmwareLoaded || mcu.heldInReset) continue;

      const rx = mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length);
      const res = await mcu.client.stepSlice({
        cycles,
        pinVoltages: inputs.pinVoltages,
        connectedPins: inputs.connectedPins,
        vcc: inputs.vcc,
        aref: inputs.aref,
        serialRxBytes: rx,
      });
      this.applySliceResult(mcu, res);
    }

    const solved = this.solveAndPublish(true);
    this.publishTelemetry();
    return solved;
  }

  enqueueSerialInput(partId: string, text: string): void {
    const mcu = this.mcus.get(partId);
    if (!mcu || text.length === 0) return;
    const bytes = Array.from(new TextEncoder().encode(text));
    mcu.serialRxQueue.push(...bytes);
    if (this.paused) {
      void mcu.client.sendSerialRx(mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length));
    }
  }

  async reloadFirmware(partId: string, hex: string, hash: string): Promise<void> {
    const mcu = this.mcus.get(partId);
    if (!mcu) return;
    await mcu.client.loadFirmware(hex);
    mcu.firmwareHash = hash;
    mcu.firmwareLoaded = true;
    mcu.runtimeError = undefined;
    if (this.paused) {
      await mcu.client.pause();
    }
    this.emitLog('info', 'avr', `Loaded compiled firmware (${hash})`, partId);
    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  notifyCircuitChanged(): void {
    if (!this.running) return;
    this.solveAndPublish(true);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.paused = false;
    this.cancelScheduledTick();
    this.stepInFlight = false;
    for (const mcu of this.mcus.values()) {
      mcu.client.dispose();
    }
    this.mcus.clear();
    this.lastSolveSignature = '';
    this.lastPartsRef = null;
    this.lastWiresRef = null;
    this.lastResult = null;
  }

  dispose(): void {
    this.disposed = true;
    void this.stop();
  }

  getLogs(): readonly RuntimeLogEntry[] {
    return this.logger.getEntries();
  }

  private async syncMcuInstances(): Promise<void> {
    const { parts } = this.callbacks.getScene();
    for (const part of parts) {
      const board = microcontrollerRegistry.getBoardByDeviceId(part.deviceId);
      if (!board) continue;

      const client = new McuWorkerClient(board.id);
      const snap = await client.init();

      const fw = this.callbacks.getFirmwareHex
        ? this.callbacks.getFirmwareHex(part)
        : {
            hex:
              typeof part.properties[COMPILED_HEX_PROP] === 'string'
                ? part.properties[COMPILED_HEX_PROP]
                : null,
            hash:
              typeof part.properties[COMPILED_HASH_PROP] === 'string'
                ? part.properties[COMPILED_HASH_PROP]
                : null,
          };

      let firmwareLoaded = false;
      let runtimeError: string | undefined;
      let loadedSnap = snap;

      if (fw.hex && fw.hex.trim().length > 0) {
        try {
          loadedSnap = await client.loadFirmware(fw.hex);
          firmwareLoaded = true;
        } catch (err) {
          runtimeError = err instanceof Error ? err.message : String(err);
          this.emitLog('error', 'avr', `Firmware load failed: ${runtimeError}`, part.id);
        }
      }

      this.mcus.set(part.id, {
        partId: part.id,
        board,
        client,
        firmwareHash: fw.hash,
        firmwareLoaded,
        pinStates: loadedSnap?.pinStates ?? {},
        visual: { txActive: false, rxActive: false, builtInLedDuty: 0 },
        heldInReset: false,
        lastResetLow: false,
        serialRxQueue: [],
        totalCycles: loadedSnap?.totalCycles ?? 0,
        simTimeMs: loadedSnap?.simTimeMs ?? 0,
        pc: loadedSnap?.pc ?? 0,
        baudRate: loadedSnap?.baudRate ?? 9600,
        runtimeError,
      });
    }
  }

  private scheduleNextTick(): void {
    if (!this.running || this.paused || this.disposed) return;
    if (typeof requestAnimationFrame !== 'undefined') {
      this.rafId = requestAnimationFrame(() => {
        void this.tickFrame();
      });
    }
  }

  private cancelScheduledTick(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private async tickFrame(): Promise<void> {
    this.rafId = null;
    if (!this.running || this.paused || this.disposed) return;
    if (this.stepInFlight) {
      this.scheduleNextTick();
      return;
    }

    this.stepInFlight = true;
    try {
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      const rawDt = Math.max(MIN_FRAME_DT_MS, now - this.lastTickPerfMs);
      const boundedDtMs = Math.min(MAX_FRAME_DT_MS, rawDt) * this.speedScale;
      this.lastTickPerfMs = now;

      const baseResult = this.lastResult ?? this.solveAndPublish(true);

      for (const mcu of this.mcus.values()) {
        const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, baseResult);
        if (inputs.resetLow && !mcu.lastResetLow) {
          await mcu.client.reset();
        }
        mcu.lastResetLow = inputs.resetLow;
        mcu.heldInReset = inputs.resetLow;

        if (!mcu.firmwareLoaded || mcu.heldInReset) continue;

        const cycles = Math.round((boundedDtMs / 1000) * mcu.board.clockHz);
        const rx = mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length);
        const res = await mcu.client.stepSlice({
          cycles,
          pinVoltages: inputs.pinVoltages,
          connectedPins: inputs.connectedPins,
          vcc: inputs.vcc,
          aref: inputs.aref,
          serialRxBytes: rx,
        });
        this.applySliceResult(mcu, res);
      }

      this.solveAndPublish(false);
      this.publishTelemetry();
    } finally {
      this.stepInFlight = false;
      this.scheduleNextTick();
    }
  }

  private applySliceResult(
    mcu: ManagedMcu,
    res: {
      totalCycles: number;
      simTimeMs: number;
      pc: number;
      baudRate: number;
      pinStates: Record<string, McuPinElectricalState>;
      serialTxBytes: number[];
      txActive: boolean;
      rxActive: boolean;
      builtInLedDuty: number;
      runtimeError?: string;
    }
  ): void {
    mcu.pinStates = res.pinStates;
    mcu.totalCycles = res.totalCycles;
    mcu.simTimeMs = res.simTimeMs;
    mcu.pc = res.pc;
    mcu.baudRate = res.baudRate;
    mcu.visual = {
      txActive: res.txActive,
      rxActive: res.rxActive,
      builtInLedDuty: res.builtInLedDuty,
    };
    if (res.runtimeError && res.runtimeError !== mcu.runtimeError) {
      mcu.runtimeError = res.runtimeError;
      this.emitLog('error', 'avr', res.runtimeError, mcu.partId);
    }
    if (res.serialTxBytes.length > 0) {
      const text = decodeSerialBytes(res.serialTxBytes);
      if (text) {
        this.callbacks.onSerialOutput?.(mcu.partId, text);
      }
    }
  }

  private buildMcuContext(): McuSolveContext {
    const pinStatesByPart: Record<string, Record<string, McuPinElectricalState>> = {};
    const visualByPart: Record<string, McuVisualIndicators> = {};
    const heldInResetByPart: Record<string, boolean> = {};

    for (const mcu of this.mcus.values()) {
      pinStatesByPart[mcu.partId] = mcu.pinStates;
      visualByPart[mcu.partId] = mcu.visual;
      heldInResetByPart[mcu.partId] = mcu.heldInReset;
    }

    return { pinStatesByPart, visualByPart, heldInResetByPart };
  }

  private solveAndPublish(force: boolean): SimulationResult {
    const { projectName, parts, wires, deviceMap } = this.callbacks.getScene();
    const mcuCtx = this.buildMcuContext();
    const sig = pinStateSignature(
      mcuCtx.pinStatesByPart,
      mcuCtx.visualByPart ?? {},
      mcuCtx.heldInResetByPart ?? {}
    );

    if (
      !force &&
      this.lastResult &&
      sig === this.lastSolveSignature &&
      parts === this.lastPartsRef &&
      wires === this.lastWiresRef
    ) {
      return this.lastResult;
    }

    const result = solveCircuitWithMcu(
      projectName,
      parts,
      wires,
      deviceMap,
      mcuCtx
    );
    this.lastSolveSignature = sig;
    this.lastPartsRef = parts;
    this.lastWiresRef = wires;
    this.lastResult = result;
    this.callbacks.onSimulationResult(result);
    return result;
  }

  private publishTelemetry(): void {
    if (!this.callbacks.onMcuTelemetry || this.mcus.size === 0) return;
    const updates: McuTelemetryUpdate[] = [];
    for (const mcu of this.mcus.values()) {
      updates.push({
        partId: mcu.partId,
        boardId: mcu.board.id,
        totalCycles: mcu.totalCycles,
        simTimeMs: mcu.simTimeMs,
        pc: mcu.pc,
        baudRate: mcu.baudRate,
        paused: this.paused,
        firmwareLoaded: mcu.firmwareLoaded,
        runtimeError: mcu.runtimeError,
      });
    }
    this.callbacks.onMcuTelemetry(updates);
  }

  private emitLog(
    level: RuntimeLogEntry['level'],
    source: RuntimeLogEntry['source'],
    message: string,
    partId?: string
  ): void {
    const entry = this.logger.log(level, source, message, partId);
    this.callbacks.onLog?.(entry);
  }
}
