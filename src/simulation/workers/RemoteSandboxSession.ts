import type {
  FirmwareArtifact,
  McuExecutionSliceResult,
  McuRuntimeDiagnostics,
  McuRuntimeSnapshot,
  RuntimeCapabilities,
} from '../microcontrollers/core/types';
import type {
  McuExecutionSession,
  McuInstructionStepParams,
  McuSliceStepParams,
} from './McuExecutionSession';
import type {
  RemoteSandboxRequest,
  RemoteSandboxResponse,
} from './RemoteSandboxProtocol';

/**
 * Client-side proxy session for native/containerized emulator backends (`executionMode: 'server-sandbox'`)
 * such as QEMU (ESP32) or Renode (STM32). Communicates via `/api/mcu/session`, which forwards
 * exclusively to an isolated external sandbox runner (never executing native binaries inside Next.js).
 */
export class RemoteSandboxSession implements McuExecutionSession {
  readonly executionMode = 'server-sandbox' as const;
  private sessionId: string | null = null;
  private capabilities: RuntimeCapabilities | undefined;
  private healthy = true;
  private disposed = false;

  constructor(
    readonly boardId: string,
    readonly backendId: string
  ) {}

  getCapabilities(): RuntimeCapabilities | undefined {
    return this.capabilities;
  }

  isHealthy(): boolean {
    return this.healthy && !this.disposed;
  }

  async init(): Promise<McuRuntimeSnapshot | undefined> {
    if (this.disposed) {
      throw new Error('RemoteSandboxSession has been disposed.');
    }
    const res = await this.rpc({
      action: 'create',
      boardId: this.boardId,
      backendId: this.backendId,
    });
    if (!res.sessionId) {
      this.healthy = false;
      throw new Error('Remote sandbox did not return a session ID.');
    }
    this.sessionId = res.sessionId;
    this.capabilities = res.capabilities ?? res.snapshot?.capabilities;
    return res.snapshot;
  }

  async loadFirmware(
    firmware: FirmwareArtifact | string
  ): Promise<McuRuntimeSnapshot | undefined> {
    const artifact: FirmwareArtifact =
      typeof firmware === 'string'
        ? {
            format: 'intel-hex',
            boardId: this.boardId,
            toolchainId: 'custom',
            payload: firmware,
            encoding: 'utf-8',
          }
        : firmware;

    const res = await this.rpc({
      action: 'loadFirmware',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
      firmware: artifact,
    });
    return res.snapshot;
  }

  async start(): Promise<McuRuntimeSnapshot | undefined> {
    const res = await this.rpc({
      action: 'start',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
    });
    return res.snapshot;
  }

  async stop(): Promise<McuRuntimeSnapshot | undefined> {
    if (!this.sessionId) return undefined;
    const res = await this.rpc({
      action: 'stop',
      sessionId: this.sessionId,
      boardId: this.boardId,
    });
    return res.snapshot;
  }

  async stepSlice(
    params: McuSliceStepParams
  ): Promise<McuExecutionSliceResult> {
    const res = await this.rpc({
      action: 'stepSlice',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
      ...params,
    });
    if (!res.result) {
      throw new Error('Remote sandbox stepSlice returned no execution result.');
    }
    return res.result;
  }

  async stepInstruction(
    params: McuInstructionStepParams
  ): Promise<McuExecutionSliceResult> {
    if (this.capabilities && !this.capabilities.canStepInstruction) {
      throw new Error(
        `Backend "${this.backendId}" does not support single-instruction stepping.`
      );
    }
    const res = await this.rpc({
      action: 'stepInstruction',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
      ...params,
    });
    if (!res.result) {
      throw new Error('Remote sandbox stepInstruction returned no execution result.');
    }
    return res.result;
  }

  async sendSerialRx(bytes: number[]): Promise<void> {
    if (bytes.length === 0) return;
    if (this.capabilities && !this.capabilities.hasSerialMonitor) {
      throw new Error(
        `Backend "${this.backendId}" does not support Serial input.`
      );
    }
    await this.rpc({
      action: 'serialRx',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
      bytes,
    });
  }

  async pause(): Promise<void> {
    if (this.capabilities && !this.capabilities.canPauseResume) {
      throw new Error(`Backend "${this.backendId}" does not support pause/resume.`);
    }
    await this.rpc({
      action: 'pause',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
    });
  }

  async resume(): Promise<void> {
    if (this.capabilities && !this.capabilities.canPauseResume) {
      throw new Error(`Backend "${this.backendId}" does not support pause/resume.`);
    }
    await this.rpc({
      action: 'resume',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
    });
  }

  async reset(): Promise<McuRuntimeSnapshot | undefined> {
    const res = await this.rpc({
      action: 'reset',
      sessionId: this.requireSessionId(),
      boardId: this.boardId,
    });
    return res.snapshot;
  }

  async getDiagnostics(): Promise<{
    diagnostics: McuRuntimeDiagnostics;
    snapshot: McuRuntimeSnapshot;
  } | null> {
    if (!this.sessionId) return null;
    const res = await this.rpc({
      action: 'getDiagnostics',
      sessionId: this.sessionId,
      boardId: this.boardId,
    });
    if (!res.diagnostics || !res.snapshot) return null;
    return { diagnostics: res.diagnostics, snapshot: res.snapshot };
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.healthy = false;
    const sid = this.sessionId;
    this.sessionId = null;
    if (!sid) return;
    try {
      await fetch('/api/mcu/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'destroy',
          sessionId: sid,
          boardId: this.boardId,
        }),
      });
    } catch {
      // Best-effort remote cleanup on shutdown
    }
  }

  private requireSessionId(): string {
    if (!this.sessionId || this.disposed || !this.healthy) {
      throw new Error('Remote MCU sandbox session is not active.');
    }
    return this.sessionId;
  }

  private async rpc(req: RemoteSandboxRequest): Promise<RemoteSandboxResponse> {
    if (this.disposed) {
      throw new Error('RemoteSandboxSession has been disposed.');
    }
    const response = await fetch('/api/mcu/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });

    const data = (await response.json().catch(() => null)) as
      | RemoteSandboxResponse
      | null;

    if (!response.ok || !data || !data.ok) {
      if (response.status >= 500 || response.status === 404) {
        this.healthy = false;
      }
      throw new Error(
        data?.error ??
          `Remote MCU sandbox error (${response.status} ${response.statusText}).`
      );
    }

    return data;
  }
}
