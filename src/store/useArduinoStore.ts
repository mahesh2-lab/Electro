import { create } from 'zustand';
import '../simulation/microcontrollers/boards';
import type { McuTelemetryUpdate, SimulationScheduler } from '../simulation/core/SimulationScheduler';
import type { RuntimeLogEntry } from '../simulation/diagnostics/SimulationDiagnostics';
import type {
  CompileSketchResult,
  CompilerDiagnostic,
} from '../simulation/microcontrollers/arduino/compiler/CompilerDiagnostics';
import {
  COMPILED_ARTIFACT_PROP,
  COMPILED_HASH_PROP,
  hashFirmwareInputs,
  SKETCH_ACTIVE_FILE_PROP,
  SKETCH_FILES_PROP,
  TOOLCHAIN_ID_PROP,
  getExamplesForBoard,
  hashSketchFiles,
  isValidSketchFileName,
  parseCompiledArtifactFromPart,
  parseSketchFilesFromPart,
  serializeFirmwareArtifact,
  serializeSketchFiles,
  type SketchFile,
} from '../simulation/microcontrollers/arduino/sketch';
import { microcontrollerRegistry } from '../simulation/microcontrollers/core/MicrocontrollerRegistry';
import type {
  BoardDefinition,
  FirmwareArtifact,
  ToolchainId,
  ToolchainTargetDefinition,
} from '../simulation/microcontrollers/core/types';
import type { PlacedPart } from '../types/circuit';
import { useCircuitStore } from './useCircuitStore';

export type ArduinoPanelTab = 'serial' | 'diagnostics';

export interface PartCompileState {
  compiling: boolean;
  compiledHash: string | null;
  artifact: FirmwareArtifact | null;
  hex: string | null;
  lastResult: CompileSketchResult | null;
  diagnostics: CompilerDiagnostic[];
  errorMessage: string | null;
}

export interface PartSerialState {
  output: string;
  baudRate: number;
  lineEnding: '\n' | '\r\n' | '';
}

const MAX_SERIAL_CHARS = 32_000;
const SKETCH_LIBRARIES_PROP = 'sketchLibraries';
const EMPTY_COMPILE_STATE: PartCompileState = {
  compiling: false,
  compiledHash: null,
  artifact: null,
  hex: null,
  lastResult: null,
  diagnostics: [],
  errorMessage: null,
};

let activeScheduler: SimulationScheduler | null = null;

export function registerActiveSimulationScheduler(
  scheduler: SimulationScheduler | null
): void {
  activeScheduler = scheduler;
}

function resolvePartBoardAndToolchain(part: PlacedPart | undefined): {
  board?: BoardDefinition;
  toolchain?: ToolchainTargetDefinition;
} {
  if (!part) return {};
  const board = microcontrollerRegistry.getBoardByDeviceId(part.deviceId);
  if (!board) return {};
  const savedToolchain = part.properties?.[TOOLCHAIN_ID_PROP];
  const toolchain =
    (typeof savedToolchain === 'string'
      ? board.toolchains.find((t) => t.id === savedToolchain)
      : undefined) ?? board.toolchains[0];
  return { board, toolchain };
}

const compiling = new Map<string, { hash: string; promise: Promise<boolean> }>();

function firmwareKey(partId: string) {
  return 'cirkit:firmware:' + partId;
}

export interface ArduinoStoreState {
  panelOpen: boolean;
  panelHeight: number;
  activePartId: string | null;
  activeRightTab: ArduinoPanelTab;
  isSimPaused: boolean;
  compileByPart: Record<string, PartCompileState>;
  serialByPart: Record<string, PartSerialState>;
  telemetryByPart: Record<string, McuTelemetryUpdate>;
  runtimeLogs: RuntimeLogEntry[];

  openPanel: (partId?: string, tab?: ArduinoPanelTab) => void;
  closePanel: () => void;
  togglePanel: () => void;
  setPanelHeight: (height: number) => void;
  setActivePartId: (partId: string | null) => void;
  setActiveRightTab: (tab: ArduinoPanelTab) => void;
  setIsSimPaused: (paused: boolean) => void;

