import { createDefaultSketchFiles } from './examples';
import type { PlacedPart } from '../../../types/circuit';
import type { BoardDefinition, FirmwareArtifact } from '../core/types';

export interface SketchFile {
  name: string;
  content: string;
}

export * from './examples';

export const SKETCH_FILES_PROP = 'sketchFiles';
export const SKETCH_ACTIVE_FILE_PROP = 'activeFile';
export const TOOLCHAIN_ID_PROP = 'toolchainId';
export const COMPILED_ARTIFACT_PROP = 'compiledArtifact';
export const COMPILED_HEX_PROP = 'compiledHex';
export const COMPILED_HASH_PROP = 'compiledHash';

const VALID_FILENAME_RE = /^[a-zA-Z0-9_.-]+\.(ino|h|hpp|c|cpp)$/;

export function isValidSketchFileName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 64 &&
    !name.includes('..') &&
    VALID_FILENAME_RE.test(name)
  );
}

export function parseSketchFilesFromPart(
  part: PlacedPart | undefined,
  boardId?: string
): SketchFile[] {
  const effectiveBoardId = boardId ?? part?.deviceId;
  const raw = part?.properties?.[SKETCH_FILES_PROP];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean: SketchFile[] = [];
        const seen = new Set<string>();
        for (const item of parsed) {
          if (!item || typeof item !== 'object' ||
              !('name' in item) || typeof item.name !== 'string' ||
              !('content' in item) || typeof item.content !== 'string') continue;
          const name = item.name.trim();
          if (!isValidSketchFileName(name) || seen.has(name)) continue;
          seen.add(name);
          clean.push({ name, content: item.content });
        }
        if (clean.length > 0) {
          if (!clean.some((f) => f.name.endsWith('.ino'))) {
            clean.unshift(createDefaultSketchFiles(effectiveBoardId)[0]);
          }
          return clean;
        }
      }
    } catch {
      // fallback to default sketch
    }
  }
  return createDefaultSketchFiles(effectiveBoardId);
}

export function serializeSketchFiles(files: readonly SketchFile[]): string {
  return JSON.stringify(files);
}

export function serializeFirmwareArtifact(artifact: FirmwareArtifact): string {
  return JSON.stringify(artifact);
}

export function parseCompiledArtifactFromPart(
  part: PlacedPart | undefined,
  board?: BoardDefinition
): FirmwareArtifact | null {
  if (!part) return null;
  const raw = part.properties?.[COMPILED_ARTIFACT_PROP];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const a = parsed as Partial<FirmwareArtifact>;
        if (
          typeof a.format === 'string' &&
          typeof a.payload === 'string' &&
          typeof a.boardId === 'string' &&
          typeof a.toolchainId === 'string' &&
          (a.encoding === 'utf-8' || a.encoding === 'base64')
        ) {
          return a as FirmwareArtifact;
        }
      }
    } catch {
      // fall through to legacy compiledHex
    }
  }

  const hex = part.properties?.[COMPILED_HEX_PROP];
  if (typeof hex === 'string' && hex.trim().length > 0) {
    const hash =
      typeof part.properties?.[COMPILED_HASH_PROP] === 'string'
        ? part.properties[COMPILED_HASH_PROP]
        : undefined;
    return {
      format: 'intel-hex',
      boardId: board?.id ?? 'arduino-uno',
      toolchainId: board?.toolchains[0]?.id ?? 'arduino-cli-avr',
      target: board?.fqbn ?? 'arduino:avr:uno',
      payload: hex,
      encoding: 'utf-8',
      ...(hash ? { metadata: { hash } } : {}),
    };
  }

  return null;
}

export function hashSketchFiles(files: readonly SketchFile[], fqbn = 'arduino:avr:uno'): string {
  let h = 2166136261;
  const input = `${fqbn}\n${files.map((f) => `${f.name}\0${f.content}`).join('\0\0')}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function hashFirmwareInputs(
  files: readonly SketchFile[], boardId: string, toolchainId: string,
  target: string, format: string, libraries: readonly string[]
): string {
  return hashSketchFiles(files, `${boardId}:${toolchainId}:${target}:${format}:${libraries.join('|')}`);
}
