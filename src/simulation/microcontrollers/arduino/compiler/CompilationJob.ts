import { randomUUID } from 'node:crypto';
import {
  defaultArduinoCompiler,
  type CompilationRequest,
  type CompilerBackend,
} from './ArduinoCompiler';
import type { CompileSketchResult } from './CompilerDiagnostics';

export type CompilationJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface CompilationJobRecord {
  id: string;
  fqbn: string;
  status: CompilationJobStatus;
  createdAt: string;
  completedAt?: string;
  result?: CompileSketchResult;
  error?: string;
}

const MAX_JOB_HISTORY = 100;

export class CompilationJobManager {
  private readonly jobs = new Map<string, CompilationJobRecord>();

  constructor(private readonly compiler: CompilerBackend = defaultArduinoCompiler) {}

  async runSyncJob(req: CompilationRequest): Promise<CompilationJobRecord> {
    const id = randomUUID();
    const record: CompilationJobRecord = {
      id,
      fqbn: req.fqbn,
      status: 'running',
      createdAt: new Date().toISOString(),
    };
    this.storeJob(record);

    try {
      const result = await this.compiler.compile(req);
      record.status = result.ok ? 'succeeded' : 'failed';
      record.result = result;
      record.completedAt = new Date().toISOString();
    } catch (err) {
      record.status = 'failed';
      record.error = err instanceof Error ? err.message : String(err);
      record.completedAt = new Date().toISOString();
    }

    return record;
  }

  getJob(jobId: string): CompilationJobRecord | undefined {
    return this.jobs.get(jobId);
  }

  private storeJob(record: CompilationJobRecord): void {
    if (this.jobs.size >= MAX_JOB_HISTORY) {
      const oldest = this.jobs.keys().next().value;
      if (oldest) this.jobs.delete(oldest);
    }
    this.jobs.set(record.id, record);
  }
}

export const compilationJobManager = new CompilationJobManager();
