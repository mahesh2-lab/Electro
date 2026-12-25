import 'server-only';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import '../../boards';
import {
  firmwareToolchainRegistry,
  ToolchainValidationError,
  validateFirmwareCompilationRequest,
  type FirmwareCompilationRequest,
  type FirmwareCompilationResult,
  type FirmwareToolchain,
} from '../../core/FirmwareToolchainRegistry';
import { microcontrollerRegistry } from '../../core/MicrocontrollerRegistry';
import type {
  BoardDefinition,
  FirmwareArtifact,
  FirmwareFormat,
  ToolchainId,
  ToolchainTargetDefinition,
} from '../../core/types';
import { hashFirmwareInputs, type SketchFile } from '../sketch';
import { BUNDLED_ARDUINO_LIBRARY_NAMES } from '../libraries';
import {
  parseCompilerDiagnostics,
  type CompileSketchResult,
  type CompilerDiagnostic,
} from './CompilerDiagnostics';

export interface CompilationRequest {
  fqbn: string;
  boardId?: string;
  toolchainId?: ToolchainId;
  files: SketchFile[];
  libraries?: string[];
}

const ALLOWED_TARGETS_BY_TOOLCHAIN: Readonly<Record<string, ReadonlySet<string>>> = {
  'arduino-cli-avr': new Set([
    'arduino:avr:uno',
    'arduino:avr:nano',
    'arduino:avr:pro:cpu=16MHzatmega328',
    'arduino:avr:pro:cpu=8MHzatmega328',
  ]),
  'arduino-cli-rp2040': new Set(['rp2040:rp2040:rpipico']),
  'arduino-cli-esp32': new Set(['esp32:esp32:esp32']),
};

const MAX_ARTIFACT_BYTES = 4 * 1024 * 1024;
const COMPILE_TIMEOUT_MS: Partial<Record<ToolchainId, number>> = {
  'arduino-cli-rp2040': 300_000,
  'arduino-cli-esp32': 300_000,
};
const MAX_CONCURRENT_COMPILES = 2;
const MAX_QUEUED_COMPILES = 10;
const CACHE_MAX_ENTRIES = 64;

export class CompilationValidationError extends ToolchainValidationError {
  constructor(message: string, statusCode = 400) {
    super(message, statusCode);
    this.name = 'CompilationValidationError';
  }
}

export function validateCompilationRequest(raw: unknown): CompilationRequest {
  const { board, target, files, libraries } = validateFirmwareCompilationRequest(raw);
  const allowed = ALLOWED_TARGETS_BY_TOOLCHAIN[target.id];
  if (!allowed || !allowed.has(target.targetId)) {
    throw new CompilationValidationError(
      `Unsupported target "${target.targetId}" for toolchain "${target.id}".`
    );
  }
  return {
    fqbn: target.targetId,
    boardId: board.id,
    toolchainId: target.id,
    files,
    libraries,
  };
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function findEsp32MergedBinary(...roots: string[]): Promise<string | null> {
  const matches: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    await Promise.all(entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(entryPath);
      } else if (/\.merged\.bin$/i.test(entry.name)) {
        matches.push(entryPath);
      }
    }));
  };
  await Promise.all(roots.map(visit));
  return matches.sort((a, b) => {
    const aPreferred = /sketch\.ino\.merged\.bin$/i.test(a) ? 0 : 1;
    const bPreferred = /sketch\.ino\.merged\.bin$/i.test(b) ? 0 : 1;
    return aPreferred - bPreferred;
  })[0] ?? null;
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
      path.join(
        process.env.LOCALAPPDATA ?? '',
        'Programs',
        'Arduino CLI',
        'arduino-cli.exe'
      ),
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
  // Keep the CLI on the same project-local package cache used by integration
  // tests and local core installs. Without these paths, a child process starts
  // with an empty sandboxed home, attempts network setup, and eventually
  // reports a misleading sketch compilation timeout.
  // The toolchain is installed on the host, outside the Next.js bundle.
  const cacheDir = path.resolve(/* turbopackIgnore: true */ '.mcu-toolchain-cache');
  env.ARDUINO_DIRECTORIES_DATA = process.env.ARDUINO_DIRECTORIES_DATA ?? cacheDir;
  env.ARDUINO_DIRECTORIES_USER = process.env.ARDUINO_DIRECTORIES_USER
    ?? path.join(cacheDir, 'user');
  return env;
}

