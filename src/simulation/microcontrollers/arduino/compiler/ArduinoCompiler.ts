import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  hashSketchFiles,
  isValidSketchFileName,
  type SketchFile,
} from '../sketch';
import {
  parseCompilerDiagnostics,
  type CompileSketchResult,
  type CompilerDiagnostic,
} from './CompilerDiagnostics';

export interface CompilationRequest {
  fqbn: string;
  files: SketchFile[];
}

export interface CompilerBackend {
  readonly id: string;
  compile(req: CompilationRequest): Promise<CompileSketchResult>;
}

const ALLOWED_FQBNS = new Set(['arduino:avr:uno']);
const MAX_FILES = 12;
const MAX_TOTAL_BYTES = 64 * 1024;
const COMPILE_TIMEOUT_MS = 30_000;
const MAX_CONCURRENT_COMPILES = 2;
const MAX_QUEUED_COMPILES = 10;
const CACHE_MAX_ENTRIES = 64;

const UNSAFE_INCLUDE_RE = /^\s*#\s*include\s*["<]\s*(?:\/|\\|[A-Za-z]:|\.\.)/m;

export class CompilationValidationError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'CompilationValidationError';
    this.statusCode = statusCode;
  }
}

export function validateCompilationRequest(raw: unknown): CompilationRequest {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new CompilationValidationError('Compilation payload must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const fqbn = typeof obj.fqbn === 'string' ? obj.fqbn.trim() : 'arduino:avr:uno';
  if (!ALLOWED_FQBNS.has(fqbn)) {
    throw new CompilationValidationError(
      `Unsupported board FQBN "${fqbn}". Supported targets: ${Array.from(ALLOWED_FQBNS).join(', ')}.`
    );
  }

  if (!Array.isArray(obj.files) || obj.files.length === 0) {
    throw new CompilationValidationError('Sketch must contain at least one source file.');
  }
  if (obj.files.length > MAX_FILES) {
    throw new CompilationValidationError(`Too many sketch files (max ${MAX_FILES}).`);
  }

  const files: SketchFile[] = [];
  const seenNames = new Set<string>();
  let totalBytes = 0;

  for (const item of obj.files) {
    if (typeof item !== 'object' || item === null) {
      throw new CompilationValidationError('Each sketch file must be an object.');
    }
    const f = item as Record<string, unknown>;
    if (typeof f.name !== 'string' || typeof f.content !== 'string') {
      throw new CompilationValidationError('Each sketch file requires string "name" and "content".');
    }
    const name = f.name.trim();
    if (!isValidSketchFileName(name)) {
      throw new CompilationValidationError(
        `Invalid sketch filename "${name}". Use alphanumeric names ending in .ino, .h, .hpp, .c, or .cpp.`
      );
    }
    if (seenNames.has(name)) {
      throw new CompilationValidationError(`Duplicate filename "${name}" in sketch.`);
    }
    if (UNSAFE_INCLUDE_RE.test(f.content)) {
      throw new CompilationValidationError(
        `Disallowed #include path in "${name}". Absolute and parent-directory includes are blocked.`
      );
    }
    totalBytes += Buffer.byteLength(f.content, 'utf-8');
    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new CompilationValidationError(
        `Sketch exceeds maximum total size of ${MAX_TOTAL_BYTES / 1024} KB.`
      );
    }
    seenNames.add(name);
    files.push({ name, content: f.content });
  }

  if (!files.some((f) => f.name.endsWith('.ino'))) {
    throw new CompilationValidationError('Sketch must contain a primary .ino file.');
  }

  return { fqbn, files };
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function resolveArduinoCliBinary(): Promise<string> {
  const candidates: string[] = [];
  if (process.env.ARDUINO_CLI_PATH) {
    candidates.push(process.env.ARDUINO_CLI_PATH);
  }
  const home = os.homedir();
  if (process.platform === 'win32') {
    candidates.push(
      path.join(home, '.local', 'bin', 'arduino-cli.exe'),
      'C:\\Program Files\\Arduino CLI\\arduino-cli.exe',
      path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Arduino CLI', 'arduino-cli.exe'),
      'arduino-cli.exe',
      'arduino-cli'
    );
  } else {
    candidates.push(
      path.join(home, '.local', 'bin', 'arduino-cli'),
      '/usr/local/bin/arduino-cli',
      '/usr/bin/arduino-cli',
      'arduino-cli'
    );
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (path.isAbsolute(candidate)) {
      if (await fileExists(candidate)) return candidate;
    } else {
      return candidate;
    }
  }
  return 'arduino-cli';
}

function buildSanitizedEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: process.env.NODE_ENV ?? 'production',
    PATH: process.env.PATH ?? '',
    ARDUINO_UPDATER_ENABLE_NOTIFICATION: 'false',
    ARDUINO_METRICS_ENABLED: 'false',
  };
  if (process.platform === 'win32') {
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.TEMP) env.TEMP = process.env.TEMP;
    if (process.env.TMP) env.TMP = process.env.TMP;
    if (process.env.USERPROFILE) env.USERPROFILE = process.env.USERPROFILE;
    if (process.env.LOCALAPPDATA) env.LOCALAPPDATA = process.env.LOCALAPPDATA;
    if (process.env.APPDATA) env.APPDATA = process.env.APPDATA;
  } else {
    if (process.env.HOME) env.HOME = process.env.HOME;
    if (process.env.TMPDIR) env.TMPDIR = process.env.TMPDIR;
  }
  if (process.env.ARDUINO_DIRECTORIES_DATA) {
    env.ARDUINO_DIRECTORIES_DATA = process.env.ARDUINO_DIRECTORIES_DATA;
  }
  if (process.env.ARDUINO_DIRECTORIES_USER) {
    env.ARDUINO_DIRECTORIES_USER = process.env.ARDUINO_DIRECTORIES_USER;
  }
  return env;
}

