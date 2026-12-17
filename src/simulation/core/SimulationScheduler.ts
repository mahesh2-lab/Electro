import { sameComponentOutput } from "./sameComponentOutput";
import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from '../../types/circuit';
import '../microcontrollers/boards';
import {
  COMPILED_HASH_PROP,
  COMPILED_HEX_PROP,
  parseCompiledArtifactFromPart,
} from '../microcontrollers/arduino/sketch';
import {
  extractMcuInputVoltages,
  solveCircuitWithMcu,
  type McuSolveContext,
  type McuVisualIndicators,
} from '../microcontrollers/core/McuHardwareBridge';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type {
  BoardDefinition,
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuPinElectricalState,
  McuRuntimeDiagnostics,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';
import type { McuExecutionSession } from '../workers/McuExecutionSession';
import { createMcuExecutionSession } from '../workers/McuWorkerClient';
import { pinKey } from '../netlist';
import { hasEsp32SpiLoopback } from '../microcontrollers/esp32/esp32Wiring';
import { I2cLcdDecoder, type I2cLcdState } from '../microcontrollers/arduino/avr/I2cLcdDecoder';
import {
  RuntimeLogger,
  type RuntimeLogEntry,
} from '../diagnostics/SimulationDiagnostics';

export interface McuTelemetryUpdate {
  partId: string;
  boardId: string;
  backendId: string;
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  baudRate: number;
  paused: boolean;
  firmwareLoaded: boolean;
  capabilities?: RuntimeCapabilities;
  serialTxText?: string;
  diagnostics?: McuRuntimeDiagnostics;
  runtimeError?: string;
  wifiRelay?: McuExecutionSliceResult['wifiRelay'];
}

export interface SimulationSchedulerCallbacks {
  getScene: () => {
    projectName: string;
    parts: PlacedPart[];
    wires: Wire[];
    deviceMap: Record<string, DeviceDefinition>;
  };
  getFirmwareArtifact?: (part: PlacedPart) => {
    artifact: FirmwareArtifact | null;
    hash: string | null;
  };
  getFirmwareHex?: (part: PlacedPart) => {
    hex: string | null;
    hash: string | null;
  };
  onSimulationResult: (result: SimulationResult) => void;
  onMcuTelemetry?: (updates: McuTelemetryUpdate[]) => void;
  onSerialOutput?: (partId: string, chunk: string) => void;
  onLog?: (entry: RuntimeLogEntry) => void;
  onPausedChange?: (paused: boolean) => void;
}

interface ManagedMcu {
  partId: string;
  board: BoardDefinition;
  backendId: string;
  capabilities?: RuntimeCapabilities;
  client: McuExecutionSession;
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
  wifiRelay?: McuExecutionSliceResult['wifiRelay'];
  cycleRemainder: number;
}

const MAX_FRAME_DT_MS = 25;
const MIN_FRAME_DT_MS = 4;
const TELEMETRY_INTERVAL_MS = 100;
const MAX_SCHEDULER_SLICE_CYCLES = 250_000;
const MAX_PARTIAL_SLICE_RETRIES = 32;

const sharedUtf8Decoder =
  typeof TextDecoder !== 'undefined'
    ? new TextDecoder('utf-8', { fatal: false })
    : null;

export function cyclesForDuration(
  durationSeconds: number,
  clockHz: number,
  previousRemainder: number
): { cycles: number; remainder: number } {
  const exactCycles = durationSeconds * clockHz + previousRemainder;
  const cycles = Math.floor(exactCycles);
  return { cycles, remainder: exactCycles - cycles };
}

export async function executeCycleBudget(
  requestedCycles: number,
  executeSlice: (cycles: number) => Promise<McuExecutionSliceResult>,
  onSlice: (result: McuExecutionSliceResult) => void
): Promise<void> {
  let remainingCycles = requestedCycles;
  let retries = 0;
  while (remainingCycles > 0 && retries < MAX_PARTIAL_SLICE_RETRIES) {
    const result = await executeSlice(
      Math.min(remainingCycles, MAX_SCHEDULER_SLICE_CYCLES)
    );
    onSlice(result);
    if (result.cyclesExecuted <= 0) {
      throw new Error(`Runtime made no progress while ${remainingCycles} cycles remained.`);
    }
    remainingCycles -= Math.min(remainingCycles, result.cyclesExecuted);
    retries += 1;
  }
  if (remainingCycles > 0) {
    throw new Error(`Runtime did not complete requested slice (${remainingCycles} cycles remain).`);
  }
}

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
  if (sharedUtf8Decoder) {
    return sharedUtf8Decoder.decode(new Uint8Array(bytes));
  }
  return String.fromCharCode(...bytes);
}

