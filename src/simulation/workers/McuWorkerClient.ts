import '../microcontrollers/boards';
import { captureSentryException } from '../../lib/sentry';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import { runtimeBackendRegistry } from '../microcontrollers/core/RuntimeBackendRegistry';
import type {
  BoardDefinition,
  ExecutionMode,
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  MicrocontrollerRuntime,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';
import type {
  McuExecutionSession,
  McuInstructionStepParams,
  McuSliceStepParams,
  McuWifiSimulationConfig,
} from './McuExecutionSession';
import { RemoteSandboxSession } from './RemoteSandboxSession';
import type {
  McuWorkerRequest,
  McuWorkerResponse,
} from './SimulationWorkerProtocol';
import { workerBackendRegistry } from './WorkerBackendRegistry';

interface PendingCall {
  resolve: (res: McuWorkerResponse) => void;
  reject: (err: Error) => void;
}

const WORKER_INIT_TIMEOUT_MS = 8_000;

/**
 * Execution session controller supporting both:
 * - Dedicated browser Web Workers (plus lazy headless Node/Vitest fallback)
 * - Isolated remote server-sandbox sessions (via RemoteSandboxSession -> /api/mcu/session)
 */
export class McuWorkerClient implements McuExecutionSession {
  readonly backendId: string;
  readonly executionMode: ExecutionMode;

  private worker: Worker | null = null;
  private fallbackRuntime: MicrocontrollerRuntime | null = null;
  private remoteSession: RemoteSandboxSession | null = null;
  private capabilities: RuntimeCapabilities | undefined;
  private nextRequestId = 1;
  private pending = new Map<number, PendingCall>();
  private healthy = true;
  private disposed = false;

  constructor(
    readonly boardId: string,
    explicitBackendId?: string,
    private readonly wifiSimulation?: McuWifiSimulationConfig,
  ) {
    const board = microcontrollerRegistry.getBoard(boardId);
    const resolvedBackend = explicitBackendId ?? board?.runtimeBackendId ?? 'unknown';
    this.backendId = resolvedBackend;
    const registeredBackend = runtimeBackendRegistry.getBackend(resolvedBackend);
    this.executionMode =
      registeredBackend?.executionMode ??
      workerBackendRegistry.getExecutionMode(resolvedBackend);
  }

  getCapabilities(): RuntimeCapabilities | undefined {
    return this.remoteSession?.getCapabilities() ?? this.capabilities;
  }

  isHealthy(): boolean {
    if (this.disposed) return false;
    if (this.remoteSession) return this.remoteSession.isHealthy();
    return this.healthy;
  }

  async init(): Promise<McuRuntimeSnapshot | undefined> {
    if (this.disposed) {
      throw new Error('McuWorkerClient has been disposed.');
    }

    const board = microcontrollerRegistry.getBoard(this.boardId);
    if (!board) {
      this.healthy = false;
      throw new Error(`Unknown microcontroller board "${this.boardId}".`);
    }

    if (this.executionMode === 'server-sandbox') {
      this.remoteSession = new RemoteSandboxSession(board.id, this.backendId);
      try {
        const snap = await this.remoteSession.init();
        this.capabilities = this.remoteSession.getCapabilities();
        this.healthy = this.remoteSession.isHealthy();
        return snap;
      } catch (err) {
        this.healthy = false;
        throw err;
      }
    }

    if (typeof Worker !== 'undefined') {
      const launcher = workerBackendRegistry.getWorkerLauncher(this.backendId);
      if (launcher) {
        try {
          this.worker = launcher();
          this.worker.onmessage = (event: MessageEvent<McuWorkerResponse>) => {
            const msg = event.data;
            const call = this.pending.get(msg.requestId);
            if (!call) return;
            this.pending.delete(msg.requestId);
            if (msg.type === 'error') {
              call.reject(new Error(msg.message));
            } else {
              call.resolve(msg);
            }
          };
          this.worker.onerror = (ev) => {
            this.healthy = false;
            const err = new Error(
              ev.message || `MCU worker crashed (${this.backendId}).`
            );
            captureSentryException(err, {
              area: 'mcu-worker',
              extra: { boardId: this.boardId, backendId: this.backendId },
            });
            this.rejectAllPending(err);
          };
          this.worker.onmessageerror = () => {
            this.healthy = false;
            const err = new Error(
              `MCU worker message deserialization error (${this.backendId}).`
            );
            captureSentryException(err, {
              area: 'mcu-worker',
              extra: { boardId: this.boardId, backendId: this.backendId },
            });
            this.rejectAllPending(err);
          };

          const res = await new Promise<McuWorkerResponse>((resolve, reject) => {
            const timeout = setTimeout(() => {
              reject(
                new Error(
                  `MCU worker (${this.backendId}) did not initialize within ${WORKER_INIT_TIMEOUT_MS} ms.`
                )
              );
            }, WORKER_INIT_TIMEOUT_MS);

            void this.sendWorkerRequest({
              type: 'init',
              requestId: 0,
              boardId: this.boardId,
              wifiSimulation: this.wifiSimulation,
            }).then(
              (response) => {
                clearTimeout(timeout);
                resolve(response);
              },
              (error: unknown) => {
                clearTimeout(timeout);
                reject(error);
              }
            );
          });
          if (res.type === 'ack') {
            this.capabilities = res.capabilities ?? res.snapshot?.capabilities;
            return res.snapshot;
          }
          return undefined;
        } catch {
          this.worker?.terminate();
          this.worker = null;
          this.rejectAllPending(
            new Error(`MCU worker (${this.backendId}) failed to initialize.`)
          );
        }
      }
    }

    if (!runtimeBackendRegistry.hasBackendForBoard(board)) {
      const loadedBackend =
        await workerBackendRegistry.loadFallbackBackend(this.backendId);
      if (loadedBackend) {
        runtimeBackendRegistry.registerBackend(loadedBackend);
      }
    }

    this.fallbackRuntime = microcontrollerRegistry.createRuntime(this.boardId);
    if (this.wifiSimulation) {
      this.fallbackRuntime.configureWifiSimulation?.(this.wifiSimulation);
    }
    this.fallbackRuntime.initialize();
    this.capabilities = this.fallbackRuntime.capabilities;
    this.healthy = true;
    return this.fallbackRuntime.getState();
  }

  async loadFirmware(
    firmware: FirmwareArtifact | string
  ): Promise<McuRuntimeSnapshot | undefined> {
    if (this.remoteSession) {
      return this.remoteSession.loadFirmware(firmware);
    }
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'loadFirmware',
        requestId: 0,
        firmware,
      });
      return res.type === 'ack' ? res.snapshot : undefined;
    }
    const rt = this.requireFallback();
    rt.loadFirmware(firmware);
    return rt.getState();
  }

  async stepSlice(params: McuSliceStepParams): Promise<McuExecutionSliceResult> {
    if (this.remoteSession) {
      return this.remoteSession.stepSlice(params);
    }
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'stepSlice',
        requestId: 0,
        ...params,
      });
      if (res.type !== 'sliceResult') {
        throw new Error(`Unexpected worker response "${res.type}" for stepSlice.`);
      }
      return res.result;
    }

    const rt = this.requireFallback();
    if (params.serialRxBytes && params.serialRxBytes.length > 0) {
      if (!rt.capabilities.hasSerialMonitor) {
        throw new Error(
          `Backend "${rt.backendId}" does not expose Serial input.`
        );
      }
      rt.sendSerialBytes(params.serialRxBytes);
    }
    rt.setPinInputVoltages(
      params.pinVoltages,
      params.connectedPins,
      params.vcc,
      params.aref,
      params.i2cSlaveAddresses,
      params.spiLoopback
    );
    return rt.executeCycles(params.cycles);
  }

  async stepInstruction(
    params: McuInstructionStepParams
  ): Promise<McuExecutionSliceResult> {
    if (this.remoteSession) {
      return this.remoteSession.stepInstruction(params);
    }
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'stepInstruction',
        requestId: 0,
        ...params,
      });
      if (res.type !== 'sliceResult') {
        throw new Error(
          `Unexpected worker response "${res.type}" for stepInstruction.`
        );
      }
      return res.result;
    }

    const rt = this.requireFallback();
    if (!rt.capabilities.canStepInstruction) {
      throw new Error(
        `Backend "${rt.backendId}" does not support single-instruction stepping.`
      );
    }
    rt.setPinInputVoltages(
      params.pinVoltages,
      params.connectedPins,
      params.vcc,
      params.aref,
      params.i2cSlaveAddresses
    );
    return rt.stepInstruction();
  }

  async sendSerialRx(bytes: number[]): Promise<void> {
    if (bytes.length === 0) return;
    if (this.remoteSession) {
      return this.remoteSession.sendSerialRx(bytes);
    }
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'serialRx', requestId: 0, bytes });
      return;
    }
    const rt = this.requireFallback();
    if (!rt.capabilities.hasSerialMonitor) {
      throw new Error(
        `Backend "${rt.backendId}" does not expose Serial input.`
      );
    }
    rt.sendSerialBytes(bytes);
  }

  async pause(): Promise<void> {
    if (this.remoteSession) {
      return this.remoteSession.pause();
    }
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'pause', requestId: 0 });
      return;
    }
    const rt = this.requireFallback();
    if (!rt.capabilities.canPauseResume) {
      throw new Error(`Backend "${rt.backendId}" does not support pause/resume.`);
    }
    rt.pause();
  }

  async resume(): Promise<void> {
    if (this.remoteSession) {
      return this.remoteSession.resume();
    }
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'resume', requestId: 0 });
      return;
    }
    const rt = this.requireFallback();
    if (!rt.capabilities.canPauseResume) {
      throw new Error(`Backend "${rt.backendId}" does not support pause/resume.`);
    }
    rt.resume();
  }

  async reset(): Promise<McuRuntimeSnapshot | undefined> {
    if (this.remoteSession) {
      return this.remoteSession.reset();
    }
    if (this.worker) {
      const res = await this.sendWorkerRequest({ type: 'reset', requestId: 0 });
      return res.type === 'ack' ? res.snapshot : undefined;
    }
    this.fallbackRuntime?.reset();
    return this.fallbackRuntime?.getState();
  }

  async getDiagnostics(): Promise<{
    diagnostics: McuRuntimeDiagnostics;
    snapshot: McuRuntimeSnapshot;
  } | null> {
    if (this.remoteSession) {
      return this.remoteSession.getDiagnostics();
    }
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'getDiagnostics',
        requestId: 0,
      });
      if (res.type === 'diagnostics') {
        return { diagnostics: res.diagnostics, snapshot: res.snapshot };
      }
      return null;
    }
    if (!this.fallbackRuntime) return null;
    return {
      diagnostics: this.fallbackRuntime.getDiagnostics(),
      snapshot: this.fallbackRuntime.getState(),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.healthy = false;
    this.rejectAllPending(new Error('MCU execution session disposed.'));
    if (this.remoteSession) {
      void this.remoteSession.dispose();
      this.remoteSession = null;
    }
    if (this.worker) {
      try {
        this.worker.postMessage({ type: 'dispose', requestId: 0 });
      } catch {
        // ignore postMessage errors during shutdown
      }
      this.worker.terminate();
      this.worker = null;
    }
    this.fallbackRuntime?.dispose();
    this.fallbackRuntime = null;
  }

  isUsingWorker(): boolean {
    return this.worker !== null;
  }

  private rejectAllPending(err: Error): void {
    for (const call of this.pending.values()) {
      call.reject(err);
    }
    this.pending.clear();
  }

  private sendWorkerRequest(req: McuWorkerRequest): Promise<McuWorkerResponse> {
    if (!this.worker || this.disposed || !this.healthy) {
      return Promise.reject(
        new Error(`MCU worker (${this.backendId}) is not active.`)
      );
    }
    const requestId = this.nextRequestId++;
    const payload = { ...req, requestId } as McuWorkerRequest;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      this.worker!.postMessage(payload);
    });
  }

  private requireFallback(): MicrocontrollerRuntime {
    if (!this.fallbackRuntime || !this.healthy) {
      throw new Error(`MCU runtime (${this.backendId}) is not initialized.`);
    }
    return this.fallbackRuntime;
  }
}

export function createMcuExecutionSession(
  board: BoardDefinition,
  wifiSimulation?: McuWifiSimulationConfig,
): McuExecutionSession {
  return new McuWorkerClient(board.id, board.runtimeBackendId, wifiSimulation);
}