interface ArduinoCliJsonOutput {
  compiler_out?: string;
  compiler_err?: string;
  builder_result?: {
    executable_sections_size?: Array<{
      name?: string;
      size?: number;
      max_size?: number;
    }>;
  };
  error?: string;
}

function runProcessWithTimeout(
  bin: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string }> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(bin, args, {
      cwd,
      shell: false,
      env: buildSanitizedEnv(),
      windowsHide: true,
    });

    const MAX_OUTPUT = 256 * 1024;
    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT) stdout += chunk.toString('utf-8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT) stderr += chunk.toString('utf-8');
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        child.kill();
      }
    }, timeoutMs);

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: null,
        stdout,
        stderr,
        timedOut,
        spawnError: err.message,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

/**
 * Sandboxed Arduino CLI compiler backend.
 * - Executes with shell: false and explicit argument arrays
 * - Isolates each build in a dedicated temp workspace with empty user library directory
 * - Enforces concurrency, timeout, and payload limits
 * - Caches compiled HEX artifacts by sketch content + FQBN hash
 */
export class ArduinoCliCompiler implements CompilerBackend {
  readonly id = 'arduino-cli';
  private activeCount = 0;
  private readonly waitQueue: Array<() => void> = [];
  private readonly cache = new Map<string, CompileSketchResult>();

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < MAX_CONCURRENT_COMPILES) {
      this.activeCount++;
      return;
    }
    if (this.waitQueue.length >= MAX_QUEUED_COMPILES) {
      throw new CompilationValidationError(
        'Compiler queue is busy. Please wait a moment and try again.',
        429
      );
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeCount++;
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  private setCache(key: string, value: CompileSketchResult): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  async compile(req: CompilationRequest): Promise<CompileSketchResult> {
    const cacheKey = hashSketchFiles(req.files, req.fqbn);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true, durationMs: 0 };
    }

    await this.acquireSlot();
    const start = Date.now();
    const jobDir = path.join(os.tmpdir(), `circuitbench-arduino-${randomUUID()}`);
    const sketchDir = path.join(jobDir, 'sketch');
    const buildDir = path.join(jobDir, 'build');
    const outDir = path.join(jobDir, 'out');
    const sandboxLibsDir = path.join(jobDir, 'libs');

    try {
      await Promise.all([
        fs.mkdir(sketchDir, { recursive: true }),
        fs.mkdir(buildDir, { recursive: true }),
        fs.mkdir(outDir, { recursive: true }),
        fs.mkdir(sandboxLibsDir, { recursive: true }),
      ]);

      // Normalize primary .ino to match directory name ('sketch.ino') required by Arduino CLI
      const primaryIno = req.files.find((f) => f.name.endsWith('.ino'))!;
      const writtenFiles: SketchFile[] = req.files.map((f) =>
        f === primaryIno && f.name !== 'sketch.ino'
          ? { name: 'sketch.ino', content: f.content }
          : f
      );

      await Promise.all(
        writtenFiles.map((file) =>
          fs.writeFile(path.join(sketchDir, file.name), file.content, 'utf-8')
        )
      );

      const cliBin = await resolveArduinoCliBinary();
      const args = [
        'compile',
        '--fqbn',
        req.fqbn,
        '--format',
        'json',
        '--no-color',
        '--jobs',
        '2',
        '--libraries',
        sandboxLibsDir,
        '--build-path',
        buildDir,
        '--output-dir',
        outDir,
        sketchDir,
      ];

      const proc = await runProcessWithTimeout(
        cliBin,
        args,
        jobDir,
        COMPILE_TIMEOUT_MS
      );
      const durationMs = Date.now() - start;

      if (proc.spawnError) {
        return {
          ok: false,
          fqbn: req.fqbn,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: `Failed to launch arduino-cli (${proc.spawnError}). Ensure arduino-cli and arduino:avr core are installed on the server.`,
            },
          ],
          stdout: proc.stdout,
          stderr: proc.stderr || proc.spawnError,
          durationMs,
          missingCore: true,
        };
      }

      if (proc.timedOut) {
        return {
          ok: false,
          fqbn: req.fqbn,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: `Compilation timed out after ${COMPILE_TIMEOUT_MS / 1000}s.`,
            },
          ],
          stdout: proc.stdout,
          stderr: proc.stderr,
          durationMs,
        };
      }

      let parsedJson: ArduinoCliJsonOutput | null = null;
      try {
        parsedJson = JSON.parse(proc.stdout) as ArduinoCliJsonOutput;
      } catch {
        parsedJson = null;
      }

      const compilerOut = parsedJson?.compiler_out ?? proc.stdout;
      const compilerErr = parsedJson?.compiler_err ?? proc.stderr;
      const combinedErr = [compilerErr, parsedJson?.error].filter(Boolean).join('\n');
      const missingCore =
        /platform\s+['"]?arduino:avr['"]?\s+not found|unknown fqbn|core not installed/i.test(
          combinedErr
        );

      const diagnostics: CompilerDiagnostic[] = parseCompilerDiagnostics(
        combinedErr,
        primaryIno.name
      );

      if (proc.code !== 0) {
        if (diagnostics.length === 0 && combinedErr.trim()) {
          diagnostics.push({
            file: primaryIno.name,
            line: 1,
            column: 1,
            severity: 'error',
            message: combinedErr.trim().split(/\r?\n/)[0] || 'Compilation failed.',
            raw: combinedErr.trim(),
          });
        }
        return {
          ok: false,
          fqbn: req.fqbn,
          hex: null,
          diagnostics,
          stdout: compilerOut,
          stderr: combinedErr,
          durationMs,
          missingCore,
        };
      }

      const hexPath = path.join(outDir, 'sketch.ino.hex');
      if (!(await fileExists(hexPath))) {
        return {
          ok: false,
          fqbn: req.fqbn,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: 'Compilation finished without producing a .hex firmware artifact.',
            },
          ],
          stdout: compilerOut,
          stderr: combinedErr,
          durationMs,
        };
      }

      const hex = await fs.readFile(hexPath, 'utf-8');
      const sections = parsedJson?.builder_result?.executable_sections_size ?? [];
      const textSection = sections.find((s) => s.name === 'text');
      const dataSection = sections.find((s) => s.name === 'data');

      const result: CompileSketchResult = {
        ok: true,
        fqbn: req.fqbn,
        hex,
        diagnostics,
        stdout: compilerOut,
        stderr: combinedErr,
        durationMs,
        cached: false,
        flashBytesUsed: textSection?.size,
        flashBytesMax: textSection?.max_size,
        sramBytesUsed: dataSection?.size,
        sramBytesMax: dataSection?.max_size,
      };
      this.setCache(cacheKey, result);
      return result;
    } finally {
      this.releaseSlot();
      await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

export const defaultArduinoCompiler = new ArduinoCliCompiler();
