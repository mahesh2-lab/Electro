import { create } from "zustand";

export type PanelDockPosition = "top" | "bottom" | "left" | "right";
export type SidebarDockPosition = "left" | "right";
export type SplitDirection = "auto" | "horizontal" | "vertical";
export type ArduinoPaneOrder = "editor-first" | "terminal-first";
export type DraggablePanelId = "arduino" | "components";

export interface WorkbenchLayoutSnapshot {
  arduinoDock: PanelDockPosition;
  arduinoBottomHeight: number;
  arduinoSideWidth: number;
  arduinoMaximized: boolean;
  arduinoSplitRatio: number;
  arduinoSplitDirection: SplitDirection;
  arduinoPaneOrder: ArduinoPaneOrder;
  showEditorPane: boolean;
  showTerminalPane: boolean;
  componentsDock: SidebarDockPosition;
  componentsWidth: number;
}

export const DEFAULT_WORKBENCH_LAYOUT: WorkbenchLayoutSnapshot = {
  arduinoDock: "bottom",
  arduinoBottomHeight: 320,
  arduinoSideWidth: 500,
  arduinoMaximized: false,
  arduinoSplitRatio: 0.58,
  arduinoSplitDirection: "auto",
  arduinoPaneOrder: "editor-first",
  showEditorPane: true,
  showTerminalPane: true,
  componentsDock: "right",
  componentsWidth: 270,
};

const STORAGE_KEY = "circuitbench.workbenchLayout.v1";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(val) ? val : min));
}

function loadStoredLayout(): Partial<WorkbenchLayoutSnapshot> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    const next: Partial<WorkbenchLayoutSnapshot> = {};

    if (
      obj.arduinoDock === "top" ||
      obj.arduinoDock === "bottom" ||
      obj.arduinoDock === "left" ||
      obj.arduinoDock === "right"
    ) {
      next.arduinoDock = obj.arduinoDock;
    }
    if (typeof obj.arduinoBottomHeight === "number") {
      next.arduinoBottomHeight = clamp(obj.arduinoBottomHeight, 180, 680);
    }
    if (typeof obj.arduinoSideWidth === "number") {
      next.arduinoSideWidth = clamp(obj.arduinoSideWidth, 320, 860);
    }
    if (typeof obj.arduinoMaximized === "boolean") {
      next.arduinoMaximized = obj.arduinoMaximized;
    }
    if (typeof obj.arduinoSplitRatio === "number") {
      next.arduinoSplitRatio = clamp(obj.arduinoSplitRatio, 0.2, 0.8);
    }
    if (
      obj.arduinoSplitDirection === "auto" ||
      obj.arduinoSplitDirection === "horizontal" ||
      obj.arduinoSplitDirection === "vertical"
    ) {
      next.arduinoSplitDirection = obj.arduinoSplitDirection;
    }
    if (
      obj.arduinoPaneOrder === "editor-first" ||
      obj.arduinoPaneOrder === "terminal-first"
    ) {
      next.arduinoPaneOrder = obj.arduinoPaneOrder;
    }
    if (typeof obj.showEditorPane === "boolean") {
      next.showEditorPane = obj.showEditorPane;
    }
    if (typeof obj.showTerminalPane === "boolean") {
      next.showTerminalPane = obj.showTerminalPane;
    }
    if (obj.componentsDock === "left" || obj.componentsDock === "right") {
      next.componentsDock = obj.componentsDock;
    }
    if (typeof obj.componentsWidth === "number") {
      next.componentsWidth = clamp(obj.componentsWidth, 210, 460);
    }

    if (next.showEditorPane === false && next.showTerminalPane === false) {
      next.showEditorPane = true;
    }

    return next;
  } catch {
    return null;
  }
}

