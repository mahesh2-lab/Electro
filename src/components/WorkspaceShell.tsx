"use client";

import React, { Suspense, useCallback, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { OctagonAlert, RefreshCw } from "lucide-react";
import { AppShell } from "./AppShell";
import { Toolbar } from "./Toolbar";
import { ShortcutsModal } from "./ShortcutsModal";
import {
  CanvasLoadingOverlay,
  FullPageLoader,
  LoadingButton,
} from "./ui/CircuitLoader";
import { useCircuitStore } from "../store/useCircuitStore";
import {
  registerActiveSimulationScheduler,
  useArduinoStore,
} from "../store/useArduinoStore";
import {
  cancelPendingSimulation,
  runSimulationAdaptive,
} from "../simulation/simulationRunner";
import { SimulationScheduler } from "../simulation/core/SimulationScheduler";
import "../simulation/microcontrollers/arduino/boards/ArduinoUno";
import { microcontrollerRegistry } from "../simulation/microcontrollers/core/MicrocontrollerRegistry";
import { ViewMode } from "../types/circuit";
import { isEditableTarget } from "../utils/dom";
import { resolveWorkspaceRoute } from "../config/navigation";
import { readStoredSfxEnabled, warmUpSfx } from "../utils/sfx";
import {
  formatSavedTime,
  hasProjectContentOrCustomName,
  loadProjectFromDb,
  saveProjectToDb,
  serializeProject,
} from "../utils/storage";

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const pathname = usePathname();
  const route = resolveWorkspaceRoute(pathname);

  return (
    <AppShell>
      {route.shell === "app" ? (
        children
      ) : (
        <Suspense fallback={<FullPageLoader label="Loading workspace…" />}>
          <ActiveWorkspaceShell viewMode={route.viewMode ?? "circuit"}>
            {children}
          </ActiveWorkspaceShell>
        </Suspense>
      )}
    </AppShell>
  );
};

