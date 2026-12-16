import '../microcontrollers/arduino/boards/ArduinoUno';
import '../microcontrollers/arduino/avr/AVRRuntime';
import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type {
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  MicrocontrollerRuntime,
} from '../microcontrollers/core/types';
import type {
  McuWorkerRequest,
  McuWorkerResponse,
} from './SimulationWorkerProtocol';

interface PendingCall {
  resolve: (res: McuWorkerResponse) => void;
  reject: (err: Error) => void;
}

/**
 * Client-side controller managing a dedicated Web Worker per microcontroller instance,
 * with transparent in-process fallback when Web Workers are unavailable (e.g. Vitest).
 */
export class McuWorkerClient {
  private worker: Worker | null = null;
  private fallbackRuntime: MicrocontrollerRuntime | null = null;
  private nextRequestId = 1;
  private pending = new Map<number, PendingCall>();
  private disposed = false;

  constructor(readonly boardId: string) {}

  async init(): Promise<McuRuntimeSnapshot | undefined> {
    if (this.disposed) {
      throw new Error('McuWorkerClient has been disposed.');
    }

    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(
          new URL('./avrSimulation.worker.ts', import.meta.url),
          { type: 'module' }
        );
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
          const err = new Error(ev.message || 'AVR simulation worker error.');
          for (const call of this.pending.values()) {
            call.reject(err);
          }
          this.pending.clear();
        };

        const res = await this.sendWorkerRequest({
          type: 'init',
          requestId: 0,
          boardId: this.boardId,
        });
        return res.type === 'ack' ? res.snapshot : undefined;
      } catch {
        this.worker?.terminate();
        this.worker = null;
      }
    }

    this.fallbackRuntime = microcontrollerRegistry.createRuntime(this.boardId);
    this.fallbackRuntime.initialize();
    return this.fallbackRuntime.getState();
  }

  async loadFirmware(hex: string): Promise<McuRuntimeSnapshot | undefined> {
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'loadFirmware',
        requestId: 0,
        hex,
      });
      return res.type === 'ack' ? res.snapshot : undefined;
    }
    this.fallbackRuntime?.loadFirmware(hex);
    return this.fallbackRuntime?.getState();
  }

  async stepSlice(params: {
    cycles: number;
    pinVoltages: Record<string, number>;
    connectedPins: Record<string, boolean>;
    vcc: number;
    aref?: number;
    serialRxBytes?: number[];
  }): Promise<McuExecutionSliceResult> {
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
      rt.sendSerialBytes(params.serialRxBytes);
    }
    rt.setPinInputVoltages(
      params.pinVoltages,
      params.connectedPins,
      params.vcc,
      params.aref
    );
    return rt.executeCycles(params.cycles);
  }

  async stepInstruction(params: {
    pinVoltages: Record<string, number>;
    connectedPins: Record<string, boolean>;
    vcc: number;
    aref?: number;
  }): Promise<McuExecutionSliceResult> {
    if (this.worker) {
      const res = await this.sendWorkerRequest({
        type: 'stepInstruction',
        requestId: 0,
        ...params,
      });
      if (res.type !== 'sliceResult') {
        throw new Error(`Unexpected worker response "${res.type}" for stepInstruction.`);
      }
      return res.result;
    }

    const rt = this.requireFallback();
    rt.setPinInputVoltages(
      params.pinVoltages,
      params.connectedPins,
      params.vcc,
      params.aref
    );
    return rt.stepInstruction();
  }

  async sendSerialRx(bytes: number[]): Promise<void> {
    if (bytes.length === 0) return;
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'serialRx', requestId: 0, bytes });
      return;
    }
    this.fallbackRuntime?.sendSerialBytes(bytes);
  }

  async pause(): Promise<void> {
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'pause', requestId: 0 });
      return;
    }
    this.fallbackRuntime?.pause();
  }

  async resume(): Promise<void> {
    if (this.worker) {
      await this.sendWorkerRequest({ type: 'resume', requestId: 0 });
      return;
    }
    this.fallbackRuntime?.resume();
  }

  async reset(): Promise<McuRuntimeSnapshot | undefined> {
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
    for (const call of this.pending.values()) {
      call.reject(new Error('MCU worker disposed.'));
    }
    this.pending.clear();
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

  private sendWorkerRequest(req: McuWorkerRequest): Promise<McuWorkerResponse> {
    if (!this.worker || this.disposed) {
      return Promise.reject(new Error('MCU worker is not active.'));
    }
    const requestId = this.nextRequestId++;
    const payload = { ...req, requestId } as McuWorkerRequest;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      this.worker!.postMessage(payload);
    });
  }

  private requireFallback(): MicrocontrollerRuntime {
    if (!this.fallbackRuntime) {
      throw new Error('MCU runtime is not initialized.');
    }
    return this.fallbackRuntime;
  }
}