function persistLayout(state: WorkbenchLayoutSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    const snapshot: WorkbenchLayoutSnapshot = {
      arduinoDock: state.arduinoDock,
      arduinoBottomHeight: state.arduinoBottomHeight,
      arduinoSideWidth: state.arduinoSideWidth,
      arduinoMaximized: state.arduinoMaximized,
      arduinoSplitRatio: state.arduinoSplitRatio,
      arduinoSplitDirection: state.arduinoSplitDirection,
      arduinoPaneOrder: state.arduinoPaneOrder,
      showEditorPane: state.showEditorPane,
      showTerminalPane: state.showTerminalPane,
      componentsDock: state.componentsDock,
      componentsWidth: state.componentsWidth,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export interface WorkbenchLayoutState extends WorkbenchLayoutSnapshot {
  hydrated: boolean;
  activeDragPanel: DraggablePanelId | null;
  hoverDockZone: PanelDockPosition | null;

  hydrateLayout: () => void;
  setArduinoDock: (dock: PanelDockPosition) => void;
  setArduinoBottomHeight: (height: number) => void;
  setArduinoSideWidth: (width: number) => void;
  toggleArduinoMaximized: () => void;
  setArduinoSplitRatio: (ratio: number) => void;
  setArduinoSplitDirection: (dir: SplitDirection) => void;
  cycleArduinoSplitDirection: () => void;
  swapArduinoPanes: () => void;
  toggleEditorPane: () => void;
  toggleTerminalPane: () => void;
  setEditorPaneVisible: (visible: boolean) => void;
  setTerminalPaneVisible: (visible: boolean) => void;
  setComponentsDock: (dock: SidebarDockPosition) => void;
  setComponentsWidth: (width: number) => void;
  resetLayout: () => void;

  startPanelDrag: (panel: DraggablePanelId) => void;
  setHoverDockZone: (zone: PanelDockPosition | null) => void;
  commitPanelDrop: (zone: PanelDockPosition | null) => void;
}

export const useWorkbenchLayoutStore = create<WorkbenchLayoutState>(
  (set, get) => {
    const updateAndPersist = (
      updater: (s: WorkbenchLayoutState) => Partial<WorkbenchLayoutState>
    ) => {
      set((s) => {
        const patch = updater(s);
        const merged = { ...s, ...patch };
        persistLayout(merged);
        return patch;
      });
    };

    return {
      ...DEFAULT_WORKBENCH_LAYOUT,
      hydrated: false,
      activeDragPanel: null,
      hoverDockZone: null,

      hydrateLayout: () => {
        if (get().hydrated) return;
        const stored = loadStoredLayout();
        set({
          ...(stored ?? {}),
          hydrated: true,
        });
      },

      setArduinoDock: (arduinoDock) =>
        updateAndPersist(() => ({
          arduinoDock,
          arduinoMaximized: false,
        })),

      setArduinoBottomHeight: (height) =>
        updateAndPersist(() => ({
          arduinoBottomHeight: clamp(height, 180, 680),
        })),

      setArduinoSideWidth: (width) =>
        updateAndPersist(() => ({
          arduinoSideWidth: clamp(width, 320, 860),
        })),

      toggleArduinoMaximized: () =>
        updateAndPersist((s) => ({
          arduinoMaximized: !s.arduinoMaximized,
        })),

      setArduinoSplitRatio: (ratio) =>
        updateAndPersist(() => ({
          arduinoSplitRatio: clamp(ratio, 0.2, 0.8),
        })),

      setArduinoSplitDirection: (arduinoSplitDirection) =>
        updateAndPersist(() => ({ arduinoSplitDirection })),

      cycleArduinoSplitDirection: () =>
        updateAndPersist((s) => {
          const isVerticalEffective =
            s.arduinoSplitDirection === "vertical" ||
            (s.arduinoSplitDirection === "auto" &&
              (s.arduinoDock === "left" || s.arduinoDock === "right"));
          return {
            arduinoSplitDirection: isVerticalEffective
              ? "horizontal"
              : "vertical",
          };
        }),

      swapArduinoPanes: () =>
        updateAndPersist((s) => ({
          arduinoPaneOrder:
            s.arduinoPaneOrder === "editor-first"
              ? "terminal-first"
              : "editor-first",
        })),

      toggleEditorPane: () =>
        updateAndPersist((s) => {
          if (s.showEditorPane && !s.showTerminalPane) {
            return { showEditorPane: true, showTerminalPane: true };
          }
          return { showEditorPane: !s.showEditorPane };
        }),

      toggleTerminalPane: () =>
        updateAndPersist((s) => {
          if (s.showTerminalPane && !s.showEditorPane) {
            return { showEditorPane: true, showTerminalPane: true };
          }
          return { showTerminalPane: !s.showTerminalPane };
        }),

      setEditorPaneVisible: (visible) =>
        updateAndPersist((s) => {
          if (!visible && !s.showTerminalPane) {
            return { showEditorPane: false, showTerminalPane: true };
          }
          return { showEditorPane: visible };
        }),

      setTerminalPaneVisible: (visible) =>
        updateAndPersist((s) => {
          if (!visible && !s.showEditorPane) {
            return { showEditorPane: true, showTerminalPane: false };
          }
          return { showTerminalPane: visible };
        }),

      setComponentsDock: (componentsDock) =>
        updateAndPersist(() => ({ componentsDock })),

      setComponentsWidth: (width) =>
        updateAndPersist(() => ({
          componentsWidth: clamp(width, 210, 460),
        })),

      resetLayout: () => {
        set({
          ...DEFAULT_WORKBENCH_LAYOUT,
          hydrated: true,
          activeDragPanel: null,
          hoverDockZone: null,
        });
        persistLayout(DEFAULT_WORKBENCH_LAYOUT);
      },

      startPanelDrag: (activeDragPanel) =>
        set({ activeDragPanel, hoverDockZone: null }),

      setHoverDockZone: (hoverDockZone) => set({ hoverDockZone }),

      commitPanelDrop: (zone) => {
        const dragging = get().activeDragPanel;
        set({ activeDragPanel: null, hoverDockZone: null });
        if (!dragging || !zone) return;

        if (dragging === "arduino") {
          get().setArduinoDock(zone);
        } else if (dragging === "components") {
          if (zone === "left" || zone === "right") {
            get().setComponentsDock(zone);
          }
        }
      },
    };
  }
);
