"use client";

import { ErrorState, ErrorNotice } from "./ui/ErrorState";

import React, { useState, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Toolbar } from "./Toolbar";
import { ShortcutsModal } from "./ShortcutsModal";
import {
  CanvasLoadingOverlay,
} from "./ui/CircuitLoader";
import { useWorkbenchLayoutStore } from "../store/useWorkbenchLayoutStore";
import { useCircuitStore } from "../store/useCircuitStore";
import {
  registerActiveSimulationScheduler,
  useArduinoStore,
} from "../store/useArduinoStore";
import {
  cancelPendingSimulation,
  runSimulationAdaptive,
} from "../simulation/simulationRunner";
import { RuntimeLogger } from "../simulation/diagnostics/SimulationDiagnostics";
import { SimulationScheduler } from "../simulation/core/SimulationScheduler";
import "../simulation/microcontrollers/boards";
import { microcontrollerRegistry } from "../simulation/microcontrollers/core/MicrocontrollerRegistry";
import { resolveWorkspaceRoute } from "../config/navigation";
import { ViewMode } from "../types/circuit";
import { isEditableTarget } from "../utils/dom";
import { readStoredSfxEnabled, warmUpSfx } from "../utils/sfx";
import {
  formatSavedTime,
  hasProjectContentOrCustomName,
  loadProjectFromDb,
  createProjectSaver,
  serializeProject,
} from "../utils/storage";

