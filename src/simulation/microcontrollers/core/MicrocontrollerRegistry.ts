import type {
  MicrocontrollerBoardDefinition,
  MicrocontrollerRuntime,
} from './types';

export type McuRuntimeFactory = (
  board: MicrocontrollerBoardDefinition
) => MicrocontrollerRuntime;

interface RegisteredBoardEntry {
  board: MicrocontrollerBoardDefinition;
  createRuntime?: McuRuntimeFactory;
}

/**
 * Central registry for microcontroller board definitions and runtime factories.
 * Allows additional boards (Nano, Mega 2560, ESP32) to register without altering
 * the circuit solver or worker loop.
 */
export class MicrocontrollerRegistry {
  private readonly byBoardId = new Map<string, RegisteredBoardEntry>();
  private readonly byDeviceId = new Map<string, string>();
  private readonly byFqbn = new Map<string, string>();

  registerBoard(
    board: MicrocontrollerBoardDefinition,
    createRuntime?: McuRuntimeFactory
  ): void {
    const entry: RegisteredBoardEntry = { board, createRuntime };
    this.byBoardId.set(board.id, entry);
    this.byDeviceId.set(board.deviceId, board.id);
    this.byFqbn.set(board.fqbn, board.id);
  }

  registerRuntimeFactory(boardId: string, createRuntime: McuRuntimeFactory): void {
    const existing = this.byBoardId.get(boardId);
    if (!existing) {
      throw new Error(`Cannot register runtime for unknown board "${boardId}".`);
    }
    existing.createRuntime = createRuntime;
  }

  getBoard(boardId: string): MicrocontrollerBoardDefinition | undefined {
    return this.byBoardId.get(boardId)?.board;
  }

  getBoardByDeviceId(deviceId: string): MicrocontrollerBoardDefinition | undefined {
    const id = this.byDeviceId.get(deviceId);
    return id ? this.byBoardId.get(id)?.board : undefined;
  }

  getBoardByFqbn(fqbn: string): MicrocontrollerBoardDefinition | undefined {
    const id = this.byFqbn.get(fqbn);
    return id ? this.byBoardId.get(id)?.board : undefined;
  }

  isMicrocontrollerDevice(deviceId: string): boolean {
    return this.byDeviceId.has(deviceId);
  }

  listBoards(): MicrocontrollerBoardDefinition[] {
    return Array.from(this.byBoardId.values()).map((e) => e.board);
  }

  createRuntime(boardId: string): MicrocontrollerRuntime {
    const entry = this.byBoardId.get(boardId);
    if (!entry) {
      throw new Error(`Unknown microcontroller board "${boardId}".`);
    }
    if (!entry.createRuntime) {
      throw new Error(`No runtime backend registered for board "${boardId}".`);
    }
    return entry.createRuntime(entry.board);
  }
}

export const microcontrollerRegistry = new MicrocontrollerRegistry();