function scrubServerPaths(text: string, jobDir: string): string {
  if (!text) return text;
  const escaped = jobDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(escaped, 'gi'), '<workspace>');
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
): Promise<{
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  spawnError?: string;
}> {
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

function expectedOutputFile(format: FirmwareFormat): string {
  switch (format) {
    case 'intel-hex':
      return 'sketch.ino.hex';
    case 'uf2':
      return 'sketch.ino.uf2';
    case 'elf':
      return 'sketch.ino.elf';
    case 'bin':
      return 'sketch.ino.bin';
  }
}

function validateCompiledBinaryFormat(
  format: FirmwareFormat,
  bytes: Buffer
): void {
  if (bytes.byteLength > MAX_ARTIFACT_BYTES) {
    throw new CompilationValidationError(
      `Compiled firmware (${bytes.byteLength} bytes) exceeds ${MAX_ARTIFACT_BYTES} byte limit.`,
      413
    );
  }
  if (format === 'uf2') {
    if (
      bytes.byteLength < 512 ||
      bytes.readUInt32LE(0) !== 0x0a324655 ||
      bytes.readUInt32LE(4) !== 0x9e5d5157
    ) {
      throw new Error('Produced .uf2 file failed UF2 magic header validation.');
    }
  } else if (format === 'elf') {
    if (
      bytes.byteLength < 52 ||
      bytes[0] !== 0x7f ||
      bytes[1] !== 0x45 ||
      bytes[2] !== 0x4c ||
      bytes[3] !== 0x46
    ) {
      throw new Error('Produced .elf file failed ELF header validation.');
    }
  }
}

/**
 * Native Arduino CLI execution with a shared queue and cache.
 * The job directory does not restrict filesystem reads. Compile untrusted
 * source only inside the isolated compiler job container.
 */
export class ArduinoCliCompiler implements FirmwareToolchain {
  readonly id: ToolchainId;
  readonly displayName: string;
  private readonly defaultOutputFormat: FirmwareFormat;

  private activeCount = 0;
  private readonly waitQueue: Array<() => void> = [];
  private readonly cache = new Map<string, FirmwareCompilationResult>();

  constructor(
    options: {
      id?: ToolchainId;
      displayName?: string;
      defaultOutputFormat?: FirmwareFormat;
    } = {}
  ) {
    this.id = options.id ?? 'arduino-cli-avr';
    this.displayName = options.displayName ?? 'Arduino CLI';
    this.defaultOutputFormat = options.defaultOutputFormat ?? 'intel-hex';
  }

  supportsTarget(
    board: BoardDefinition,
    toolchain: ToolchainTargetDefinition
  ): boolean {
    if (toolchain.id !== this.id) return false;
    const allowed = ALLOWED_TARGETS_BY_TOOLCHAIN[this.id];
    if (!allowed || !allowed.has(toolchain.targetId)) return false;
    return board.supportedFirmwareFormats.includes(toolchain.outputFormat);
  }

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

  private setCache(key: string, value: FirmwareCompilationResult): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  async compile(req: CompilationRequest): Promise<CompileSketchResult>;
  async compile(req: FirmwareCompilationRequest): Promise<FirmwareCompilationResult>;
  async compile(
    req: CompilationRequest | FirmwareCompilationRequest
  ): Promise<CompileSketchResult & FirmwareCompilationResult> {
    const fqbn = 'targetId' in req ? req.targetId : req.fqbn;
    const board =
      (req.boardId
        ? microcontrollerRegistry.getBoard(req.boardId)
        : undefined) ?? microcontrollerRegistry.getBoardByFqbn(fqbn);
    const boardId = board?.id ?? req.boardId ?? 'arduino-uno';
    const toolchainDef =
      board?.toolchains.find(
        (t) => t.id === (req.toolchainId ?? this.id) || t.targetId === fqbn
      ) ?? board?.toolchains[0];
    const toolchainId: ToolchainId = toolchainDef?.id ?? this.id;
    const outputFormat: FirmwareFormat =
      toolchainDef?.outputFormat ?? this.defaultOutputFormat;
    const compileTimeoutMs = COMPILE_TIMEOUT_MS[toolchainId] ?? 90_000;

    const allowed = ALLOWED_TARGETS_BY_TOOLCHAIN[toolchainId];
    if (!allowed || !allowed.has(fqbn)) {
      throw new CompilationValidationError(
        `Unsupported target "${fqbn}" for toolchain "${toolchainId}".`
      );
    }

    const libraries = req.libraries ?? [];
    const cacheKey = hashFirmwareInputs(req.files, boardId, toolchainId, fqbn, outputFormat, libraries);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true, durationMs: 0 };
    }

    await this.acquireSlot();
    const start = Date.now();
    const jobDir = path.join(os.tmpdir(), `cirkit-mcu-${randomUUID()}`);
    const sketchDir = path.join(jobDir, 'sketch');
    const buildDir = path.join(jobDir, 'build');
    const outDir = path.join(jobDir, 'out');
    const sandboxLibsDir = path.join(jobDir, 'libs');
    const cliConfigPath = path.join(jobDir, 'arduino-cli.yaml');

    try {
      await Promise.all([
        fs.mkdir(sketchDir, { recursive: true }),
        fs.mkdir(buildDir, { recursive: true }),
        fs.mkdir(outDir, { recursive: true }),
        fs.mkdir(sandboxLibsDir, { recursive: true }),
        fs.mkdir(path.join(jobDir, 'downloads'), { recursive: true }),
      ]);

      await fs.writeFile(
        cliConfigPath,
        `directories:\n  user: ${JSON.stringify(jobDir)}\n  downloads: ${JSON.stringify(path.join(jobDir, 'downloads'))}\n`,
        'utf-8'
      );

      const primaryIno = req.files.find((f) => f.name.endsWith('.ino')) ?? req.files[0];
      const writtenFiles: SketchFile[] = req.files.map((f) =>
        f === primaryIno && primaryIno.name.endsWith('.ino') && f.name !== 'sketch.ino'
          ? { name: 'sketch.ino', content: f.content }
          : f
      );

      await Promise.all(
        writtenFiles.map((file) =>
          fs.writeFile(path.join(sketchDir, file.name), file.content, 'utf-8')
        )
      );

      const cliBin = await resolveArduinoCliBinary();
      for (const library of libraries) {
        if (BUNDLED_ARDUINO_LIBRARY_NAMES.has(library.toLowerCase())) continue;
        const install = await runProcessWithTimeout(
          cliBin,
          ['--config-file', cliConfigPath, 'lib', 'install', library],
          jobDir,
          compileTimeoutMs
        );
        if (install.code !== 0 || install.timedOut || install.spawnError) {
          return {
            ok: false,
            boardId,
            toolchainId,
            fqbn,
            artifact: null,
            hex: null,
            diagnostics: [{
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: `Could not install Arduino library "${library}". ${scrubServerPaths(install.stderr || install.stdout || install.spawnError || 'Library installation failed.', jobDir).trim()}`,
            }],
            stdout: scrubServerPaths(install.stdout, jobDir),
            stderr: scrubServerPaths(install.stderr, jobDir),
            durationMs: Date.now() - start,
          };
        }
      }
      const args = [
        '--config-file',
        cliConfigPath,
        'compile',
        '--fqbn',
        fqbn,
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
        compileTimeoutMs
      );
      const durationMs = Date.now() - start;

      if (proc.spawnError) {
        return {
          ok: false,
          boardId,
          toolchainId,
          fqbn,
          artifact: null,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: `Failed to launch arduino-cli (${proc.spawnError}). Ensure arduino-cli and required board core are installed on the server.`,
            },
          ],
          stdout: scrubServerPaths(proc.stdout, jobDir),
          stderr: scrubServerPaths(proc.stderr || proc.spawnError, jobDir),
          durationMs,
          missingCore: true,
        };
      }

      if (proc.timedOut) {
        return {
          ok: false,
          boardId,
          toolchainId,
          fqbn,
          artifact: null,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: `Compilation timed out after ${compileTimeoutMs / 1000}s.`,
            },
          ],
          stdout: scrubServerPaths(proc.stdout, jobDir),
          stderr: scrubServerPaths(proc.stderr, jobDir),
          durationMs,
        };
      }

      let parsedJson: ArduinoCliJsonOutput | null = null;
      try {
        parsedJson = JSON.parse(proc.stdout) as ArduinoCliJsonOutput;
      } catch {
        parsedJson = null;
      }

      const compilerOut = scrubServerPaths(
        parsedJson?.compiler_out ?? proc.stdout,
        jobDir
      );
      const compilerErr = scrubServerPaths(
        parsedJson?.compiler_err ?? proc.stderr,
        jobDir
      );
      const combinedErr = [
        compilerErr,
        parsedJson?.error ? scrubServerPaths(parsedJson.error, jobDir) : '',
      ]
        .filter(Boolean)
        .join('\n');

      const missingCore =
        /platform\s+['"]?[^'"]+['"]?\s+not found|unknown fqbn|core not installed/i.test(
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
            message:
              combinedErr.trim().split(/\r?\n/)[0] || 'Compilation failed.',
            raw: combinedErr.trim(),
          });
        }
        return {
          ok: false,
          boardId,
          toolchainId,
          fqbn,
          artifact: null,
          hex: null,
          diagnostics,
          stdout: compilerOut,
          stderr: combinedErr,
          durationMs,
          missingCore,
        };
      }

      const outFileName = expectedOutputFile(outputFormat);
      const mergedEsp32Image = boardId === 'esp32-devkit-v1'
        ? await findEsp32MergedBinary(outDir, buildDir)
        : null;
      const artifactPath = mergedEsp32Image ?? path.join(outDir, outFileName);
      if (!(await fileExists(artifactPath))) {
        return {
          ok: false,
          boardId,
          toolchainId,
          fqbn,
          artifact: null,
          hex: null,
          diagnostics: [
            {
              file: primaryIno.name,
              line: 1,
              column: 1,
              severity: 'error',
              message: boardId === 'esp32-devkit-v1'
                ? 'Compilation finished without an ESP32 merged flash image (.merged.bin). Update/install the Espressif Arduino ESP32 core so it can package the bootloader, partition table, and sketch for the simulator.'
                : `Compilation finished without producing "${outFileName}".`,
            },
          ],
          stdout: compilerOut,
          stderr: combinedErr,
          durationMs,
        };
      }

      let payload: string;
      let encoding: 'utf-8' | 'base64';
      let hex: string | null = null;

      if (outputFormat === 'intel-hex') {
        const text = await fs.readFile(/* turbopackIgnore: true */ artifactPath, 'utf-8');
        if (Buffer.byteLength(text, 'utf-8') > MAX_ARTIFACT_BYTES) {
          throw new CompilationValidationError(
            `Compiled firmware exceeds ${MAX_ARTIFACT_BYTES} byte limit.`,
            413
          );
        }
        payload = text;
        encoding = 'utf-8';
        hex = text;
      } else {
        const bin = await fs.readFile(/* turbopackIgnore: true */ artifactPath);
        validateCompiledBinaryFormat(outputFormat, bin);
        payload = bin.toString('base64');
        encoding = 'base64';
      }

      const sections =
        parsedJson?.builder_result?.executable_sections_size ?? [];
      const textSection = sections.find(
        (s) => s.name === 'text' || s.name === 'flash'
      );
      const dataSection = sections.find(
        (s) => s.name === 'data' || s.name === 'ram'
      );

      const artifact: FirmwareArtifact = {
        format: outputFormat,
        boardId,
        toolchainId,
        target: fqbn,
        payload,
        encoding,
        metadata: {
          hash: cacheKey,
          flashBytesUsed: textSection?.size,
          flashBytesMax: textSection?.max_size,
          sramBytesUsed: dataSection?.size,
          sramBytesMax: dataSection?.max_size,
          compiledAt: new Date().toISOString(),
        },
      };

      const result: CompileSketchResult & FirmwareCompilationResult = {
        ok: true,
        boardId,
        toolchainId,
        fqbn,
        artifact,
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
      await fs
        .rm(jobDir, { recursive: true, force: true })
        .catch(() => undefined);
    }
  }
}

export const defaultArduinoCompiler = new ArduinoCliCompiler({
  id: 'arduino-cli-avr',
  displayName: 'Arduino CLI (AVR)',
  defaultOutputFormat: 'intel-hex',
});

export const defaultRp2040ArduinoCompiler = new ArduinoCliCompiler({
  id: 'arduino-cli-rp2040',
  displayName: 'Arduino CLI (RP2040)',
  defaultOutputFormat: 'uf2',
});

export const defaultEsp32ArduinoCompiler = new ArduinoCliCompiler({
  id: 'arduino-cli-esp32',
  displayName: 'Arduino CLI (ESP32)',
  defaultOutputFormat: 'bin',
});

firmwareToolchainRegistry.registerToolchain(defaultArduinoCompiler);
firmwareToolchainRegistry.registerToolchain(defaultRp2040ArduinoCompiler);
firmwareToolchainRegistry.registerToolchain(defaultEsp32ArduinoCompiler);