function parseI2cAddress(value: unknown): number | null {
  const address = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 0);
  return Number.isInteger(address) && address >= 0 && address <= 0x7f
    ? address
    : null;
}

/**
 * Architecture-neutral simulation coordinator coupling Cirkit's MNA solver
 * with Web Worker-isolated (or backend-isolated) microcontroller execution
 * across multiple clock domains and MCU families.
 */
export class SimulationScheduler {
  private readonly mcus = new Map<string, ManagedMcu>();
  private readonly logger = new RuntimeLogger();
  private running = false;
  private paused = false;
  private disposed = false;
  private generation = 0;
  private initializing?: McuExecutionSession;
  private rafId: number | null = null;
  private stepInFlight = false;
  private lastTickPerfMs = 0;
  private lastTelemetryPerfMs = 0;
  private lastSolveSignature = '';
  private lastPartsRef: PlacedPart[] | null = null;
  private lastWiresRef: Wire[] | null = null;
  private lastResult: SimulationResult | null = null;
  private speedScale = 1.0;
  private readonly lcdDecoders = new Map<string, I2cLcdDecoder>();
  private readonly lcdStates = new Map<string, I2cLcdState>();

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
    this.clearRun();
    const generation = this.generation;
    this.running = true;
    this.paused = false;
    try {
      this.callbacks.onPausedChange?.(false);
      await this.syncMcuInstances(generation);
      if (generation !== this.generation) return;
      this.solveAndPublish(true);
      if (generation !== this.generation) return;
      this.publishTelemetry();

      this.lastTickPerfMs =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.scheduleNextTick();
    } catch (error) {
      if (generation !== this.generation) return;
      this.clearRun();
      throw error;
    }
  }

  async pause(): Promise<void> {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.cancelScheduledTick();
    await Promise.all(
      Array.from(this.mcus.values()).map((m) =>
        m.capabilities?.canPauseResume !== false
          ? m.client.pause().catch(() => undefined)
          : Promise.resolve()
      )
    );
    this.callbacks.onPausedChange?.(true);
    this.publishTelemetry();
  }

  async resume(): Promise<void> {
    if (!this.running || !this.paused || this.disposed) return;
    this.paused = false;
    await Promise.all(
      Array.from(this.mcus.values()).map((m) =>
        m.capabilities?.canPauseResume !== false
          ? m.client.resume().catch(() => undefined)
          : Promise.resolve()
      )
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
      mcu.cycleRemainder = 0;
      await mcu.client.reset().catch((err) => {
        mcu.runtimeError = err instanceof Error ? err.message : String(err);
      });
      const snap = await mcu.client.getDiagnostics().catch(() => null);
      if (snap) {
        mcu.pinStates = snap.snapshot.pinStates;
        mcu.totalCycles = snap.snapshot.totalCycles;
        mcu.simTimeMs = snap.snapshot.simTimeMs;
        mcu.pc = snap.snapshot.pc;
      }
      mcu.visual = { txActive: false, rxActive: false, builtInLedDuty: 0 };
      if (this.paused) {
        await mcu.client.pause().catch(() => undefined);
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
    mcu.cycleRemainder = 0;
    const snap = await mcu.client.reset().catch((err) => {
      mcu.runtimeError = err instanceof Error ? err.message : String(err);
      return undefined;
    });
    if (snap) {
      mcu.pinStates = snap.pinStates;
      mcu.totalCycles = snap.totalCycles;
      mcu.simTimeMs = snap.simTimeMs;
      mcu.pc = snap.pc;
    }
    mcu.visual = { txActive: false, rxActive: false, builtInLedDuty: 0 };
    if (this.paused) {
      await mcu.client.pause().catch(() => undefined);
    }
    this.emitLog('info', 'mcu', `MCU ${partId} (${mcu.board.name}) reset.`, partId);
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

    const currentResult = this.lastResult ?? this.solveAndPublish(true);

    for (const mcu of targets) {
      if (!mcu.firmwareLoaded) continue;
      if (mcu.capabilities && !mcu.capabilities.canStepInstruction) {
        this.emitLog(
          'warn',
          'mcu',
          `${mcu.board.name} backend (${mcu.backendId}) does not support single-instruction stepping.`,
          mcu.partId
        );
        continue;
      }
      const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, currentResult);
      const res = await mcu.client.stepInstruction({
        pinVoltages: inputs.pinVoltages,
        connectedPins: inputs.connectedPins,
        vcc: inputs.vcc,
        aref: inputs.aref,
        i2cSlaveAddresses: this.getConnectedI2cLcds(mcu, currentResult).map((lcd) => lcd.address),
      });
      this.applySliceResult(mcu, res);
    }

    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  /**
   * Executes an explicit duration of CPU cycles deterministically (scales proportionally
   * when circuits contain multiple MCUs with different clock frequencies, referencing
   * the primary MCU or `referenceClockHz`).
   */
  async stepCyclesDeterministic(
    cycles: number,
    referenceClockHz?: number
  ): Promise<SimulationResult> {
    if (this.disposed) throw new Error('Simulation disposed.');
    if (!this.running) {
      this.running = true;
      const generation = this.generation;
      await this.syncMcuInstances(generation);
      if (generation !== this.generation) throw new Error('Simulation stopped.');
      this.solveAndPublish(true);
    }

    if (!Number.isSafeInteger(cycles) || cycles < 0) {
      throw new Error('Deterministic step cycles must be a non-negative safe integer.');
    }

    const mcuList = Array.from(this.mcus.values());
    const refHz = referenceClockHz ?? mcuList[0]?.board.clockHz ?? 16_000_000;
    if (!Number.isFinite(refHz) || refHz <= 0) {
      throw new Error('Reference clock must be a finite positive number.');
    }

    // Advance every runtime in short, common-time windows. Re-solving between
    // windows propagates GPIO changes to other MCUs during deterministic runs.
    let remainingSeconds = cycles / refHz;
    while (remainingSeconds > 0) {
      const windowSeconds = Math.min(
        remainingSeconds,
        MAX_SCHEDULER_SLICE_CYCLES / refHz
      );
      for (const mcu of mcuList) {
        const currentResult = this.lastResult ?? this.solveAndPublish(true);
        const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, currentResult);
        if (inputs.resetLow && !mcu.lastResetLow) {
          await mcu.client.reset().catch(() => undefined);
          mcu.cycleRemainder = 0;
        }
        mcu.lastResetLow = inputs.resetLow;
        mcu.heldInReset = inputs.resetLow;
        if (!mcu.firmwareLoaded || mcu.heldInReset || mcu.runtimeError || !mcu.client.isHealthy()) continue;

        const budget = cyclesForDuration(
          windowSeconds,
          mcu.board.clockHz,
          mcu.cycleRemainder
        );
        mcu.cycleRemainder = budget.remainder;
        try {
          await executeCycleBudget(
            budget.cycles,
            (sliceCycles) =>
              mcu.client.stepSlice({
                cycles: sliceCycles,
                pinVoltages: inputs.pinVoltages,
                connectedPins: inputs.connectedPins,
                vcc: inputs.vcc,
                aref: inputs.aref,
                i2cSlaveAddresses: this.getConnectedI2cLcds(mcu, currentResult).map((lcd) => lcd.address),
                spiLoopback: hasEsp32SpiLoopback(mcu.board, mcu.partId, currentResult.pinNetMap),
                serialRxBytes: mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length),
              }),
            (res) => this.applySliceResult(mcu, res)
          );
        } catch (err) {
          mcu.runtimeError = err instanceof Error ? err.message : String(err);
          this.emitLog('error', 'mcu', mcu.runtimeError, mcu.partId);
        }
      }
      remainingSeconds -= windowSeconds;
      this.solveAndPublish(true);
    }

    const solved = this.solveAndPublish(true);
    this.publishTelemetry();
    return solved;
  }

  enqueueSerialInput(partId: string, text: string): void {
    const mcu = this.mcus.get(partId);
    if (!mcu || text.length === 0) return;
    if (mcu.capabilities && !mcu.capabilities.hasSerialMonitor) {
      this.emitLog(
        'warn',
        'mcu',
        `${mcu.board.name} backend does not support Serial input.`,
        partId
      );
      return;
    }
    const bytes = Array.from(new TextEncoder().encode(text));
    mcu.serialRxQueue.push(...bytes);
    if (this.paused) {
      void mcu.client
        .sendSerialRx(mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length))
        .catch(() => undefined);
    }
  }

  async reloadFirmware(
    partId: string,
    firmware: FirmwareArtifact | string,
    hash: string
  ): Promise<void> {
    const mcu = this.mcus.get(partId);
    if (!mcu) return;
    await mcu.client.loadFirmware(firmware);
    mcu.firmwareHash = hash;
    mcu.firmwareLoaded = true;
    mcu.runtimeError = undefined;
    if (this.paused) {
      await mcu.client.pause().catch(() => undefined);
    }
    const fmt = typeof firmware === 'string' ? 'intel-hex' : firmware.format;
    this.emitLog(
      'info',
      'mcu',
      `Loaded compiled ${fmt} firmware (${hash}) for ${mcu.board.name}`,
      partId
    );
    this.solveAndPublish(true);
    this.publishTelemetry();
  }

  notifyCircuitChanged(): void {
    if (!this.running) return;
    this.solveAndPublish(true);
  }

  async stop(): Promise<void> {
    this.clearRun();
  }

  private clearRun(): void {
    this.generation++;
    this.initializing?.dispose();
    this.initializing = undefined;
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
    this.lastTelemetryPerfMs = 0;
  }

  dispose(): void {
    this.disposed = true;
    this.clearRun();
  }

  getLogs(): readonly RuntimeLogEntry[] {
    return this.logger.getEntries();
  }

  private resolveFirmwareForPart(
    part: PlacedPart,
    board: BoardDefinition
  ): { artifact: FirmwareArtifact | string | null; hash: string | null } {
    if (this.callbacks.getFirmwareArtifact) {
      const res = this.callbacks.getFirmwareArtifact(part);
      if (res.artifact) return res;
    }
    if (this.callbacks.getFirmwareHex) {
      const legacy = this.callbacks.getFirmwareHex(part);
      if (legacy.hex) return { artifact: legacy.hex, hash: legacy.hash };
    }
    const propArtifact = parseCompiledArtifactFromPart(part, board);
    if (propArtifact) {
      return {
        artifact: propArtifact,
        hash:
          propArtifact.metadata?.hash ??
          (typeof part.properties[COMPILED_HASH_PROP] === 'string'
            ? part.properties[COMPILED_HASH_PROP]
            : null),
      };
    }
    const hex =
      typeof part.properties[COMPILED_HEX_PROP] === 'string'
        ? part.properties[COMPILED_HEX_PROP]
        : null;
    const hash =
      typeof part.properties[COMPILED_HASH_PROP] === 'string'
        ? part.properties[COMPILED_HASH_PROP]
        : null;
    return { artifact: hex, hash };
  }

  private async syncMcuInstances(generation: number): Promise<void> {
    const { parts } = this.callbacks.getScene();
    for (const part of parts) {
      const board = microcontrollerRegistry.getBoardByDeviceId(part.deviceId);
      if (!board) continue;

      const wifiSimulation = board.wifiSimulation
        ? {
            ssid: typeof part.properties.wifiSsid === 'string'
              ? part.properties.wifiSsid
              : board.wifiSimulation.ssid,
            password: typeof part.properties.wifiPassword === 'string'
              ? part.properties.wifiPassword
              : board.wifiSimulation.password,
            internetAccess: typeof part.properties.wifiInternetAccess === 'boolean'
              ? part.properties.wifiInternetAccess
              : board.wifiSimulation.internetAccess,
            relayUrl: typeof part.properties.wifiRelayUrl === 'string'
              ? part.properties.wifiRelayUrl
              : board.wifiSimulation.relayUrl,
          }
        : undefined;
      const client = createMcuExecutionSession(board, wifiSimulation);
      this.initializing = client;
      let initSnap = undefined;
      let runtimeError: string | undefined;

      try {
        initSnap = await client.init();
        if (generation !== this.generation) return;
      } catch (err) {
        if (generation !== this.generation) return;
        runtimeError = err instanceof Error ? err.message : String(err);
        this.emitLog(
          'error',
          'mcu',
          `Runtime init failed for ${board.name}: ${runtimeError}`,
          part.id
        );
      }

      const capabilities =
        client.getCapabilities() ?? initSnap?.capabilities;

      const fw = this.resolveFirmwareForPart(part, board);
      let firmwareLoaded = false;
      let loadedSnap = initSnap;

      if (!runtimeError && fw.artifact) {
        try {
          loadedSnap = await client.loadFirmware(fw.artifact);
          if (generation !== this.generation) return;
          firmwareLoaded = true;
        } catch (err) {
          if (generation !== this.generation) return;
          runtimeError = err instanceof Error ? err.message : String(err);
          this.emitLog(
            'error',
            'mcu',
            `Firmware load failed for ${board.name}: ${runtimeError}`,
            part.id
          );
        }
      }

      if (generation !== this.generation) return;
      this.initializing = undefined;
      this.mcus.set(part.id, {
        partId: part.id,
        board,
        backendId: board.runtimeBackendId,
        capabilities,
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
        cycleRemainder: 0,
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

    const generation = this.generation;
    this.stepInFlight = true;
    try {
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      const rawDt = Math.max(MIN_FRAME_DT_MS, now - this.lastTickPerfMs);
      const boundedDtMs = Math.min(MAX_FRAME_DT_MS, rawDt) * this.speedScale;
      this.lastTickPerfMs = now;

      const baseResult = this.lastResult ?? this.solveAndPublish(true);
      let forceTelemetry = false;

      for (const mcu of this.mcus.values()) {
        const inputs = extractMcuInputVoltages(mcu.partId, mcu.board, baseResult);
        if (inputs.resetLow && !mcu.lastResetLow) {
          await mcu.client.reset().catch(() => undefined);
          if (generation !== this.generation) return;
          mcu.cycleRemainder = 0;
          forceTelemetry = true;
        }
        mcu.lastResetLow = inputs.resetLow;
        mcu.heldInReset = inputs.resetLow;

        if (!mcu.firmwareLoaded || mcu.heldInReset || mcu.runtimeError || !mcu.client.isHealthy()) continue;

        const budget = cyclesForDuration(
          boundedDtMs / 1000,
          mcu.board.clockHz,
          mcu.cycleRemainder
        );
        const cycles = budget.cycles;
        mcu.cycleRemainder = budget.remainder;
        if (cycles <= 0) continue;
        try {
          const prevError = mcu.runtimeError;
          const connectedLcds = this.getConnectedI2cLcds(mcu, baseResult);
          const i2cSlaveAddresses = connectedLcds.map((lcd) => lcd.address);
          const spiLoopback = hasEsp32SpiLoopback(
            mcu.board,
            mcu.partId,
            baseResult.pinNetMap
          );
          let rx = mcu.serialRxQueue.splice(0, mcu.serialRxQueue.length);
          await executeCycleBudget(
            cycles,
            (sliceCycles) => {
              const serialRxBytes = rx;
              rx = [];
              return mcu.client.stepSlice({
                cycles: sliceCycles,
                pinVoltages: inputs.pinVoltages,
                connectedPins: inputs.connectedPins,
                vcc: inputs.vcc,
                aref: inputs.aref,
                i2cSlaveAddresses,
                spiLoopback,
                serialRxBytes,
              });
            },
            (res) => {
              if (generation === this.generation) {
                this.applySliceResult(mcu, res, connectedLcds);
              }
            }
          );
          if (mcu.runtimeError !== prevError) forceTelemetry = true;
        } catch (err) {
          if (generation !== this.generation) return;
          mcu.runtimeError = err instanceof Error ? err.message : String(err);
          forceTelemetry = true;
          this.emitLog('error', 'mcu', mcu.runtimeError, mcu.partId);
        }
      }

      if (generation !== this.generation) return;
      this.solveAndPublish(false);
      this.publishTelemetry(forceTelemetry);
    } finally {
      if (generation === this.generation) {
        this.stepInFlight = false;
        this.scheduleNextTick();
      }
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
      i2cWriteEvents?: Array<{ address: number; bytes: number[] }>;
      spiTransferEvents?: Array<{ bus: number; chipSelectSlot: number; write: number[]; readLength: number }>;
      txActive: boolean;
      rxActive: boolean;
      builtInLedDuty: number;
      runtimeError?: string;
      wifiRelay?: McuExecutionSliceResult['wifiRelay'];
    },
    cachedConnectedLcds?: Array<{ part: PlacedPart; address: number }>
  ): void {
    if (res.i2cWriteEvents?.length) {
      const connectedLcds =
        cachedConnectedLcds ?? this.getConnectedI2cLcds(mcu, this.lastResult);
      for (const event of res.i2cWriteEvents) {
        for (const lcd of connectedLcds) {
          if (lcd.address !== event.address) continue;
          let decoder = this.lcdDecoders.get(lcd.part.id);
          if (!decoder) {
            decoder = new I2cLcdDecoder();
            this.lcdDecoders.set(lcd.part.id, decoder);
          }
          this.lcdStates.set(lcd.part.id, decoder.consume(event));
          this.lastSolveSignature = '';
        }
      }
    }
    mcu.pinStates = res.pinStates;
    mcu.totalCycles = res.totalCycles;
    mcu.simTimeMs = res.simTimeMs;
    mcu.pc = res.pc;
    mcu.baudRate = res.baudRate;
    mcu.wifiRelay = res.wifiRelay;
    mcu.visual = {
      txActive: res.txActive,
      rxActive: res.rxActive,
      builtInLedDuty: res.builtInLedDuty,
    };
    if (res.runtimeError && res.runtimeError !== mcu.runtimeError) {
      mcu.runtimeError = res.runtimeError;
      this.emitLog('error', 'mcu', res.runtimeError, mcu.partId);
    }
    if (res.serialTxBytes.length > 0) {
      const text = decodeSerialBytes(res.serialTxBytes);
      if (text) {
        this.callbacks.onSerialOutput?.(mcu.partId, text);
      }
    }
  }

  private buildMcuContext(): McuSolveContext {
    const pinStatesByPart: Record<
      string,
      Record<string, McuPinElectricalState>
    > = {};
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

    const solved = solveCircuitWithMcu(
      projectName,
      parts,
      wires,
      deviceMap,
      mcuCtx
    );
    const componentOutputs = { ...solved.componentOutputs };
    for (const [partId, state] of this.lcdStates) {
      const output = componentOutputs[partId];
      if (output) {
        componentOutputs[partId] = {
          ...output,
          lcdLines: state.lines,
          lcdBacklight: state.backlight,
        };
      }
    }
    // Canvas parts subscribe to individual outputs. Preserve unchanged references
    // only after all peripheral overlays have been applied.
    const previous = this.lastResult?.componentOutputs;
    if (previous) {
      for (const id of Object.keys(componentOutputs)) {
        const prior = previous[id];
        if (prior && sameComponentOutput(prior, componentOutputs[id])) componentOutputs[id] = prior;
      }
    }
    const result: SimulationResult = { ...solved, componentOutputs };
    this.lastSolveSignature = sig;
    this.lastPartsRef = parts;
    this.lastWiresRef = wires;
    this.lastResult = result;
    this.callbacks.onSimulationResult(result);
    return result;
  }

  private getConnectedI2cLcds(
    mcu: ManagedMcu,
    result: SimulationResult | null
  ): Array<{ part: PlacedPart; address: number }> {
    if (!result) return [];
    const sdaPin = mcu.board.pins.find((pin) =>
      pin.capabilities.includes('i2c') && (
        pin.label.toLowerCase().includes('sda') ||
        (mcu.board.architecture === 'xtensa-lx6' && pin.gpioNumber === 21)
      )
    );
    const sclPin = mcu.board.pins.find((pin) =>
      pin.capabilities.includes('i2c') && (
        pin.label.toLowerCase().includes('scl') ||
        (mcu.board.architecture === 'xtensa-lx6' && pin.gpioNumber === 22)
      )
    );
    if (!sdaPin || !sclPin) return [];
    const sdaNet = result.pinNetMap[pinKey(mcu.partId, sdaPin.pinId)];
    const sclNet = result.pinNetMap[pinKey(mcu.partId, sclPin.pinId)];
    if (!sdaNet || !sclNet) return [];

    const { parts, deviceMap } = this.callbacks.getScene();
    return parts.flatMap((part) => {
      const device = deviceMap[part.deviceId];
      if (device?.model !== 'i2cLcd16x2') return [];
      const lcdSda = device.pins.find((pin) => pin.name.toLowerCase().includes('sda'));
      const lcdScl = device.pins.find((pin) => pin.name.toLowerCase().includes('scl'));
      const address = parseI2cAddress(part.properties.address);
      if (
        !lcdSda || !lcdScl || address === null ||
        result.pinNetMap[pinKey(part.id, lcdSda.id)] !== sdaNet ||
        result.pinNetMap[pinKey(part.id, lcdScl.id)] !== sclNet
      ) return [];
      return [{ part, address }];
    });
  }

  private publishTelemetry(force = true): void {
    if (!this.callbacks.onMcuTelemetry || this.mcus.size === 0) return;
    const now =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      !force &&
      this.lastTelemetryPerfMs > 0 &&
      now - this.lastTelemetryPerfMs < TELEMETRY_INTERVAL_MS
    ) {
      return;
    }
    this.lastTelemetryPerfMs = now;
    const updates: McuTelemetryUpdate[] = [];
    for (const mcu of this.mcus.values()) {
      updates.push({
        partId: mcu.partId,
        boardId: mcu.board.id,
        backendId: mcu.backendId,
        totalCycles: mcu.totalCycles,
        simTimeMs: mcu.simTimeMs,
        pc: mcu.pc,
        baudRate: mcu.baudRate,
        paused: this.paused,
        firmwareLoaded: mcu.firmwareLoaded,
        capabilities: mcu.capabilities,
        runtimeError: mcu.runtimeError,
        wifiRelay: mcu.wifiRelay,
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
