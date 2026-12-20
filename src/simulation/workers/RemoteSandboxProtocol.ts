import { microcontrollerRegistry } from '../microcontrollers/core/MicrocontrollerRegistry';
import type {
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';

export type RemoteSandboxAction =
  | 'create'
  | 'loadFirmware'
  | 'start'
  | 'stop'
  | 'stepSlice'
  | 'stepInstruction'
  | 'serialRx'
  | 'pause'
  | 'resume'
  | 'reset'
  | 'getDiagnostics'
  | 'destroy';

export type RemoteSandboxRequest =
  | {
      action: 'create';
      boardId: string;
      backendId: string;
    }
  | {
      action: 'loadFirmware';
      sessionId: string;
      boardId: string;
      firmware: FirmwareArtifact;
    }
  | {
      action: 'start' | 'stop' | 'pause' | 'resume' | 'reset' | 'getDiagnostics' | 'destroy';
      sessionId: string;
      boardId: string;
    }
  | {
      action: 'stepSlice';
      sessionId: string;
      boardId: string;
      cycles: number;
      pinVoltages: Record<string, number>;
      connectedPins: Record<string, boolean>;
      vcc: number;
      aref?: number;
      serialRxBytes?: number[];
      spiLoopback?: boolean;
    }
  | {
      action: 'stepInstruction';
      sessionId: string;
      boardId: string;
      pinVoltages: Record<string, number>;
      connectedPins: Record<string, boolean>;
      vcc: number;
      aref?: number;
    }
  | {
      action: 'serialRx';
      sessionId: string;
      boardId: string;
      bytes: number[];
    };

export interface RemoteSandboxResponse {
  ok: boolean;
  sessionId?: string;
  snapshot?: McuRuntimeSnapshot;
  capabilities?: RuntimeCapabilities;
  result?: McuExecutionSliceResult;
  diagnostics?: McuRuntimeDiagnostics;
  error?: string;
}

export class SandboxProtocolError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'SandboxProtocolError';
    this.statusCode = statusCode;
  }
}

const VALID_SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,96}$/;
const MAX_SANDBOX_FIRMWARE_BYTES = 8 * 1024 * 1024;
const ALLOWED_ACTIONS = new Set<RemoteSandboxAction>([
  'create',
  'loadFirmware',
  'start',
  'stop',
  'stepSlice',
  'stepInstruction',
  'serialRx',
  'pause',
  'resume',
  'reset',
  'getDiagnostics',
  'destroy',
]);

export function validateRemoteSandboxRequest(raw: unknown): RemoteSandboxRequest {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SandboxProtocolError('Sandbox request must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const action = obj.action as RemoteSandboxAction;
  if (typeof action !== 'string' || !ALLOWED_ACTIONS.has(action)) {
    throw new SandboxProtocolError('Unsupported or missing sandbox action.');
  }

  const boardId =
    typeof obj.boardId === 'string' ? obj.boardId.trim() : '';
  const board = microcontrollerRegistry.getBoard(boardId);
  if (!board) {
    throw new SandboxProtocolError(`Unknown board ID "${boardId}".`);
  }

  if (action === 'create') {
    const backendId =
      typeof obj.backendId === 'string' && obj.backendId.trim().length > 0
        ? obj.backendId.trim()
        : board.runtimeBackendId;
    if (backendId !== board.runtimeBackendId) {
      throw new SandboxProtocolError(
        `Backend "${backendId}" does not match registered backend "${board.runtimeBackendId}" for board "${board.id}".`
      );
    }
    return { action: 'create', boardId: board.id, backendId };
  }

  const sessionId =
    typeof obj.sessionId === 'string' ? obj.sessionId.trim() : '';
  if (!VALID_SESSION_ID_RE.test(sessionId)) {
    throw new SandboxProtocolError('Invalid sandbox sessionId.');
  }

  if (action === 'loadFirmware') {
    const fw = obj.firmware as Partial<FirmwareArtifact> | undefined;
    if (
      !fw ||
      typeof fw !== 'object' ||
      typeof fw.payload !== 'string' ||
      typeof fw.format !== 'string' ||
      typeof fw.toolchainId !== 'string' ||
      (fw.encoding !== 'utf-8' && fw.encoding !== 'base64')
    ) {
      throw new SandboxProtocolError('Malformed FirmwareArtifact payload.');
    }
    if (!board.supportedFirmwareFormats.includes(fw.format)) {
      throw new SandboxProtocolError(
        `Firmware format "${fw.format}" is not supported by board "${board.name}".`
      );
    }
    if (Buffer.byteLength(fw.payload, 'utf-8') > MAX_SANDBOX_FIRMWARE_BYTES) {
      throw new SandboxProtocolError('Firmware artifact exceeds remote sandbox limit.', 413);
    }
    return {
      action: 'loadFirmware',
      sessionId,
      boardId: board.id,
      firmware: fw as FirmwareArtifact,
    };
  }

  if (action === 'stepSlice') {
    const cycles = Number(obj.cycles);
    if (!Number.isFinite(cycles) || cycles < 0) {
      throw new SandboxProtocolError('Invalid cycle count for stepSlice.');
    }
    return {
      action: 'stepSlice',
      sessionId,
      boardId: board.id,
      cycles: Math.floor(cycles),
      pinVoltages: isNumberRecord(obj.pinVoltages) ? obj.pinVoltages : {},
      connectedPins: isBoolRecord(obj.connectedPins) ? obj.connectedPins : {},
      vcc: Number.isFinite(Number(obj.vcc)) ? Number(obj.vcc) : board.vcc,
      ...(Number.isFinite(Number(obj.aref)) ? { aref: Number(obj.aref) } : {}),
      ...(Array.isArray(obj.serialRxBytes)
        ? {
            serialRxBytes: obj.serialRxBytes
              .map((n) => Number(n) & 0xff)
              .slice(0, 4096),
          }
        : {}),
      ...(typeof obj.spiLoopback === 'boolean' ? { spiLoopback: obj.spiLoopback } : {}),
    };
  }

  if (action === 'stepInstruction') {
    return {
      action: 'stepInstruction',
      sessionId,
      boardId: board.id,
      pinVoltages: isNumberRecord(obj.pinVoltages) ? obj.pinVoltages : {},
      connectedPins: isBoolRecord(obj.connectedPins) ? obj.connectedPins : {},
      vcc: Number.isFinite(Number(obj.vcc)) ? Number(obj.vcc) : board.vcc,
      ...(Number.isFinite(Number(obj.aref)) ? { aref: Number(obj.aref) } : {}),
    };
  }

  if (action === 'serialRx') {
    const bytes = Array.isArray(obj.bytes)
      ? obj.bytes.map((n) => Number(n) & 0xff).slice(0, 4096)
      : [];
    return { action: 'serialRx', sessionId, boardId: board.id, bytes };
  }

  return { action, sessionId, boardId: board.id };
}

function isNumberRecord(val: unknown): val is Record<string, number> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  return Object.values(val).every((v) => typeof v === 'number' && Number.isFinite(v));
}

function isBoolRecord(val: unknown): val is Record<string, boolean> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  return Object.values(val).every((v) => typeof v === 'boolean');
}
