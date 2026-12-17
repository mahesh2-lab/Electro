import type { ExecutionMode, RuntimeBackend } from '../microcontrollers/core/types';

export type WorkerLauncher = () => Worker;
export type FallbackBackendLoader = () => Promise<RuntimeBackend>;

interface BackendTransportEntry {
  executionMode: ExecutionMode;
  launchWorker?: WorkerLauncher;
  loadFallbackBackend?: FallbackBackendLoader;
}

/**
 * Registry mapping MCU runtime backend IDs to their execution transport:
 * - 'browser-worker': dedicated Web Worker entry points + lazy headless fallback loader
 * - 'server-sandbox': external containerized sandbox RPC transport (via RemoteSandboxSession)
 */
export class WorkerBackendRegistry {
  private readonly entries = new Map<string, BackendTransportEntry>();

  registerBackendWorker(
    backendId: string,
    entry: Omit<BackendTransportEntry, 'executionMode'> & {
      executionMode?: ExecutionMode;
    }
  ): void {
    const existing = this.entries.get(backendId);
    this.entries.set(backendId, {
      executionMode: entry.executionMode ?? existing?.executionMode ?? 'browser-worker',
      launchWorker: entry.launchWorker ?? existing?.launchWorker,
      loadFallbackBackend:
        entry.loadFallbackBackend ?? existing?.loadFallbackBackend,
    });
  }

  registerServerSandboxBackend(backendId: string): void {
    this.entries.set(backendId, { executionMode: 'server-sandbox' });
  }

  getExecutionMode(backendId: string): ExecutionMode {
    return this.entries.get(backendId)?.executionMode ?? 'browser-worker';
  }

  getWorkerLauncher(backendId: string): WorkerLauncher | undefined {
    return this.entries.get(backendId)?.launchWorker;
  }

  async loadFallbackBackend(
    backendId: string
  ): Promise<RuntimeBackend | undefined> {
    const loader = this.entries.get(backendId)?.loadFallbackBackend;
    return loader ? loader() : undefined;
  }

  hasBackend(backendId: string): boolean {
    return this.entries.has(backendId);
  }
}

export const workerBackendRegistry = new WorkerBackendRegistry();

// Isolated browser worker entries (each worker pulls ONLY its own emulator library)
workerBackendRegistry.registerBackendWorker('avr8js', {
  executionMode: 'browser-worker',
  launchWorker: () =>
    new Worker(new URL('./avrSimulation.worker.ts', import.meta.url), {
      type: 'module',
    }),
  loadFallbackBackend: async () => {
    const mod = await import('../microcontrollers/arduino/avr/AVRRuntime');
    return mod.AVRRuntimeBackend;
  },
});

workerBackendRegistry.registerBackendWorker('rp2040js', {
  executionMode: 'browser-worker',
  launchWorker: () =>
    new Worker(new URL('./rp2040Simulation.worker.ts', import.meta.url), {
      type: 'module',
    }),
  loadFallbackBackend: async () => {
    const mod = await import('../microcontrollers/rp2040/RP2040Runtime');
    return mod.RP2040RuntimeBackend;
  },
});

workerBackendRegistry.registerBackendWorker('esp32-wasm', {
  executionMode: 'browser-worker',
  launchWorker: () =>
    new Worker(new URL('./esp32Simulation.worker.ts', import.meta.url), {
      type: 'module',
    }),
});

// Reserved isolated server-sandbox backend for a future Renode milestone.
workerBackendRegistry.registerServerSandboxBackend('renode-stm32');
