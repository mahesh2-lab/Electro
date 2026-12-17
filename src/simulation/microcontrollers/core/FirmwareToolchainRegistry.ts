import path from 'node:path';
import type { CompilerDiagnostic } from '../arduino/compiler/CompilerDiagnostics';
import { isValidSketchFileName, type SketchFile } from '../arduino/sketch';
import { microcontrollerRegistry } from './MicrocontrollerRegistry';
import type {
  BoardDefinition,
  FirmwareArtifact,
  ToolchainId,
  ToolchainTargetDefinition,
} from './types';

export interface FirmwareCompilationRequest {
  boardId: string;
  toolchainId: ToolchainId;
  targetId: string;
  files: SketchFile[];
  libraries?: string[];
}

export interface FirmwareCompilationResult {
  ok: boolean;
  boardId: string;
  toolchainId: ToolchainId;
  fqbn: string;
  artifact: FirmwareArtifact | null;
  /** Legacy alias when artifact.format === 'intel-hex' */
  hex: string | null;
  diagnostics: CompilerDiagnostic[];
  stdout: string;
  stderr: string;
  durationMs: number;
  cached?: boolean;
  flashBytesUsed?: number;
  flashBytesMax?: number;
  sramBytesUsed?: number;
  sramBytesMax?: number;
  missingCore?: boolean;
}

export interface FirmwareToolchain {
  readonly id: ToolchainId;
  readonly displayName: string;
  supportsTarget(
    board: BoardDefinition,
    toolchain: ToolchainTargetDefinition
  ): boolean;
  compile(req: FirmwareCompilationRequest): Promise<FirmwareCompilationResult>;
}

export class ToolchainValidationError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ToolchainValidationError';
    this.statusCode = statusCode;
  }
}

const MAX_SOURCE_FILES = 12;
const MAX_TOTAL_SOURCE_BYTES = 64 * 1024;
const UNSAFE_INCLUDE_RE = /^\s*#\s*include\s*["<]\s*(?:\/|\\|[A-Za-z]:|\.\.)/m;

/**
 * Architecture-neutral compilation request validator.
 * Ensures incoming compilation requests target a registered board & allowed toolchain
 * with safe filenames, extensions, includes, and size limits.
 */
