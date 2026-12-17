import type {
  ExecutionMode,
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';

export interface McuSliceStepParams {
  cycles: number;
  pinVoltages: Record<string, number>;
  connectedPins: Record<string, boolean>;
  vcc: number;
  aref?: number;
  serialRxBytes?: number[];
  i2cSlaveAddresses?: number[];
  spiLoopback?: boolean;
}

export interface McuWifiSimulationConfig {
  ssid: string;
  password: string;
  internetAccess: boolean;
  relayUrl?: string;
}

export interface McuInstructionStepParams {
  pinVoltages: Record<string, number>;
  connectedPins: Record<string, boolean>;
  vcc: number;
  aref?: number;
  i2cSlaveAddresses?: number[];
}

/**
 * Execution transport contract implemented identically by:
 * - Browser Web Workers (`McuWorkerClient` + per-backend `.worker.ts`)
 * - Headless Node/Vitest in-process fallback (for `browser-worker` backends in unit tests)
 * - Isolated remote server-sandbox sessions (`RemoteSandboxSession` -> `/api/mcu/session`)
 */
export interface McuExecutionSession {
  readonly boardId: string;
  readonly backendId: string;
  readonly executionMode: ExecutionMode;

  init(): Promise<McuRuntimeSnapshot | undefined>;
  loadFirmware(
    firmware: FirmwareArtifact | string
  ): Promise<McuRuntimeSnapshot | undefined>;
  start?(): Promise<McuRuntimeSnapshot | undefined>;
  stop?(): Promise<McuRuntimeSnapshot | undefined>;
  stepSlice(params: McuSliceStepParams): Promise<McuExecutionSliceResult>;
  stepInstruction(
    params: McuInstructionStepParams
  ): Promise<McuExecutionSliceResult>;
  sendSerialRx(bytes: number[]): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  reset(): Promise<McuRuntimeSnapshot | undefined>;
  getDiagnostics(): Promise<{
    diagnostics: McuRuntimeDiagnostics;
    snapshot: McuRuntimeSnapshot;
  } | null>;
  getCapabilities(): RuntimeCapabilities | undefined;
  isHealthy(): boolean;
  dispose(): Promise<void> | void;
}