  getSketchFiles: (partId: string) => SketchFile[];
  getSketchLibraries: (partId: string) => string[];
  addSketchLibrary: (partId: string, library: string) => boolean;
  removeSketchLibrary: (partId: string, library: string) => void;
  getActiveFileName: (partId: string) => string;
  setActiveFileName: (partId: string, fileName: string) => void;
  getSelectedToolchainId: (partId: string) => ToolchainId | undefined;
  setSelectedToolchainId: (partId: string, toolchainId: ToolchainId) => void;
  updateFileContent: (partId: string, fileName: string, content: string) => void;
  addSketchFile: (partId: string, fileName: string, initialContent?: string) => boolean;
  removeSketchFile: (partId: string, fileName: string) => void;
  applySketchExample: (partId: string, exampleId: string) => void;

  compileSketch: (partId: string) => Promise<boolean>;
  ensureCompiledForParts: (parts: readonly PlacedPart[]) => Promise<boolean>;
  getCachedArtifactForPart: (part: PlacedPart) => {
    artifact: FirmwareArtifact | null;
    hash: string | null;
  };
  getCachedFirmwareForPart: (part: PlacedPart) => { hex: string | null; hash: string | null };

  pauseMcuSimulation: () => Promise<void>;
  resumeMcuSimulation: () => Promise<void>;
  resetMcuSimulation: (partId?: string) => Promise<void>;
  stepMcuSimulation: (partId?: string) => Promise<void>;

  appendSerialOutput: (partId: string, chunk: string) => void;
  sendSerialInput: (partId: string, text: string) => void;
  setSerialBaudRate: (partId: string, baud: number) => void;
  setSerialLineEnding: (partId: string, ending: '\n' | '\r\n' | '') => void;
  clearSerialOutput: (partId: string) => void;

  applyTelemetryUpdates: (updates: McuTelemetryUpdate[]) => void;
  appendRuntimeLog: (entry: RuntimeLogEntry) => void;
  resetRuntimeState: () => void;
}

function findPart(partId: string): PlacedPart | undefined {
  return useCircuitStore.getState().parts.find((p) => p.id === partId);
}