export const ActiveWorkspaceShell: React.FC<{
  children: React.ReactNode;
  viewMode?: ViewMode;
  disabledBoardIds: string[];
}> = ({ children, viewMode: viewModeProp, disabledBoardIds }) => {
  const pathname = usePathname();
  const viewMode = viewModeProp ?? resolveWorkspaceRoute(pathname).viewMode ?? "circuit";
  const searchParams = useSearchParams();
  const requestedProjectId = searchParams.get("projectId");
  const isNewProject = searchParams.get("new") === "1" && !requestedProjectId;
  const pathnameRef = useRef(pathname);
  const manualSave = useRef<(() => void) | null>(null);
  const [failedId, setFailedId] = useState<string | null>();
  const [retry, setRetry] = useState(0);
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const justCreatedProjectIdRef = useRef<string | null>(null);

  const devicesError = useCircuitStore((s) => s.devicesError);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const loadDevices = useCircuitStore((s) => s.loadDevices);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const projectLoadingLabel = useCircuitStore((s) => s.projectLoadingLabel);
  const viewTransition = useCircuitStore((s) => s.viewTransition);
  const hasDisabledBoard = useCircuitStore((s) =>
    s.parts.some((part) => disabledBoardIds.includes(part.deviceId))
  );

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
        if (state.simulationPending || state.simulationResult !== null) {
          state.setSimulationResult(null);
        }
        return;
      }

      if (state.parts.some((part) => disabledBoardIds.includes(part.deviceId))) {
        useCircuitStore.setState({ isSimulating: false });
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
            if (runToken !== startRunToken || !latest.isSimulating) return;
            if (!compiledOk) {
              setSimulationError("Compilation failed. Review the compiler diagnostics before restarting simulation.");
              useWorkbenchLayoutStore.getState().setTerminalPaneVisible(true);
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
              getFirmwareArtifact: (part) =>
                useArduinoStore.getState().getCachedArtifactForPart(part),
              onSimulationResult: (result) => {
                const cur = useCircuitStore.getState();
                if (!cur.isSimulating) return;
                if (!result.running) {
                  setSimulationError(result.warnings[0]?.message ?? "Circuit could not be simulated.");
                  useCircuitStore.setState({ isSimulating: false });
                  return;
                }
                cur.setSimulationResult(result);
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
          })
          .catch((error: unknown) => {
            if (runToken !== startRunToken) return;
            setSimulationError("Simulation could not start. Review diagnostics and try starting it again.");
            // The store subscription disposes this scheduler when simulation stops.
            useCircuitStore.setState({ isSimulating: false });
            const message = error instanceof Error ? error.message : "Could not start simulation.";
            useArduinoStore.getState().appendRuntimeLog(
              new RuntimeLogger().log("error", "scheduler", message),
            );
            useWorkbenchLayoutStore.getState().setTerminalPaneVisible(true);
            useArduinoStore.setState({ panelOpen: true, activeRightTab: "diagnostics" });
          })
          .finally(() => {
            if (runToken === startRunToken) {
              useCircuitStore.getState().setSimulationPending(false);
            }
          });
        return;
      }

      startRunToken++;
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
          if (current.isSimulating) {
            current.setSimulationResult(result);
          }
        }
      );
      state.setSimulationPending(isAsync);
    };

    const safeSyncSimulation = () => {
      try { syncSimulation(); } catch {
        setSimulationError("Simulation stopped unexpectedly. Check the circuit and try starting again.");
        useCircuitStore.setState({ isSimulating: false, simulationPending: false });
      }
    };
    safeSyncSimulation();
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
        const starting = next.isSimulating && !prev.isSimulating;
        prev = next;
        if (starting) setSimulationError(null);
        safeSyncSimulation();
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
  }, [disabledBoardIds]);

  useEffect(() => {
    let active = true;
    let hydrated = false;
    let saveTimer: number | undefined;
    let resetTimer: number | undefined;
    let revision = 0;
    let dirty = false;
    let saving = false;
    let projectId = requestedProjectId;
    let save = createProjectSaver(projectId);

    function flush() {
      if (!hydrated || !dirty) return;
      window.clearTimeout(saveTimer);
      const state = useCircuitStore.getState();
      const payload = serializeProject({
        name: state.projectName, parts: state.parts, wires: state.wires,
        notes: state.notes, viewport: state.viewport,
      });
      dirty = false;
      if (!saving && !projectId && !hasProjectContentOrCustomName(payload)) return;
      saving = true;
      const version = ++revision;
      if (active) state.setSaveStatus("saving");
      void save(payload).then(id => {
        if (!active || version !== revision) return;
        saving = false;
        if (!id) {
          dirty = true;
          state.setSaveStatus("error");
          return;
        }
        if (!projectId) {
          projectId = id;
          justCreatedProjectIdRef.current = id;
          window.history.replaceState(null, "", `${pathnameRef.current}?projectId=${encodeURIComponent(id)}`);
        }
        if (dirty) { flush(); return; }
        state.setSaveStatus("saved", formatSavedTime());
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          if (useCircuitStore.getState().saveStatus === "saved") state.setSaveStatus("idle");
        }, 2400);
      });
    }

    manualSave.current = () => { if (hydrated) { dirty = true; flush(); } };
    const onVisibility = () => { if (document.hidden) flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    useCircuitStore.getState().syncSfxEnabled(readStoredSfxEnabled());

    if (
      requestedProjectId &&
      justCreatedProjectIdRef.current === requestedProjectId
    ) {
      justCreatedProjectIdRef.current = null;
      useCircuitStore.getState().setProjectLoading(false);
      hydrated = true;
    } else if (isNewProject) {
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
          setFailedId(undefined);
          if (saved) {
            projectId = saved.id;
            save = createProjectSaver(projectId);
            useCircuitStore.getState().loadProjectData(saved);
          } else {
            useCircuitStore.getState().resetProject();
          }
          hydrated = true;
        })
        .catch(() => {
          if (active) setFailedId(requestedProjectId);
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
      dirty = true;
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(flush, 600);
    });

    return () => {
      active = false;
      unsubscribe();
      manualSave.current = null;
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(saveTimer);
      window.clearTimeout(resetTimer);
      flush();
    };
  }, [requestedProjectId, isNewProject, retry]);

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
        manualSave.current?.();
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
  }, []);

  if (!isNewProject && failedId === requestedProjectId) {
    return <div className="cb-app"><ErrorState title="Project could not be opened" message="Saving is disabled until the project loads. Try again or return to your projects." onRetry={() => { setFailedId(undefined); setRetry(n => n + 1); }} backHref="/projects" backLabel="My projects" /></div>;
  }

  return (
    <div className="cb-app">
      {pathname === "/editor" && <Toolbar simulationBlocked={hasDisabledBoard} />}
      {hasDisabledBoard && !projectLoading && (
        <div role="status" className="cb-unavailable-board-notice">
          This project contains an unavailable ESP32 or Raspberry Pi Pico board.
          You can edit and save it, but simulation requires removing the unavailable board or enabling its toolchain.
        </div>
      )}
      {simulationError && <ErrorNotice title="Simulation stopped" message={simulationError} onDismiss={() => setSimulationError(null)} />}
      {devicesError && <ErrorNotice title="Component library unavailable" message="The component library could not be loaded. Retry before placing new parts." onRetry={() => void loadDevices()} retrying={devicesLoading} />}
      <main className="cb-main">
        {children}
        {viewMode !== "components" &&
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
