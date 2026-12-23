import { create } from "zustand";
import { renderDeviceArt } from "../art/artRegistry";
import {
  getDefaultDeviceProperties,
  getDevicePins,
  loadDevicesFromUrl,
} from "../registry/deviceLoader";
import {
  DeviceDefinition,
  PlacedPart,
  Point,
  ProjectSnapshot,
  SimulationResult,
  StickyNote,
  ViewMode,
  ViewportState,
  Wire,
  WireEndpoint,
  WireStyle,
} from "../types/circuit";
import {
  FINE_GRID_SIZE,
  getPartWorldBounds,
  simplifyOrthogonalPoints,
  snapToGrid,
  type WireSnapTarget,
} from "../utils/geometry";
import {
  isWireJunction,
  WIRE_JUNCTION_DEVICE,
  WIRE_JUNCTION_DEVICE_ID,
  WIRE_JUNCTION_PIN_ID,
} from "../utils/wireJunction";
import { playSfx, setSfxEnabledState } from "../utils/sfx";
import { limitProjectName, sanitizePlacedPart } from "../utils/storage";
import { autoArrangeCircuit as createAutoArrangement } from "../utils/autoArrangeCircuit";
import { reformatCircuitWires } from "../utils/reformatWiring";

export const WIRE_COLORS = [
  "#16a34a", // green
  "#dc2626", // red
  "#2563eb", // blue
  "#1e293b", // black
  "#eab308", // yellow
  "#ea580c", // orange
  "#9333ea", // purple
  "#06b6d4", // cyan
  "#ec4899", // pink
  "#64748b", // grey
];

const MAX_HISTORY = 60;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildDeviceMap(
  devices: DeviceDefinition[],
): Record<string, DeviceDefinition> {
  const map: Record<string, DeviceDefinition> = {
    [WIRE_JUNCTION_DEVICE_ID]: WIRE_JUNCTION_DEVICE,
  };
  for (const device of devices) {
    map[device.id] = device;
  }
  return map;
}

function cloneWire(w: Wire, offset = 0, id = w.id, from = w.from, to = w.to): Wire {
  return {
    ...w,
    id,
    from: { ...from },
    to: { ...to },
    points: w.points.map((p) => ({
      x: p.x + offset,
      y: p.y + offset,
    })),
  };
}

function cloneSnapshot(s: {
  projectName: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
}): ProjectSnapshot {
  return {
    projectName: s.projectName,
    parts: s.parts.map(sanitizePlacedPart),
    wires: s.wires.map((w) => cloneWire(w)),
    notes: s.notes.map((n) => ({ ...n })),
  };
}

function pushHistory(s: CircuitStoreState) {
  return {
    past: [...s.past.slice(-(MAX_HISTORY - 1)), cloneSnapshot(s)],
    future: [] as ProjectSnapshot[],
  };
}