export const useArduinoStore = create<ArduinoStoreState>((set, get) => ({
  panelOpen: false,
  panelHeight: 320,
  activePartId: null,
  activeRightTab: 'serial',
  isSimPaused: false,
  compileByPart: {},
  serialByPart: {},
  telemetryByPart: {},
  runtimeLogs: [],

  openPanel: (partId, tab) =>
    set((s) => ({
      panelOpen: true,
      activePartId: partId ?? s.activePartId,
      activeRightTab: tab ?? s.activeRightTab,
    })),

  closePanel: () => set({ panelOpen: false }),

  togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),

  setPanelHeight: (height) =>
    set({ panelHeight: Math.max(220, Math.min(620, height)) }),

  setActivePartId: (activePartId) => set({ activePartId }),

  setActiveRightTab: (activeRightTab) => set({ activeRightTab }),

  setIsSimPaused: (isSimPaused) => set({ isSimPaused }),

  getSketchFiles: (partId) => {
    const part = findPart(partId);
    const { board } = resolvePartBoardAndToolchain(part);
    return parseSketchFilesFromPart(part, board?.id);
  },

  getSketchLibraries: (partId) => {
    const value = findPart(partId)?.properties?.[SKETCH_LIBRARIES_PROP];
    if (typeof value !== 'string') return [];
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed)
        ? parsed.filter((name): name is string => typeof name === 'string')
        : [];
    } catch {
      return [];
    }
  },

  addSketchLibrary: (partId, rawLibrary) => {
    const library = rawLibrary.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}$/.test(library)) return false;
    const libraries = get().getSketchLibraries(partId);
    if (libraries.length >= 10 || libraries.some((name) => name.toLowerCase() === library.toLowerCase())) return false;
    useCircuitStore.getState().updatePartProperty(
      partId,
      SKETCH_LIBRARIES_PROP,
      JSON.stringify([...libraries, library]),
      false
    );
    return true;
  },

  removeSketchLibrary: (partId, library) => {
    const libraries = get().getSketchLibraries(partId);
    const next = libraries.filter((name) => name !== library);
    if (next.length !== libraries.length) {
      useCircuitStore.getState().updatePartProperty(
        partId,
        SKETCH_LIBRARIES_PROP,
        JSON.stringify(next),
        false
      );
    }
  },

  getActiveFileName: (partId) => {
    const part = findPart(partId);
    const { board } = resolvePartBoardAndToolchain(part);
    const files = parseSketchFilesFromPart(part, board?.id);
    const saved = part?.properties?.[SKETCH_ACTIVE_FILE_PROP];
    if (typeof saved === 'string' && files.some((f) => f.name === saved)) {
      return saved;
    }
    return files[0]?.name ?? 'sketch.ino';
  },

  setActiveFileName: (partId, fileName) => {
    useCircuitStore
      .getState()
      .updatePartProperty(partId, SKETCH_ACTIVE_FILE_PROP, fileName, false);
  },

  getSelectedToolchainId: (partId) => {
    const { toolchain } = resolvePartBoardAndToolchain(findPart(partId));
    return toolchain?.id;
  },

  setSelectedToolchainId: (partId, toolchainId) => {
    useCircuitStore
      .getState()
      .updatePartProperty(partId, TOOLCHAIN_ID_PROP, toolchainId, false);
  },

  updateFileContent: (partId, fileName, content) => {
    const files = get().getSketchFiles(partId);
    const nextFiles = files.map((f) =>
      f.name === fileName ? { ...f, content } : f
    );
    useCircuitStore
      .getState()
      .updatePartProperty(
        partId,
        SKETCH_FILES_PROP,
        serializeSketchFiles(nextFiles),
        false
      );
  },

  addSketchFile: (partId, rawName, initialContent = '') => {
    const fileName = rawName.trim();
    if (!isValidSketchFileName(fileName)) return false;
    const files = get().getSketchFiles(partId);
    if (files.some((f) => f.name === fileName)) return false;

    const nextFiles = [...files, { name: fileName, content: initialContent }];
    const store = useCircuitStore.getState();
    store.updatePartProperty(
      partId,
      SKETCH_FILES_PROP,
      serializeSketchFiles(nextFiles),
      false
    );
    store.updatePartProperty(partId, SKETCH_ACTIVE_FILE_PROP, fileName, false);
    return true;
  },

  removeSketchFile: (partId, fileName) => {
    if (fileName.endsWith('.ino')) return;
    const files = get().getSketchFiles(partId);
    const nextFiles = files.filter((f) => f.name !== fileName);
    if (nextFiles.length === files.length || nextFiles.length === 0) return;
    const store = useCircuitStore.getState();
    store.updatePartProperty(
      partId,
      SKETCH_FILES_PROP,
      serializeSketchFiles(nextFiles),
      false
    );
    if (get().getActiveFileName(partId) === fileName) {
      store.updatePartProperty(
        partId,
        SKETCH_ACTIVE_FILE_PROP,
        nextFiles[0].name,
        false
      );
    }
  },

  applySketchExample: (partId, exampleId) => {
    const { board } = resolvePartBoardAndToolchain(findPart(partId));
    const example = getExamplesForBoard(board?.id).find(
      (e) => e.id === exampleId
    );
    if (!example) return;
    const store = useCircuitStore.getState();
    store.updatePartProperty(
      partId,
      SKETCH_FILES_PROP,
      serializeSketchFiles(example.files),
      false
    );
    store.updatePartProperty(
      partId,
      SKETCH_ACTIVE_FILE_PROP,
      example.files[0].name,
      false
    );
  },

  compileSketch: async (partId) => {
    const part = findPart(partId);
    if (!part) return false;
    const { board, toolchain } = resolvePartBoardAndToolchain(part);
    if (!board || !toolchain) return false;

    const files = parseSketchFilesFromPart(part, board.id);
    const libraries = get().getSketchLibraries(partId);
    const sketchHash = hashFirmwareInputs(files, board.id, toolchain.id, toolchain.targetId, toolchain.outputFormat, libraries);
    const pending = compiling.get(partId);
    if (pending?.hash === sketchHash) return pending.promise;

    const isCurrent = () => {
      const latest = findPart(partId);
      const target = resolvePartBoardAndToolchain(latest);
      return compiling.get(partId)?.promise === promise && latest?.deviceId === part.deviceId &&
        target.toolchain?.id === toolchain.id &&
        hashFirmwareInputs(parseSketchFilesFromPart(latest, board.id), board.id, toolchain.id,
          toolchain.targetId, toolchain.outputFormat, get().getSketchLibraries(partId)) === sketchHash;
    };
    const promise: Promise<boolean> = Promise.resolve().then(async () => {

      set((s) => ({
        compileByPart: {
          ...s.compileByPart,
          [partId]: {
            ...(s.compileByPart[partId] ?? EMPTY_COMPILE_STATE),
            compiling: true,
            errorMessage: null,
          },
        },
      }));

      try {
        const res = await fetch('/api/mcu/compile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            boardId: board.id,
            toolchainId: toolchain.id,
            fqbn: toolchain.targetId,
            files,
            libraries,
          }),
        });

        const body = (await res.json().catch(() => null)) as
          | (CompileSketchResult & { error?: string })
          | null;

        if (!isCurrent()) return false;
        if (!res.ok || !body) {
          const message =
            body?.error ??
            `Compilation request failed (${res.status} ${res.statusText}).`;
          set((s) => ({
            compileByPart: {
              ...s.compileByPart,
              [partId]: {
                ...(s.compileByPart[partId] ?? EMPTY_COMPILE_STATE),
                compiling: false,
                errorMessage: message,
                diagnostics: [
                  {
                    file: files[0]?.name ?? 'sketch.ino',
                    line: 1,
                    column: 1,
                    severity: 'error',
                    message,
                  },
                ],
              },
            },
            activeRightTab: 'diagnostics',
          }));
          return false;
        }

        const artifact: FirmwareArtifact | null =
          body.artifact ??
          (body.hex
            ? {
                format: 'intel-hex',
                boardId: board.id,
                toolchainId: toolchain.id,
                target: toolchain.targetId,
                payload: body.hex,
                encoding: 'utf-8',
                metadata: {
                  hash: sketchHash,
                  flashBytesUsed: body.flashBytesUsed,
                  flashBytesMax: body.flashBytesMax,
                  sramBytesUsed: body.sramBytesUsed,
                  sramBytesMax: body.sramBytesMax,
                },
              }
            : null);

        if (!body.ok || !artifact) {
          set((s) => ({
            compileByPart: {
              ...s.compileByPart,
              [partId]: {
                compiling: false,
                compiledHash: null,
                artifact: null,
                hex: null,
                lastResult: body,
                diagnostics: body.diagnostics,
                errorMessage:
                  body.diagnostics[0]?.message ?? 'Firmware compilation failed.',
              },
            },
            activeRightTab: 'diagnostics',
          }));
          return false;
        }

        try {
          sessionStorage.setItem(firmwareKey(partId), serializeFirmwareArtifact(artifact));
        } catch {
          // Storage may be disabled or full. The in-memory result still works.
        }

        set((s) => ({
          compileByPart: {
            ...s.compileByPart,
            [partId]: {
              compiling: false,
              compiledHash: sketchHash,
              artifact,
              hex: artifact.format === 'intel-hex' ? artifact.payload : body.hex,
              lastResult: body,
              diagnostics: body.diagnostics,
              errorMessage: null,
            },
          },
        }));

        if (activeScheduler?.isRunning()) {
          await activeScheduler.reloadFirmware(partId, artifact, sketchHash);
        }

        return true;
      } catch (err) {
        if (!isCurrent()) return false;
        const message = err instanceof Error ? err.message : String(err);
        set((s) => ({
          compileByPart: {
            ...s.compileByPart,
            [partId]: {
              ...(s.compileByPart[partId] ?? EMPTY_COMPILE_STATE),
              compiling: false,
              errorMessage: message,
            },
          },
          activeRightTab: 'diagnostics',
        }));
        return false;
      }
    }).finally(() => {
      if (compiling.get(partId)?.promise !== promise) return;
      compiling.delete(partId);
      const entry = get().compileByPart[partId];
      if (entry?.compiling) {
        set(s => ({ compileByPart: { ...s.compileByPart, [partId]: { ...entry, compiling: false } } }));
      }
    });
    compiling.set(partId, { hash: sketchHash, promise });
    return promise;
  },

  ensureCompiledForParts: async (parts) => {
    for (const part of parts) {
      const { board, toolchain } = resolvePartBoardAndToolchain(part);
      if (!board || !toolchain) continue;

      const files = parseSketchFilesFromPart(part, board.id);
      const libraries = get().getSketchLibraries(part.id);
      const currentHash = hashFirmwareInputs(
        files, board.id, toolchain.id, toolchain.targetId, toolchain.outputFormat, libraries
      );
      const legacyHash = hashSketchFiles(files, board.fqbn);
      const cached = get().getCachedArtifactForPart(part);
      if (
        cached.artifact &&
        (cached.hash === currentHash || (libraries.length === 0 && cached.hash === legacyHash))
      ) {
        continue;
      }

      try {
        const saved = sessionStorage.getItem(firmwareKey(part.id));
        const artifact = saved && parseCompiledArtifactFromPart({
          ...part, properties: { [COMPILED_ARTIFACT_PROP]: saved },
        }, board);
        if (artifact && artifact.metadata?.hash === currentHash && artifact.boardId === board.id) {
          set(s => ({ compileByPart: {
            ...s.compileByPart,
            [part.id]: { ...EMPTY_COMPILE_STATE, artifact, compiledHash: currentHash,
              hex: artifact.format === 'intel-hex' ? artifact.payload : null },
          } }));
          continue;
        }
      } catch {
        // A cache miss simply requires compilation.
      }
      const ok = await get().compileSketch(part.id);
      if (!ok) {
        set({
          panelOpen: true,
          activePartId: part.id,
          activeRightTab: 'diagnostics',
        });
        return false;
      }
    }
    return true;
  },

  getCachedArtifactForPart: (part) => {
    const mem = get().compileByPart[part.id];
    if (mem?.artifact) {
      return { artifact: mem.artifact, hash: mem.compiledHash };
    }
    const { board } = resolvePartBoardAndToolchain(part);
    const propArtifact = parseCompiledArtifactFromPart(part, board);
    const propHash = part.properties[COMPILED_HASH_PROP];
    return {
      artifact: propArtifact,
      hash:
        propArtifact?.metadata?.hash ??
        (typeof propHash === 'string' ? propHash : null),
    };
  },

  getCachedFirmwareForPart: (part) => {
    const cached = get().getCachedArtifactForPart(part);
    const hex =
      cached.artifact?.format === 'intel-hex' ? cached.artifact.payload : null;
    return { hex, hash: cached.hash };
  },

  pauseMcuSimulation: async () => {
    await activeScheduler?.pause();
  },

  resumeMcuSimulation: async () => {
    await activeScheduler?.resume();
  },

  resetMcuSimulation: async (partId) => {
    if (partId) {
      await activeScheduler?.resetMcu(partId);
    } else {
      await activeScheduler?.resetAll();
    }
  },

  stepMcuSimulation: async (partId) => {
    await activeScheduler?.stepOnce(partId);
  },

  appendSerialOutput: (partId, chunk) =>
    set((s) => {
      const { board } = resolvePartBoardAndToolchain(findPart(partId));
      const defaultBaud = board?.defaultSerialBaud ?? 9600;
      const prev = s.serialByPart[partId] ?? {
        output: '',
        baudRate: defaultBaud,
        lineEnding: '\n' as const,
      };
      const combined = prev.output + chunk;
      const trimmed =
        combined.length > MAX_SERIAL_CHARS
          ? combined.slice(combined.length - MAX_SERIAL_CHARS)
          : combined;
      return {
        serialByPart: {
          ...s.serialByPart,
          [partId]: { ...prev, output: trimmed },
        },
      };
    }),

  sendSerialInput: (partId, text) => {
    const ser = get().serialByPart[partId];
    const ending = ser?.lineEnding ?? '\n';
    activeScheduler?.enqueueSerialInput(partId, text + ending);
  },

  setSerialBaudRate: (partId, baudRate) =>
    set((s) => {
      const prev = s.serialByPart[partId] ?? {
        output: '',
        baudRate: 9600,
        lineEnding: '\n' as const,
      };
      return {
        serialByPart: {
          ...s.serialByPart,
          [partId]: { ...prev, baudRate },
        },
      };
    }),

  setSerialLineEnding: (partId, lineEnding) =>
    set((s) => {
      const prev = s.serialByPart[partId] ?? {
        output: '',
        baudRate: 9600,
        lineEnding: '\n' as const,
      };
      return {
        serialByPart: {
          ...s.serialByPart,
          [partId]: { ...prev, lineEnding },
        },
      };
    }),

  clearSerialOutput: (partId) =>
    set((s) => {
      const prev = s.serialByPart[partId] ?? {
        output: '',
        baudRate: 9600,
        lineEnding: '\n' as const,
      };
      return {
        serialByPart: {
          ...s.serialByPart,
          [partId]: { ...prev, output: '' },
        },
      };
    }),

  applyTelemetryUpdates: (updates) =>
    set((s) => {
      const next = { ...s.telemetryByPart };
      for (const u of updates) {
        next[u.partId] = u;
      }
      return { telemetryByPart: next };
    }),

  appendRuntimeLog: (entry) =>
    set((s) => ({
      runtimeLogs: [...s.runtimeLogs.slice(-199), entry],
    })),

  resetRuntimeState: () =>
    set({
      isSimPaused: false,
      telemetryByPart: {},
    }),
}));