export function validateFirmwareCompilationRequest(raw: unknown): {
  board: BoardDefinition;
  target: ToolchainTargetDefinition;
  files: SketchFile[];
  libraries: string[];
} {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ToolchainValidationError('Compilation payload must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const rawBoardId =
    typeof obj.boardId === 'string' && obj.boardId.trim().length > 0
      ? obj.boardId.trim()
      : undefined;
  const rawFqbn =
    typeof obj.fqbn === 'string' && obj.fqbn.trim().length > 0
      ? obj.fqbn.trim()
      : undefined;
  const rawToolchainId =
    typeof obj.toolchainId === 'string' && obj.toolchainId.trim().length > 0
      ? obj.toolchainId.trim()
      : undefined;

  let board: BoardDefinition | undefined;
  if (rawBoardId) {
    board = microcontrollerRegistry.getBoard(rawBoardId);
    if (!board) {
      throw new ToolchainValidationError(
        `Unsupported microcontroller board ID "${rawBoardId}".`
      );
    }
  } else if (rawFqbn) {
    board = microcontrollerRegistry.getBoardByFqbn(rawFqbn);
    if (!board) {
      throw new ToolchainValidationError(
        `Unsupported board FQBN "${rawFqbn}".`
      );
    }
  } else {
    board = microcontrollerRegistry.getBoard('arduino-uno');
  }

  if (!board) {
    throw new ToolchainValidationError('Target microcontroller board is not registered.');
  }

  if (rawFqbn && !board.toolchains.some((t) => t.targetId === rawFqbn)) {
    throw new ToolchainValidationError(
      `Unsupported board FQBN "${rawFqbn}" for board "${board.name}".`
    );
  }

  const target = rawToolchainId
    ? board.toolchains.find((t) => t.id === rawToolchainId)
    : rawFqbn
      ? board.toolchains.find((t) => t.targetId === rawFqbn)
      : board.toolchains[0];

  if (!target) {
    throw new ToolchainValidationError(
      `Unsupported toolchain "${rawToolchainId ?? ''}" for board "${board.name}".`
    );
  }

  if (!Array.isArray(obj.files) || obj.files.length === 0) {
    throw new ToolchainValidationError('Source payload must contain at least one file.');
  }
  if (obj.files.length > MAX_SOURCE_FILES) {
    throw new ToolchainValidationError(`Too many source files (max ${MAX_SOURCE_FILES}).`);
  }

  const allowedExts = new Set(target.sourceExtensions.map((e) => e.toLowerCase()));
  const files: SketchFile[] = [];
  const seenNames = new Set<string>();
  let totalBytes = 0;

  for (const item of obj.files) {
    if (typeof item !== 'object' || item === null) {
      throw new ToolchainValidationError('Each source file must be an object.');
    }
    const f = item as Record<string, unknown>;
    if (typeof f.name !== 'string' || typeof f.content !== 'string') {
      throw new ToolchainValidationError('Each source file requires string "name" and "content".');
    }
    const name = f.name.trim();
    const ext = path.extname(name).toLowerCase();
    if (!isValidSketchFileName(name) || !allowedExts.has(ext)) {
      throw new ToolchainValidationError(
        `Invalid source filename "${name}". Allowed extensions: ${Array.from(allowedExts).join(', ')}.`
      );
    }
    if (seenNames.has(name)) {
      throw new ToolchainValidationError(`Duplicate filename "${name}" in project.`);
    }
    if (UNSAFE_INCLUDE_RE.test(f.content)) {
      throw new ToolchainValidationError(
        `Disallowed #include path in "${name}". Absolute and parent-directory includes are blocked.`
      );
    }
    totalBytes += Buffer.byteLength(f.content, 'utf-8');
    if (totalBytes > MAX_TOTAL_SOURCE_BYTES) {
      throw new ToolchainValidationError(
        `Source exceeds maximum total size of ${MAX_TOTAL_SOURCE_BYTES / 1024} KB.`
      );
    }
    seenNames.add(name);
    files.push({ name, content: f.content });
  }

  if (target.framework === 'arduino' && !files.some((f) => f.name.endsWith('.ino'))) {
    throw new ToolchainValidationError('Arduino sketch must contain a primary .ino file.');
  }

  const rawLibraries = obj.libraries ?? [];
  if (!Array.isArray(rawLibraries) || rawLibraries.length > 10) {
    throw new ToolchainValidationError('Libraries must be a list with at most 10 entries.');
  }
  const libraries: string[] = [];
  for (const rawName of rawLibraries) {
    if (typeof rawName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}$/.test(rawName.trim())) {
      throw new ToolchainValidationError('Library names may contain letters, numbers, spaces, dots, underscores, and hyphens.');
    }
    const name = rawName.trim();
    if (!libraries.some((library) => library.toLowerCase() === name.toLowerCase())) libraries.push(name);
  }

  return { board, target, files, libraries };
}

/**
 * Registry mapping validated toolchain IDs to sandboxed compiler backends.
 */
export class FirmwareToolchainRegistry {
  private readonly toolchains = new Map<ToolchainId, FirmwareToolchain>();

  registerToolchain(toolchain: FirmwareToolchain): void {
    this.toolchains.set(toolchain.id, toolchain);
  }

  getToolchain(id: ToolchainId): FirmwareToolchain | undefined {
    return this.toolchains.get(id);
  }

  listToolchainIds(): ToolchainId[] {
    return Array.from(this.toolchains.keys());
  }

  resolveForBoard(
    boardId: string,
    requestedToolchainId?: string
  ): {
    board: BoardDefinition;
    target: ToolchainTargetDefinition;
    toolchain: FirmwareToolchain;
  } {
    const board = microcontrollerRegistry.getBoard(boardId);
    if (!board) {
      throw new ToolchainValidationError(
        `Unsupported microcontroller board "${boardId}".`
      );
    }

    const target = requestedToolchainId
      ? board.toolchains.find((t) => t.id === requestedToolchainId)
      : board.toolchains[0];

    if (!target) {
      throw new ToolchainValidationError(
        `Toolchain "${requestedToolchainId ?? ''}" is not enabled for board "${board.name}".`
      );
    }

    const toolchain = this.toolchains.get(target.id);
    if (!toolchain || !toolchain.supportsTarget(board, target)) {
      throw new ToolchainValidationError(
        `Compiler backend for toolchain "${target.id}" is not registered on the server.`,
        501
      );
    }

    return { board, target, toolchain };
  }
}

export const firmwareToolchainRegistry = new FirmwareToolchainRegistry();