function toggleSelection(ids: string[], id: string, additive: boolean): string[] {
  if (!additive) return [id];
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function cloneSelectionWithOffset(
  allParts: PlacedPart[],
  allWires: Wire[],
  srcParts: PlacedPart[],
  srcWires: Wire[],
  offset = 40
) {
  const idMap = new Map<string, string>();
  const clonedParts = srcParts.map((src) => {
    const nextId = makeId("part");
    idMap.set(src.id, nextId);
    return sanitizePlacedPart({
      ...src,
      id: nextId,
      name: undefined,
      x: src.x + offset,
      y: src.y + offset,
    });
  });

  const clonedWires: Wire[] = [];
  for (const srcW of srcWires) {
    const nextFrom = idMap.get(srcW.from.partId);
    const nextTo = idMap.get(srcW.to.partId);
    if (!nextFrom || !nextTo) continue;
    clonedWires.push(
      cloneWire(
        srcW,
        offset,
        makeId("wire"),
        { partId: nextFrom, pinId: srcW.from.pinId },
        { partId: nextTo, pinId: srcW.to.pinId }
      )
    );
  }

  return {
    parts: [...allParts, ...clonedParts],
    wires: [...allWires, ...clonedWires],
    clonedParts,
    clonedWires,
  };
}

const RESET_PROJECT_FIELDS = {
  viewport: { panX: 0, panY: 0, zoom: 1 },
  selectedPartIds: [] as string[],
  selectedWireIds: [] as string[],
  selectedNoteId: null as string | null,
  past: [] as ProjectSnapshot[],
  future: [] as ProjectSnapshot[],
  isSimulating: false,
  simulationResult: null as SimulationResult | null,
  lastCopiedAt: null as number | null,
};

export interface CircuitStoreState {
  // Device registry state loaded from /devices.json
  devices: DeviceDefinition[];
  deviceMap: Record<string, DeviceDefinition>;
  devicesLoading: boolean;
  devicesError: string | null;

  projectLoading: boolean;
  projectLoadingLabel: string;
  saveStatus: "idle" | "saving" | "saved" | "error";
  viewTransition: ViewMode | null;
  simulationPending: boolean;

  projectName: string;
  lastSavedAt: string | null;
  lastManualSaveAt: number | null;
  lastCopiedAt: number | null;
  viewMode: ViewMode;

  sidebarOpen: boolean;
  sidebarCategory: string;
  sidebarSearch: string;
  sidebarViewMode: "grid" | "list";

  wireColor: string;
  wireStyle: WireStyle;
  showNotes: boolean;
  shortcutsModalOpen: boolean;
  sfxEnabled: boolean;

  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
  selectedPartIds: string[];
  selectedWireIds: string[];
  selectedNoteId: string | null;
  clipboard: {
    parts: PlacedPart[];
    wires?: Wire[];
  } | null;

  viewport: ViewportState;

  past: ProjectSnapshot[];
  future: ProjectSnapshot[];

  isSimulating: boolean;
  simulationResult: SimulationResult | null;

  // Registry actions
  loadDevices: (url?: string) => Promise<void>;
  setDevices: (devices: DeviceDefinition[]) => void;

  // UI actions
  setProjectName: (name: string) => void;
  setViewMode: (mode: ViewMode) => void;
  setProjectLoading: (loading: boolean, label?: string) => void;
  setSaveStatus: (
    status: "idle" | "saving" | "saved" | "error",
    savedAt?: string | null,
  ) => void;
  setViewTransition: (mode: ViewMode | null) => void;
  setSimulationPending: (pending: boolean) => void;
  toggleSidebar: () => void;
  setSidebarCategory: (category: string) => void;
  setSidebarSearch: (search: string) => void;
  setSidebarViewMode: (mode: "grid" | "list") => void;
  setWireColor: (color: string) => void;
  setWireStyle: (style: WireStyle) => void;
  toggleShowNotes: () => void;
  setShortcutsModalOpen: (open: boolean) => void;
  toggleSfx: () => void;
  syncSfxEnabled: (enabled: boolean) => void;
  setViewport: (
    updater: Partial<ViewportState> | ((prev: ViewportState) => ViewportState),
  ) => void;
  zoomToFit: (canvasWidth: number, canvasHeight: number) => void;
  reformatCircuit: () => void;
  reformatWires: () => { ok: true } | { ok: false; error: string };
  toggleSimulation: () => void;
  setSimulationResult: (result: SimulationResult | null) => void;

  // Part manipulation
  addPart: (deviceId: string, x: number, y: number) => PlacedPart | null;
  moveParts: (
    moves: { id: string; x: number; y: number }[],
    recordHistory?: boolean,
  ) => void;
  captureHistory: () => void;
  selectPart: (id: string, additive?: boolean) => void;
  setSelection: (partIds: string[], wireIds?: string[]) => void;
  selectAll: () => void;
  clearSelection: () => void;
  rotateSelected: (deltaDeg?: number) => void;
  deleteSelected: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  updatePartProperty: (
    partId: string,
    key: string,
    value: string | number | boolean,
    recordHistory?: boolean,
  ) => void;
  renamePart: (partId: string, name: string, recordHistory?: boolean) => void;

  // Wire actions
  addWire: (from: WireEndpoint, to: WireEndpoint, points: Point[]) => void;
  addWireToJunction: (
    from: WireEndpoint,
    target: WireSnapTarget,
    points: Point[],
  ) => void;
  selectWire: (id: string, additive?: boolean) => void;
  updateWirePoints: (
    wireId: string,
    points: Point[],
    recordHistory?: boolean,
  ) => void;
  reconnectWireEnd: (
    wireId: string,
    end: "from" | "to",
    endpoint: WireEndpoint,
  ) => void;
  reconnectWireEndToJunction: (
    wireId: string,
    end: "from" | "to",
    target: WireSnapTarget,
  ) => void;
  setSelectedWireStyle: (style: WireStyle) => void;
  setSelectedWireColor: (color: string) => void;

  // Notes & History & Save
  addNote: (x?: number, y?: number) => void;
  selectNote: (id: string | null) => void;
  updateNote: (
    id: string,
    patch: Partial<StickyNote>,
    recordHistory?: boolean,
  ) => void;
  undo: () => void;
  redo: () => void;
  loadProjectData: (data: {
    name?: string;
    parts: PlacedPart[];
    wires: Wire[];
    notes: StickyNote[];
    viewport?: ViewportState;
  }) => void;
  resetProject: () => void;
  setLastSavedAt: (timestamp: string | null) => void;
  markManualSave: () => void;
}

export const useCircuitStore = create<CircuitStoreState>((set, get) => ({
  devices: [],
  deviceMap: {},
  devicesLoading: false,
  devicesError: null,

  projectLoading: false,
  projectLoadingLabel: "Loading workspace…",
  saveStatus: "idle",
  viewTransition: null,
  simulationPending: false,

  projectName: "Untitled Circuit",
  lastSavedAt: null,
  lastManualSaveAt: null,
  lastCopiedAt: null,
  viewMode: "circuit",

  sidebarOpen: true,
  sidebarCategory: "ALL",
  sidebarSearch: "",
  sidebarViewMode: "grid",

  wireColor: WIRE_COLORS[0],
  wireStyle: "orthogonal",
  showNotes: true,
  shortcutsModalOpen: false,
  sfxEnabled: true,

  parts: [],
  wires: [],
  notes: [],
  selectedPartIds: [],
  selectedWireIds: [],
  selectedNoteId: null,
  clipboard: null,

  viewport: { panX: 0, panY: 0, zoom: 1 },

  past: [],
  future: [],

  isSimulating: false,
  simulationResult: null,

  loadDevices: async (url = "/devices.json") => {
    set({ devicesLoading: true, devicesError: null });
    try {
      const devices = await loadDevicesFromUrl(url);
      set({
        devices,
        deviceMap: buildDeviceMap(devices),
        devicesLoading: false,
        devicesError: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load devices registry.";
      set({
        devicesLoading: false,
        devicesError: message,
      });
    }
  },

  setDevices: (devices) =>
    set({
      devices,
      deviceMap: buildDeviceMap(devices),
      devicesLoading: false,
      devicesError: null,
    }),

  setProjectName: (name) => {
    const next = limitProjectName(name) || "Untitled Circuit";
    if (next === get().projectName) return;
    set((s) => ({
      ...pushHistory(s),
      projectName: next,
    }));
  },
  setViewMode: (viewMode) => set({ viewMode }),
  setProjectLoading: (projectLoading, label) =>
    set((s) => ({
      projectLoading,
      projectLoadingLabel: label ?? s.projectLoadingLabel,
    })),
  setSaveStatus: (saveStatus, savedAt) =>
    set((s) => ({
      saveStatus,
      lastSavedAt: savedAt !== undefined ? savedAt : s.lastSavedAt,
    })),
  setViewTransition: (viewTransition) => set({ viewTransition }),
  setSimulationPending: (simulationPending) => {
    if (get().simulationPending !== simulationPending) set({ simulationPending });
  },
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarCategory: (sidebarCategory) => set({ sidebarCategory }),
  setSidebarSearch: (sidebarSearch) => set({ sidebarSearch }),
  setSidebarViewMode: (sidebarViewMode) => set({ sidebarViewMode }),

  setWireColor: (wireColor) => {
    if (get().isSimulating) return;
    set({ wireColor });
    if (get().selectedWireIds.length > 0) {
      get().setSelectedWireColor(wireColor);
    }
  },
  setWireStyle: (wireStyle) => {
    if (get().isSimulating) return;
    set({ wireStyle });
    if (get().selectedWireIds.length > 0) {
      get().setSelectedWireStyle(wireStyle);
    }
  },
  toggleShowNotes: () => set((s) => ({ showNotes: !s.showNotes })),
  setShortcutsModalOpen: (shortcutsModalOpen) => set({ shortcutsModalOpen }),
  toggleSfx: () =>
    set((s) => {
      const next = !s.sfxEnabled;
      setSfxEnabledState(next);
      return { sfxEnabled: next };
    }),
  syncSfxEnabled: (enabled) => {
    setSfxEnabledState(enabled, false);
    set({ sfxEnabled: enabled });
  },

  setViewport: (updater) =>
    set((s) => ({
      viewport:
        typeof updater === "function"
          ? updater(s.viewport)
          : { ...s.viewport, ...updater },
    })),

  zoomToFit: (canvasWidth, canvasHeight) => {
    const { parts, notes, deviceMap } = get();
    if (parts.length === 0 && notes.length === 0) {
      set({ viewport: { panX: 0, panY: 0, zoom: 1 } });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const part of parts) {
      const def = deviceMap[part.deviceId];
      const localBounds = def
        ? renderDeviceArt(def.art, { device: def, part }).bounds
        : { minX: -40, minY: -40, maxX: 40, maxY: 40 };
      const wb = getPartWorldBounds(part, localBounds);
      minX = Math.min(minX, wb.minX - 20);
      minY = Math.min(minY, wb.minY - 20);
      maxX = Math.max(maxX, wb.maxX + 20);
      maxY = Math.max(maxY, wb.maxY + 20);
    }
    for (const n of notes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(200, maxY - minY);
    const pad = 60;
    const zoom = Math.min(
      2,
      Math.max(
        0.25,
        Math.min(
          (canvasWidth - pad * 2) / contentW,
          (canvasHeight - pad * 2) / contentH,
        ),
      ),
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    set({
      viewport: {
        zoom,
        panX: canvasWidth / 2 - cx * zoom,
        panY: canvasHeight / 2 - cy * zoom,
      },
    });
  },

  toggleSimulation: () => {
    const nextSim = !get().isSimulating;
    playSfx(nextSim ? "psSwitchOn" : "psSwitchOff");
    set((s) => ({
      isSimulating: !s.isSimulating,
      simulationResult: s.isSimulating ? null : s.simulationResult,
    }));
  },

  reformatCircuit: () => {
    if (get().isSimulating) return;
    set((state) => {
      if (state.parts.length === 0) return state;
      const layout = createAutoArrangement(state.parts, state.wires, state.deviceMap);
      return {
        ...pushHistory(state),
        parts: layout.parts,
        wires: layout.wires,
        selectedPartIds: [],
        selectedWireIds: [],
        selectedNoteId: null,
      };
    });
    playSfx("partPlace");
  },

  reformatWires: () => {
    if (get().isSimulating) return { ok: false, error: "Stop simulation before reformatting wires." };
    const { parts, wires, deviceMap } = get();
    if (wires.length === 0) return { ok: true };
    const result = reformatCircuitWires(parts, wires, deviceMap);
    if (!result.ok) return result;
    set((state) => ({
      ...pushHistory(state),
      wires: result.wires,
    }));
    playSfx("wireBend");
    return { ok: true };
  },

  setSimulationResult: (simulationResult) => set({ simulationResult, simulationPending: false }),

  captureHistory: () => {
    if (get().isSimulating) return;
    set((s) => pushHistory(s));
  },

  addPart: (deviceId, x, y) => {
    if (get().isSimulating) return null;
    const def = get().deviceMap[deviceId];
    if (!def) return null;
    const item: PlacedPart = {
      id: makeId("part"),
      deviceId,
      x: snapToGrid(x),
      y: snapToGrid(y),
      rotation: 0,
      properties: getDefaultDeviceProperties(def),
    };
    set((s) => ({
      ...pushHistory(s),
      parts: [...s.parts, item],
      selectedPartIds: [item.id],
      selectedWireIds: [],
      selectedNoteId: null,
    }));
    playSfx("partPlace");
    return item;
  },

  moveParts: (moves, recordHistory = false) => {
    if (get().isSimulating || moves.length === 0) return;
    const map = new Map(moves.map(m => [m.id, m]));
    set(s => {
      let changed = false;
      const parts = s.parts.map(part => {
        const move = map.get(part.id);
        if (!move || (move.x === part.x && move.y === part.y)) return part;
        changed = true;
        return { ...part, x: move.x, y: move.y };
      });
      if (!changed) return s;
      return { ...(recordHistory ? pushHistory(s) : {}), parts };
    });
  },

  selectPart: (id, additive = false) =>
    set((s) => ({
      selectedPartIds: toggleSelection(s.selectedPartIds, id, additive),
      selectedWireIds: additive ? s.selectedWireIds : [],
      selectedNoteId: null,
    })),

  setSelection: (partIds, wireIds = []) =>
    set({
      selectedPartIds: partIds,
      selectedWireIds: wireIds,
      selectedNoteId: null,
    }),

  selectAll: () =>
    set((s) => {
      if (s.parts.length === 0 && s.wires.length === 0 && s.notes.length > 0) {
        return {
          selectedPartIds: [],
          selectedWireIds: [],
          selectedNoteId: s.notes[s.notes.length - 1].id,
        };
      }
      return {
        selectedPartIds: s.parts.map((p) => p.id),
        selectedWireIds: s.wires.map((w) => w.id),
        selectedNoteId: null,
      };
    }),

  clearSelection: () =>
    set({
      selectedPartIds: [],
      selectedWireIds: [],
      selectedNoteId: null,
    }),

  rotateSelected: (deltaDeg = 90) => {
    if (get().isSimulating) return;
    const { selectedPartIds } = get();
    if (selectedPartIds.length === 0) return;
    const setIds = new Set(selectedPartIds);
    set((s) => ({
      ...pushHistory(s),
      parts: s.parts.map((p) =>
        setIds.has(p.id)
          ? { ...p, rotation: (((p.rotation + deltaDeg) % 360) + 360) % 360 }
          : p,
      ),
    }));
    playSfx("partRotate");
  },

  deleteSelected: () => {
    if (get().isSimulating) return;
    const { selectedPartIds, selectedWireIds, selectedNoteId } = get();
    if (
      selectedPartIds.length === 0 &&
      selectedWireIds.length === 0 &&
      !selectedNoteId
    ) {
      return;
    }
    const noteOnly =
      Boolean(selectedNoteId) &&
      selectedPartIds.length === 0 &&
      selectedWireIds.length === 0;
    const partSet = new Set(selectedPartIds);
    const wireSet = new Set(selectedWireIds);
    set((s) => {
      let nextParts = s.parts.filter((p) => !partSet.has(p.id));
      let nextWires = s.wires.filter(
        (w) =>
          !wireSet.has(w.id) &&
          !partSet.has(w.from.partId) &&
          !partSet.has(w.to.partId),
      );

      // Clean up wire junctions that lost branches: drop orphans, merge 2-wire pass-throughs.
      let changed = true;
      while (changed) {
        changed = false;
        const junctions = nextParts.filter(isWireJunction);
        for (const j of junctions) {
          const attached = nextWires.filter(
            (w) => w.from.partId === j.id || w.to.partId === j.id,
          );
          if (attached.length === 0) {
            nextParts = nextParts.filter((p) => p.id !== j.id);
            changed = true;
            break;
          }
          if (attached.length === 2) {
            const [wA, wB] = attached;
            const endA = wA.from.partId === j.id ? wA.to : wA.from;
            const endB = wB.from.partId === j.id ? wB.to : wB.from;
            if (endA.partId === endB.partId && endA.pinId === endB.pinId) {
              continue;
            }
            const ptsA =
              wA.to.partId === j.id ? [...wA.points] : [...wA.points].reverse();
            const ptsB =
              wB.from.partId === j.id
                ? [...wB.points]
                : [...wB.points].reverse();
            const mergedPoints =
              wA.style === "orthogonal"
                ? simplifyOrthogonalPoints(
                    [...ptsA, { x: j.x, y: j.y }, ...ptsB],
                    { x: j.x, y: j.y },
                    { x: j.x, y: j.y },
                  )
                : [...ptsA, { x: j.x, y: j.y }, ...ptsB];
            const merged: Wire = {
              ...wA,
              from: endA,
              to: endB,
              points: mergedPoints,
            };
            nextWires = nextWires.filter(
              (w) => w.id !== wA.id && w.id !== wB.id,
            );
            nextWires.push(merged);
            nextParts = nextParts.filter((p) => p.id !== j.id);
            changed = true;
            break;
          }
        }
      }

      return {
        ...pushHistory(s),
        parts: nextParts,
        wires: nextWires,
        notes: selectedNoteId
          ? s.notes.filter((n) => n.id !== selectedNoteId)
          : s.notes,
        selectedPartIds: [],
        selectedWireIds: [],
        selectedNoteId: null,
      };
    });
    playSfx(noteOnly ? "noteDelete" : "partDelete");
  },

  copySelected: () => {
    const { selectedPartIds, parts, wires } = get();
    if (selectedPartIds.length === 0) return;
    const setIds = new Set(selectedPartIds);
    const copied = parts
      .filter((p) => setIds.has(p.id))
      .map(sanitizePlacedPart);
    const copiedWires = wires
      .filter((w) => setIds.has(w.from.partId) && setIds.has(w.to.partId))
      .map((w) => cloneWire(w));
    set({
      clipboard: { parts: copied, wires: copiedWires },
      lastCopiedAt: Date.now(),
    });
  },

  pasteClipboard: () => {
    if (get().isSimulating) return;
    const { clipboard, parts, wires } = get();
    if (!clipboard || clipboard.parts.length === 0) return;
    const res = cloneSelectionWithOffset(
      parts,
      wires,
      clipboard.parts,
      clipboard.wires ?? []
    );
    set((s) => ({
      ...pushHistory(s),
      parts: res.parts,
      wires: res.wires,
      selectedPartIds: res.clonedParts.map((p) => p.id),
      selectedWireIds: res.clonedWires.map((w) => w.id),
      selectedNoteId: null,
      clipboard: {
        parts: res.clonedParts.map(sanitizePlacedPart),
        wires: res.clonedWires.map((w) => cloneWire(w)),
      },
    }));
    playSfx("partPlace");
  },

  duplicateSelected: () => {
    if (get().isSimulating) return;
    const { selectedPartIds, parts, wires } = get();
    if (selectedPartIds.length === 0) return;
    const setIds = new Set(selectedPartIds);
    const srcParts = parts.filter((p) => setIds.has(p.id));
    const srcWires = wires.filter(
      (w) => setIds.has(w.from.partId) && setIds.has(w.to.partId)
    );
    const res = cloneSelectionWithOffset(parts, wires, srcParts, srcWires);
    set((s) => ({
      ...pushHistory(s),
      parts: res.parts,
      wires: res.wires,
      selectedPartIds: res.clonedParts.map((p) => p.id),
      selectedWireIds: res.clonedWires.map((w) => w.id),
      selectedNoteId: null,
    }));
    playSfx("partPlace");
  },

  updatePartProperty: (partId, key, value, recordHistory = true) =>
    set((s) => {
      const nextParts = s.parts.map((p) =>
        p.id === partId
          ? { ...p, properties: { ...p.properties, [key]: value } }
          : p,
      );
      let nextWires = s.wires;
      if (key === "size") {
        const updatedPart = nextParts.find((p) => p.id === partId);
        const def = updatedPart ? s.deviceMap[updatedPart.deviceId] : undefined;
        if (updatedPart && def) {
          const validPinIds = new Set(
            getDevicePins(def, updatedPart).map((pn) => pn.id),
          );
          nextWires = s.wires.filter((w) => {
            if (w.from.partId === partId && !validPinIds.has(w.from.pinId)) {
              return false;
            }
            if (w.to.partId === partId && !validPinIds.has(w.to.pinId)) {
              return false;
            }
            return true;
          });
        }
      }
      return {
        ...(recordHistory ? pushHistory(s) : {}),
        parts: nextParts,
        wires: nextWires,
      };
    }),

  renamePart: (partId, name, recordHistory = true) =>
    set((s) => {
      const trimmed = name.trim();
      return {
        ...(recordHistory ? pushHistory(s) : {}),
        parts: s.parts.map((p) =>
          p.id === partId ? { ...p, name: trimmed || undefined } : p,
        ),
      };
    }),

  addWire: (from, to, points) => {
    if (get().isSimulating) return;
    if (from.partId === to.partId && from.pinId === to.pinId) return;
    const { wireColor, wireStyle } = get();
    const wire: Wire = {
      id: makeId("wire"),
      from,
      to,
      points: points.map((p) => ({
        x: snapToGrid(p.x, FINE_GRID_SIZE),
        y: snapToGrid(p.y, FINE_GRID_SIZE),
      })),
      color: wireColor,
      style: wireStyle,
    };
    set((s) => ({
      ...pushHistory(s),
      wires: [...s.wires, wire],
      selectedWireIds: [wire.id],
      selectedPartIds: [],
      selectedNoteId: null,
    }));
    playSfx("wireLatch");
  },

  addWireToJunction: (from, target, points) => {
    if (get().isSimulating) return;
    const { wires, wireColor, wireStyle } = get();
    const targetWire = wires.find((w) => w.id === target.wireId);
    if (!targetWire) return;

    const junctionId = makeId("jct");
    const junctionPart: PlacedPart = {
      id: junctionId,
      deviceId: WIRE_JUNCTION_DEVICE_ID,
      x: target.pos.x,
      y: target.pos.y,
      rotation: 0,
      properties: {},
    };
    const junctionEndpoint: WireEndpoint = {
      partId: junctionId,
      pinId: WIRE_JUNCTION_PIN_ID,
    };
    const splitWireA: Wire = {
      id: makeId("wire"),
      from: { ...targetWire.from },
      to: junctionEndpoint,
      points: target.beforePoints.map((p) => ({ ...p })),
      color: targetWire.color,
      style: targetWire.style,
    };
    const splitWireB: Wire = {
      id: makeId("wire"),
      from: junctionEndpoint,
      to: { ...targetWire.to },
      points: target.afterPoints.map((p) => ({ ...p })),
      color: targetWire.color,
      style: targetWire.style,
    };
    const branchWire: Wire = {
      id: makeId("wire"),
      from,
      to: junctionEndpoint,
      points: points.map((p) => ({
        x: snapToGrid(p.x, FINE_GRID_SIZE),
        y: snapToGrid(p.y, FINE_GRID_SIZE),
      })),
      color: wireColor,
      style: wireStyle,
    };

    set((s) => ({
      ...pushHistory(s),
      parts: [...s.parts, junctionPart],
      wires: [
        ...s.wires.filter((w) => w.id !== targetWire.id),
        splitWireA,
        splitWireB,
        branchWire,
      ],
      selectedWireIds: [branchWire.id],
      selectedPartIds: [],
      selectedNoteId: null,
    }));
    playSfx("wireLatch");
  },

  selectWire: (id, additive = false) =>
    set((s) => ({
      selectedWireIds: toggleSelection(s.selectedWireIds, id, additive),
      selectedPartIds: additive ? s.selectedPartIds : [],
      selectedNoteId: null,
    })),

  updateWirePoints: (wireId, points, recordHistory = true) => {
    if (get().isSimulating) return;
    set((s) => ({
      ...(recordHistory ? pushHistory(s) : {}),
      wires: s.wires.map((w) =>
        w.id === wireId
          ? {
              ...w,
              points: points.map((p) => ({
                x: snapToGrid(p.x, FINE_GRID_SIZE),
                y: snapToGrid(p.y, FINE_GRID_SIZE),
              })),
            }
          : w,
      ),
    }));
  },

  reconnectWireEnd: (wireId, end, endpoint) => {
    if (get().isSimulating) return;
    const wire = get().wires.find((w) => w.id === wireId);
    if (!wire) return;
    const other = end === "from" ? wire.to : wire.from;
    const current = end === "from" ? wire.from : wire.to;
    if (other.partId === endpoint.partId && other.pinId === endpoint.pinId)
      return;
    if (current.partId === endpoint.partId && current.pinId === endpoint.pinId)
      return;
    set((s) => ({
      ...pushHistory(s),
      wires: s.wires.map((w) =>
        w.id === wireId ? { ...w, [end]: endpoint } : w,
      ),
      selectedWireIds: [wireId],
      selectedPartIds: [],
      selectedNoteId: null,
    }));
    playSfx("wireLatch");
  },

  reconnectWireEndToJunction: (wireId, end, target) => {
    if (get().isSimulating) return;
    if (wireId === target.wireId) return;
    const { wires } = get();
    const wire = wires.find((w) => w.id === wireId);
    const targetWire = wires.find((w) => w.id === target.wireId);
    if (!wire || !targetWire) return;

    const junctionId = makeId("jct");
    const junctionPart: PlacedPart = {
      id: junctionId,
      deviceId: WIRE_JUNCTION_DEVICE_ID,
      x: target.pos.x,
      y: target.pos.y,
      rotation: 0,
      properties: {},
    };
    const junctionEndpoint: WireEndpoint = {
      partId: junctionId,
      pinId: WIRE_JUNCTION_PIN_ID,
    };
    const splitWireA: Wire = {
      id: makeId("wire"),
      from: { ...targetWire.from },
      to: junctionEndpoint,
      points: target.beforePoints.map((p) => ({ ...p })),
      color: targetWire.color,
      style: targetWire.style,
    };
    const splitWireB: Wire = {
      id: makeId("wire"),
      from: junctionEndpoint,
      to: { ...targetWire.to },
      points: target.afterPoints.map((p) => ({ ...p })),
      color: targetWire.color,
      style: targetWire.style,
    };

    set((s) => ({
      ...pushHistory(s),
      parts: [...s.parts, junctionPart],
      wires: [
        ...s.wires
          .filter((w) => w.id !== targetWire.id)
          .map((w) =>
            w.id === wireId ? { ...w, [end]: junctionEndpoint } : w,
          ),
        splitWireA,
        splitWireB,
      ],
      selectedWireIds: [wireId],
      selectedPartIds: [],
      selectedNoteId: null,
    }));
    playSfx("wireLatch");
  },

  setSelectedWireStyle: (style) => {
    if (get().isSimulating) return;
    const { selectedWireIds } = get();
    if (selectedWireIds.length === 0) return;
    const setIds = new Set(selectedWireIds);
    set((s) => ({
      ...pushHistory(s),
      wires: s.wires.map((w) => (setIds.has(w.id) ? { ...w, style } : w)),
    }));
  },

  setSelectedWireColor: (color) => {
    if (get().isSimulating) return;
    const { selectedWireIds } = get();
    if (selectedWireIds.length === 0) return;
    const setIds = new Set(selectedWireIds);
    set((s) => ({
      ...pushHistory(s),
      wires: s.wires.map((w) => (setIds.has(w.id) ? { ...w, color } : w)),
    }));
  },

  addNote: (x, y) => {
    if (get().isSimulating) return;
    const { viewport } = get();
    const nx = x ?? snapToGrid((280 - viewport.panX) / viewport.zoom);
    const ny = y ?? snapToGrid((160 - viewport.panY) / viewport.zoom);
    const note: StickyNote = {
      id: makeId("note"),
      x: nx,
      y: ny,
      text: "",
      color: "#fef08a",
      width: 176,
      height: 152,
    };
    set((s) => ({
      ...pushHistory(s),
      notes: [...s.notes, note],
      showNotes: true,
      selectedNoteId: note.id,
      selectedPartIds: [],
      selectedWireIds: [],
    }));
    playSfx("noteStick");
  },

  selectNote: (id) =>
    set({
      selectedNoteId: id,
      selectedPartIds: [],
      selectedWireIds: [],
    }),

  updateNote: (id, patch, recordHistory = false) => {
    if (get().isSimulating) return;
    set((s) => ({
      ...(recordHistory ? pushHistory(s) : {}),
      notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  },

  undo: () => {
    if (get().isSimulating) return;
    const { past } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set((s) => ({
      past: s.past.slice(0, -1),
      future: [cloneSnapshot(s), ...s.future.slice(0, MAX_HISTORY - 1)],
      projectName: prev.projectName,
      parts: prev.parts,
      wires: prev.wires,
      notes: prev.notes,
      selectedPartIds: [],
      selectedWireIds: [],
      selectedNoteId: null,
    }));
    playSfx("undo");
  },

  redo: () => {
    if (get().isSimulating) return;
    const { future } = get();
    if (future.length === 0) return;
    const next = future[0];
    set((s) => ({
      ...pushHistory(s),
      future: s.future.slice(1),
      projectName: next.projectName,
      parts: next.parts,
      wires: next.wires,
      notes: next.notes,
      selectedPartIds: [],
      selectedWireIds: [],
      selectedNoteId: null,
    }));
    playSfx("redo");
  },

  loadProjectData: (data) =>
    set({
      ...RESET_PROJECT_FIELDS,
      projectName: limitProjectName(data.name ?? "") || "Untitled Circuit",
      parts: (data.parts ?? []).map(sanitizePlacedPart),
      wires: data.wires ?? [],
      notes: data.notes ?? [],
      viewport: data.viewport ?? RESET_PROJECT_FIELDS.viewport,
    }),

  resetProject: () =>
    set({
      ...RESET_PROJECT_FIELDS,
      projectName: "Untitled Circuit",
      parts: [],
      wires: [],
      notes: [],
      lastSavedAt: null,
      saveStatus: "idle",
    }),

  setLastSavedAt: (lastSavedAt) => set({ lastSavedAt }),
  markManualSave: () => set({ lastManualSaveAt: Date.now() }),
}));
