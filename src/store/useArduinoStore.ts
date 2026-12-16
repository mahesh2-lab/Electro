import { create } from 'zustand';
import type { SimulationScheduler, McuTelemetryUpdate } from '../simulation/core/SimulationScheduler';
import type { RuntimeLogEntry } from '../simulation/diagnostics/SimulationDiagnostics';
import type {
  CompileSketchResult,
  CompilerDiagnostic,
} from '../simulation/microcontrollers/arduino/compiler/CompilerDiagnostics';
import {
  ARDUINO_SKETCH_EXAMPLES,
  COMPILED_HASH_PROP,
  COMPILED_HEX_PROP,
  SKETCH_ACTIVE_FILE_PROP,
  SKETCH_FILES_PROP,
  hashSketchFiles,
  isValidSketchFileName,
  parseSketchFilesFromPart,
  serializeSketchFiles,
  type SketchFile,
} from '../simulation/microcontrollers/arduino/sketch';
import type { PlacedPart } from '../types/circuit';
import { useCircuitStore } from './useCircuitStore';

export type ArduinoPanelTab = 'serial' | 'diagnostics';

export interface PartCompileState {
  compiling: boolean;
  compiledHash: string | null;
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
const EMPTY_COMPILE_STATE: PartCompileState = {
  compiling: false,
  compiledHash: null,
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

export function getActiveSimulationScheduler(): SimulationScheduler | null {
  return activeScheduler;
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
  getActiveFileName: (partId: string) => string;
  setActiveFileName: (partId: string, fileName: string) => void;
  updateFileContent: (partId: string, fileName: string, content: string) => void;
  addSketchFile: (partId: string, fileName: string, initialContent?: string) => boolean;
  removeSketchFile: (partId: string, fileName: string) => void;
  applySketchExample: (partId: string, exampleId: string) => void;

  compileSketch: (partId: string) => Promise<boolean>;
  ensureCompiledForParts: (parts: readonly PlacedPart[]) => Promise<boolean>;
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
    return parseSketchFilesFromPart(part);
  },

  getActiveFileName: (partId) => {
    const part = findPart(partId);
    const files = parseSketchFilesFromPart(part);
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
    const example = ARDUINO_SKETCH_EXAMPLES.find((e) => e.id === exampleId);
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
    const files = parseSketchFilesFromPart(part);
    const fqbn = 'arduino:avr:uno';
    const sketchHash = hashSketchFiles(files, fqbn);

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
      const res = await fetch('/api/arduino/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fqbn, files }),
      });

      const body = (await res.json().catch(() => null)) as
        | (CompileSketchResult & { error?: string })
        | null;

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

      if (!body.ok || !body.hex) {
        set((s) => ({
          compileByPart: {
            ...s.compileByPart,
            [partId]: {
              compiling: false,
              compiledHash: null,
              hex: null,
              lastResult: body,
              diagnostics: body.diagnostics,
              errorMessage:
                body.diagnostics[0]?.message ?? 'Sketch compilation failed.',
            },
          },
          activeRightTab: 'diagnostics',
        }));
        return false;
      }

      const circuitStore = useCircuitStore.getState();
      circuitStore.updatePartProperty(partId, COMPILED_HEX_PROP, body.hex, false);
      circuitStore.updatePartProperty(
        partId,
        COMPILED_HASH_PROP,
        sketchHash,
        false
      );

      set((s) => ({
        compileByPart: {
          ...s.compileByPart,
          [partId]: {
            compiling: false,
            compiledHash: sketchHash,
            hex: body.hex,
            lastResult: body,
            diagnostics: body.diagnostics,
            errorMessage: null,
          },
        },
      }));

      if (activeScheduler?.isRunning()) {
        await activeScheduler.reloadFirmware(partId, body.hex, sketchHash);
      }

      return true;
    } catch (err) {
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
  },

  ensureCompiledForParts: async (parts) => {
    for (const part of parts) {
      if (part.deviceId !== 'arduino-uno') continue;
      const files = parseSketchFilesFromPart(part);
      const currentHash = hashSketchFiles(files, 'arduino:avr:uno');
      const cached = get().getCachedFirmwareForPart(part);
      if (cached.hex && cached.hash === currentHash) continue;

      const ok = await get().compileSketch(part.id);
      if (!ok) {
        set({ panelOpen: true, activePartId: part.id, activeRightTab: 'diagnostics' });
        return false;
      }
    }
    return true;
  },

  getCachedFirmwareForPart: (part) => {
    const mem = get().compileByPart[part.id];
    if (mem?.hex) {
      return { hex: mem.hex, hash: mem.compiledHash };
    }
    const propHex = part.properties[COMPILED_HEX_PROP];
    const propHash = part.properties[COMPILED_HASH_PROP];
    return {
      hex: typeof propHex === 'string' ? propHex : null,
      hash: typeof propHash === 'string' ? propHash : null,
    };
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
      const prev = s.serialByPart[partId] ?? {
        output: '',
        baudRate: 9600,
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
