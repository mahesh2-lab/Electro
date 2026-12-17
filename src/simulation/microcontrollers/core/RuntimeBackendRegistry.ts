import type { BoardDefinition, RuntimeBackend } from './types';

/**
 * Registry mapping runtime backend IDs (e.g. 'avr8js', 'rp2040js', 'esp32-qemu', 'renode-stm32')
 * to runtime backend implementations. Backends validate chip/architecture and firmware format compatibility.
 */
export class RuntimeBackendRegistry {
  private readonly backends = new Map<string, RuntimeBackend>();

  registerBackend(backend: RuntimeBackend): void {
    this.backends.set(backend.id, backend);
  }

  getBackend(backendId: string): RuntimeBackend | undefined {
    return this.backends.get(backendId);
  }

  listBackends(): RuntimeBackend[] {
    return Array.from(this.backends.values());
  }

  isCompatibleBackend(backend: RuntimeBackend, board: BoardDefinition): boolean {
    if (!backend.supportsBoard(board)) return false;
    return board.supportedFirmwareFormats.some((fmt) =>
      backend.capabilities.supportedFirmwareFormats.includes(fmt)
    );
  }

  resolveForBoard(board: BoardDefinition): RuntimeBackend {
    const preferred = this.backends.get(board.runtimeBackendId);
    if (preferred) {
      if (!this.isCompatibleBackend(preferred, board)) {
        throw new Error(
          `Runtime backend "${preferred.id}" is incompatible with board "${board.id}" (${board.mcu} / ${board.architecture} / formats: ${board.supportedFirmwareFormats.join(', ')}).`
        );
      }
      return preferred;
    }

    throw new Error(
      `Runtime backend "${board.runtimeBackendId}" required by board "${board.id}" (${board.mcu}, ${board.architecture}) is not registered.`
    );
  }

  hasBackendForBoard(board: BoardDefinition): boolean {
    const preferred = this.backends.get(board.runtimeBackendId);
    return preferred ? this.isCompatibleBackend(preferred, board) : false;
  }
}

export const runtimeBackendRegistry = new RuntimeBackendRegistry();