const ActiveWorkspaceShell: React.FC<{
  children: React.ReactNode;
  viewMode: ViewMode;
}> = ({ children, viewMode }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId");
  const isNewProject = searchParams.get("new") === "1" && !requestedProjectId;
  const pathnameRef = useRef(pathname);
  const activeProjectId = useRef<string | null>(requestedProjectId);
  const justCreatedProjectIdRef = useRef<string | null>(null);

  const devicesError = useCircuitStore((s) => s.devicesError);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const loadDevices = useCircuitStore((s) => s.loadDevices);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const projectLoadingLabel = useCircuitStore((s) => s.projectLoadingLabel);
  const viewTransition = useCircuitStore((s) => s.viewTransition);
  const saveResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
    const store = useCircuitStore.getState();
    store.setViewMode(viewMode);
    if (store.viewTransition === viewMode) {
      const t = window.setTimeout(() => {
        if (useCircuitStore.getState().viewTransition === viewMode) {
          useCircuitStore.getState().setViewTransition(null);
        }
      }, 120);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [pathname, viewMode]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  // Adaptive simulation runner + deterministic MCU scheduler when microcontrollers are placed
  useEffect(() => {
    let scheduler: SimulationScheduler | null = null;
    let startRunToken = 0;

    const disposeScheduler = () => {
      if (scheduler) {
        scheduler.dispose();
        scheduler = null;
      }
      registerActiveSimulationScheduler(null);
      useArduinoStore.getState().resetRuntimeState();
    };

    const syncSimulation = () => {
      const state = useCircuitStore.getState();
      if (!state.isSimulating) {
        startRunToken++;
        cancelPendingSimulation();
        disposeScheduler();
        state.setSimulationPending(false);
        if (state.simulationResult !== null) {
          state.setSimulationResult(null);
        }
        return;
      }

      const hasMcu = state.parts.some((p) =>
        microcontrollerRegistry.isMicrocontrollerDevice(p.deviceId)
      );

      if (hasMcu) {
        cancelPendingSimulation();
        if (scheduler) {
          scheduler.notifyCircuitChanged();
          return;
        }

        const runToken = ++startRunToken;
        state.setSimulationPending(true);
        void useArduinoStore
          .getState()
          .ensureCompiledForParts(state.parts)
          .then(async (compiledOk) => {
            const latest = useCircuitStore.getState();
            if (runToken !== startRunToken || !latest.isSimulating) {
              latest.setSimulationPending(false);
              return;
            }
            if (!compiledOk) {
              latest.setSimulationPending(false);
              useCircuitStore.setState({ isSimulating: false });
              return;
            }

            const created = new SimulationScheduler({
              getScene: () => {
                const s = useCircuitStore.getState();
                return {
                  projectName: s.projectName,
                  parts: s.parts,
                  wires: s.wires,
                  deviceMap: s.deviceMap,
                };
              },
              getFirmwareHex: (part) =>
                useArduinoStore.getState().getCachedFirmwareForPart(part),
              onSimulationResult: (result) => {
                const cur = useCircuitStore.getState();
                cur.setSimulationPending(false);
                if (cur.isSimulating) {
                  cur.setSimulationResult(result);
                }
              },
              onMcuTelemetry: (updates) => {
                useArduinoStore.getState().applyTelemetryUpdates(updates);
              },
              onSerialOutput: (partId, chunk) => {
                useArduinoStore.getState().appendSerialOutput(partId, chunk);
              },
              onLog: (entry) => {
                useArduinoStore.getState().appendRuntimeLog(entry);
              },
              onPausedChange: (paused) => {
                useArduinoStore.getState().setIsSimPaused(paused);
              },
            });

            scheduler = created;
            registerActiveSimulationScheduler(created);
            await created.start();
            useCircuitStore.getState().setSimulationPending(false);
          });
        return;
      }

      disposeScheduler();
      const isAsync = runSimulationAdaptive(
        {
          projectName: state.projectName,
          parts: state.parts,
          wires: state.wires,
          deviceMap: state.deviceMap,
        },
        (result) => {
          const current = useCircuitStore.getState();
          current.setSimulationPending(false);
          if (current.isSimulating) {
            current.setSimulationResult(result);
          }
        }
      );
      state.setSimulationPending(isAsync);
    };

    syncSimulation();
    let prev = useCircuitStore.getState();
    const unsubscribe = useCircuitStore.subscribe((next) => {
      if (
        next.isSimulating !== prev.isSimulating ||
        (next.isSimulating &&
          (next.projectName !== prev.projectName ||
            next.parts !== prev.parts ||
            next.wires !== prev.wires ||
            next.deviceMap !== prev.deviceMap))
      ) {
        prev = next;
        syncSimulation();
        return;
      }
      prev = next;
    });

    return () => {
      startRunToken++;
      unsubscribe();
      cancelPendingSimulation();
      disposeScheduler();
    };
  }, []);

  const persistCurrentProject = useCallback((isMounted?: () => boolean) => {
    const current = useCircuitStore.getState();
    const payload = serializeProject({
      name: current.projectName,
      parts: current.parts,
      wires: current.wires,
      notes: current.notes,
      viewport: current.viewport,
    });

    if (!activeProjectId.current && !hasProjectContentOrCustomName(payload)) {
      return;
    }

    const creatingNew = activeProjectId.current === null;
    current.setSaveStatus("saving");
    void saveProjectToDb(payload, activeProjectId.current ?? undefined).then(
      (savedProjectId) => {
        if (isMounted && !isMounted()) return;
        if (savedProjectId) {
          activeProjectId.current = savedProjectId;
          if (creatingNew) {
            justCreatedProjectIdRef.current = savedProjectId;
            window.history.replaceState(
              null,
              "",
              `${pathnameRef.current}?projectId=${encodeURIComponent(savedProjectId)}`
            );
          }
          useCircuitStore
            .getState()
            .setSaveStatus("saved", formatSavedTime());
          if (saveResetTimerRef.current !== null) {
            window.clearTimeout(saveResetTimerRef.current);
          }
          saveResetTimerRef.current = window.setTimeout(() => {
            if (
              (!isMounted || isMounted()) &&
              useCircuitStore.getState().saveStatus === "saved"
            ) {
              useCircuitStore.getState().setSaveStatus("idle");
            }
          }, 2400);
        } else {
          useCircuitStore.getState().setSaveStatus("error");
        }
      }
    );
  }, []);

  // Load persisted project from PostgreSQL and autosave changes without re-rendering shell
  useEffect(() => {
    let active = true;
    let hydrated = false;
    let saveTimer: number | null = null;
    activeProjectId.current = requestedProjectId;

    useCircuitStore.getState().syncSfxEnabled(readStoredSfxEnabled());

    if (
      requestedProjectId &&
      justCreatedProjectIdRef.current === requestedProjectId
    ) {
      justCreatedProjectIdRef.current = null;
      useCircuitStore.getState().setProjectLoading(false);
      hydrated = true;
    } else if (isNewProject) {
      activeProjectId.current = null;
      useCircuitStore.getState().resetProject();
      useCircuitStore.getState().setProjectLoading(false);
      hydrated = true;
    } else {
      useCircuitStore
        .getState()
        .setProjectLoading(
          true,
          requestedProjectId ? "Opening project…" : "Loading workspace…"
        );

      void loadProjectFromDb(requestedProjectId ?? undefined)
        .then((saved) => {
          if (!active) return;
          if (saved) {
            activeProjectId.current = saved.id;
            useCircuitStore.getState().loadProjectData(saved);
          } else if (requestedProjectId) {
            useCircuitStore.getState().resetProject();
          } else if (!requestedProjectId) {
            activeProjectId.current = null;
            useCircuitStore.getState().resetProject();
          }
          hydrated = true;
        })
        .finally(() => {
          if (active) {
            useCircuitStore.getState().setProjectLoading(false);
          }
        });
    }

    let prev = useCircuitStore.getState();
    const unsubscribe = useCircuitStore.subscribe((next) => {
      if (!hydrated) {
        prev = next;
        return;
      }
      if (
        next.projectName === prev.projectName &&
        next.parts === prev.parts &&
        next.wires === prev.wires &&
        next.notes === prev.notes &&
        next.viewport === prev.viewport
      ) {
        prev = next;
        return;
      }
      prev = next;
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        persistCurrentProject(() => active);
      }, 600);
    });

    return () => {
      active = false;
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      if (saveResetTimerRef.current !== null) {
        window.clearTimeout(saveResetTimerRef.current);
      }
      unsubscribe();
    };
  }, [requestedProjectId, isNewProject, persistCurrentProject]);

  useEffect(() => {
    const unlock = () => warmUpSfx();
    window.addEventListener("pointerdown", unlock, { once: true, capture: true });
    window.addEventListener("keydown", unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const target = e.target as HTMLElement | null;

      const state = useCircuitStore.getState();

      if (e.key === "?") {
        e.preventDefault();
        state.setShortcutsModalOpen(!state.shortcutsModalOpen);
        return;
      }

      if (state.shortcutsModalOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          state.setShortcutsModalOpen(false);
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && (key === "s" || e.code === "KeyS")) {
        e.preventDefault();
        persistCurrentProject();
        return;
      }

      if (mod && (key === "b" || e.code === "KeyB")) {
        e.preventDefault();
        state.toggleSidebar();
        return;
      }

      if (mod && (key === "j" || e.code === "KeyJ")) {
        e.preventDefault();
        useArduinoStore.getState().togglePanel();
        return;
      }

      if (mod && (key === "z" || e.code === "KeyZ")) {
        e.preventDefault();
        if (!state.isSimulating) {
          if (e.shiftKey) {
            state.redo();
          } else {
            state.undo();
          }
        }
        return;
      }

      if (mod && (key === "y" || e.code === "KeyY")) {
        e.preventDefault();
        if (!state.isSimulating) {
          state.redo();
        }
        return;
      }

      if (mod && (key === "c" || e.code === "KeyC")) {
        e.preventDefault();
        state.copySelected();
        return;
      }

      if (mod && (key === "v" || e.code === "KeyV")) {
        e.preventDefault();
        if (!state.isSimulating) {
          state.pasteClipboard();
        }
        return;
      }

      if (mod && (key === "d" || e.code === "KeyD")) {
        if (state.selectedPartIds.length > 0) {
          e.preventDefault();
          if (!state.isSimulating) {
            state.duplicateSelected();
          }
        }
        return;
      }

      const isCanvasView =
        pathnameRef.current === "/editor" ||
        pathnameRef.current === "/schematic";

      if (mod && (key === "a" || e.code === "KeyA") && isCanvasView) {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        state.selectAll();
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (!state.isSimulating) {
          state.deleteSelected();
        }
        return;
      }

      if (!mod && (key === "r" || e.code === "KeyR")) {
        if (state.selectedPartIds.length > 0) {
          e.preventDefault();
          if (!state.isSimulating) {
            state.rotateSelected(e.shiftKey ? -90 : 90);
          }
        }
        return;
      }

      if (!mod && (key === "n" || e.code === "KeyN") && isCanvasView) {
        e.preventDefault();
        if (!state.isSimulating) {
          state.addNote();
        }
        return;
      }

      if (!mod && (key === "h" || e.code === "KeyH") && isCanvasView) {
        e.preventDefault();
        state.toggleShowNotes();
        return;
      }

      if (
        !mod &&
        isCanvasView &&
        (e.key === "1" || e.key === "2" || e.key === "3")
      ) {
        e.preventDefault();
        if (!state.isSimulating) {
          const style =
            e.key === "1" ? "orthogonal" : e.key === "2" ? "straight" : "curved";
          state.setWireStyle(style);
        }
        return;
      }

      const role = target?.getAttribute("role");
      if (
        !mod &&
        isCanvasView &&
        state.selectedPartIds.length > 0 &&
        role !== "slider" &&
        role !== "menu" &&
        role !== "menuitem" &&
        (e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight")
      ) {
        e.preventDefault();
        if (!state.isSimulating) {
          const step = e.shiftKey ? 20 : 10;
          const dx =
            e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
          const dy =
            e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
          const selSet = new Set(state.selectedPartIds);
          const moves = state.parts
            .filter((p) => selSet.has(p.id))
            .map((p) => ({ id: p.id, x: p.x + dx, y: p.y + dy }));
          if (moves.length > 0) {
            state.moveParts(moves, true);
          }
        }
        return;
      }

      if (!mod && e.code === "Space" && isCanvasView) {
        if (
          target?.tagName === "BUTTON" ||
          role === "slider" ||
          role === "menuitem"
        ) {
          return;
        }
        e.preventDefault();
        state.toggleSimulation();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [persistCurrentProject]);

  return (
    <div className="cb-app">
      {pathname === "/editor" && <Toolbar />}
      {devicesError && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "10px 16px",
            background: "#fef6f5",
            borderBottom: "1px solid #f5c2be",
            color: "#7f1d1d",
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <OctagonAlert size={16} style={{ flexShrink: 0 }} />
            <span>
              Failed to load device registry (/devices.json): {devicesError}
            </span>
          </div>
          <LoadingButton
            className="cb-file-btn"
            style={{
              color: "#7f1d1d",
              borderColor: "#f5c2be",
              background: "#ffffff",
            }}
            loading={devicesLoading}
            loadingLabel="Retrying component registry…"
            loaderVariant="ink"
            onClick={() => void loadDevices()}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </LoadingButton>
        </div>
      )}
      <main className="cb-main">
        {children}
        {viewMode !== "admin" &&
          viewMode !== "components" &&
          (projectLoading ||
            viewTransition === "circuit" ||
            viewTransition === "schematic") && (
            <CanvasLoadingOverlay
              label={
                projectLoading
                  ? projectLoadingLabel
                  : viewTransition === "schematic"
                    ? "Generating schematic…"
                    : "Loading circuit…"
              }
            />
          )}
      </main>
      <ShortcutsModal />
    </div>
  );
};
