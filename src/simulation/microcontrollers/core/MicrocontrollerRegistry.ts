import { runtimeBackendRegistry } from './RuntimeBackendRegistry';
import type {
  BoardDefinition,
  MicrocontrollerRuntime,
  RuntimeBackend,
  ToolchainTargetDefinition,
} from './types';

export type McuRuntimeFactory = (
  board: BoardDefinition
) => MicrocontrollerRuntime;

interface RegisteredBoardEntry {
  board: BoardDefinition;
  createRuntime?: McuRuntimeFactory;
}

/**
 * Central registry for microcontroller board definitions, target lookups,
 * and runtime instantiation via RuntimeBackendRegistry.
 */
export class MicrocontrollerRegistry {
  private readonly byBoardId = new Map<string, RegisteredBoardEntry>();
  private readonly byDeviceId = new Map<string, string>();
  private readonly byFqbn = new Map<string, string>();

  registerBoard(
    board: BoardDefinition,
    createRuntime?: McuRuntimeFactory
  ): void {
    const entry: RegisteredBoardEntry = { board, createRuntime };
    this.byBoardId.set(board.id, entry);
    this.byDeviceId.set(board.deviceId, board.id);
    if (board.fqbn) {
      this.byFqbn.set(board.fqbn, board.id);
    }
    for (const tc of board.toolchains) {
      if (tc.targetId && !this.byFqbn.has(tc.targetId)) {
        this.byFqbn.set(tc.targetId, board.id);
      }
    }
  }

  registerRuntimeFactory(
    boardId: string,
    createRuntime: McuRuntimeFactory
  ): void {
    const existing = this.byBoardId.get(boardId);
    if (!existing) {
      throw new Error(
        `Cannot register runtime for unknown board "${boardId}".`
      );
    }
    existing.createRuntime = createRuntime;
  }

  getBoard(boardId: string): BoardDefinition | undefined {
    return this.byBoardId.get(boardId)?.board;
  }

  getBoardByDeviceId(deviceId: string): BoardDefinition | undefined {
    const id = this.byDeviceId.get(deviceId);
    return id ? this.byBoardId.get(id)?.board : undefined;
  }

  getBoardByFqbn(fqbn: string): BoardDefinition | undefined {
    const id = this.byFqbn.get(fqbn);
    return id ? this.byBoardId.get(id)?.board : undefined;
  }

  getToolchainForBoard(
    boardId: string,
    toolchainId?: string
  ): ToolchainTargetDefinition | undefined {
    const board = this.getBoard(boardId);
    if (!board) return undefined;
    if (!toolchainId) return board.toolchains[0];
    return board.toolchains.find((tc) => tc.id === toolchainId);
  }

  isMicrocontrollerDevice(deviceId: string): boolean {
    return this.byDeviceId.has(deviceId);
  }

  listBoards(): BoardDefinition[] {
    return Array.from(this.byBoardId.values()).map((e) => e.board);
  }

  resolveBackend(boardId: string): RuntimeBackend {
    const entry = this.byBoardId.get(boardId);
    if (!entry) {
      throw new Error(`Unknown microcontroller board "${boardId}".`);
    }
    return runtimeBackendRegistry.resolveForBoard(entry.board);
  }

  createRuntime(boardId: string): MicrocontrollerRuntime {
    const entry = this.byBoardId.get(boardId);
    if (!entry) {
      throw new Error(`Unknown microcontroller board "${boardId}".`);
    }
    if (entry.createRuntime) {
      return entry.createRuntime(entry.board);
    }
    const backend = runtimeBackendRegistry.resolveForBoard(entry.board);
    return backend.createRuntime(entry.board);
  }
}

export const microcontrollerRegistry = new MicrocontrollerRegistry();
