import type { FirmwareArtifact, ToolchainId } from '../../core/types';

export type DiagnosticSeverity = 'error' | 'warning' | 'note';

export interface CompilerDiagnostic {
  file: string;
  line: number;
  column: number;
  severity: DiagnosticSeverity;
  message: string;
  raw?: string;
}

export interface CompileSketchResult {
  ok: boolean;
  fqbn: string;
  boardId?: string;
  toolchainId?: ToolchainId;
  artifact?: FirmwareArtifact | null;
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

const GCC_DIAGNOSTIC_RE =
  /^(?:[A-Za-z]:)?.*?([^\\/:]+\.(?:ino|cpp|c|hpp|h)):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/i;

/**
 * Parses GCC / arduino-cli stderr diagnostics into structured file/line/column markers.
 */
export function parseCompilerDiagnostics(
  stderrText: string,
  defaultFile = 'sketch.ino'
): CompilerDiagnostic[] {
  const diagnostics: CompilerDiagnostic[] = [];
  const seen = new Set<string>();

  for (const rawLine of stderrText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const match = line.match(GCC_DIAGNOSTIC_RE);
    if (!match) continue;

    const [, file, lineStr, colStr, rawSev, message] = match;
    const sevLower = rawSev.toLowerCase();
    const severity: DiagnosticSeverity =
      sevLower === 'warning' ? 'warning' : sevLower === 'note' ? 'note' : 'error';
    const lineNum = Math.max(1, Number.parseInt(lineStr, 10) || 1);
    const colNum = Math.max(1, Number.parseInt(colStr ?? '1', 10) || 1);
    const cleanFile = file || defaultFile;

    const dedupeKey = `${cleanFile}:${lineNum}:${colNum}:${severity}:${message}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    diagnostics.push({
      file: cleanFile,
      line: lineNum,
      column: colNum,
      severity,
      message: message.trim(),
      raw: line,
    });
  }

  return diagnostics;
}
