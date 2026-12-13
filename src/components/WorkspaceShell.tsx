"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { OctagonAlert, RefreshCw } from "lucide-react";
import { TopBar } from "./TopBar";
import { Toolbar } from "./Toolbar";
import { ShortcutsModal } from "./ShortcutsModal";
import { useCircuitStore } from "../store/useCircuitStore";
import { solveCircuit } from "../simulation/mnaSolver";
import { ViewMode } from "../types/circuit";
import { isEditableTarget } from "../utils/dom";
import { readStoredSfxEnabled, warmUpSfx } from "../utils/sfx";
import {
  downloadProjectJson,
  formatSavedTime,
  loadFromLocalStorage,
  saveToLocalStorage,
  serializeProject,
} from "../utils/storage";

function pathnameToViewMode(pathname: string): ViewMode {
  if (pathname === "/schematic") return "schematic";
  if (pathname === "/components") return "components";
  if (pathname === "/admin") return "admin";
  return "circuit";
}

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  const projectName = useCircuitStore((s) => s.projectName);
  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const notes = useCircuitStore((s) => s.notes);
  const viewport = useCircuitStore((s) => s.viewport);
  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const devicesError = useCircuitStore((s) => s.devicesError);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const loadDevices = useCircuitStore((s) => s.loadDevices);
  const isSimulating = useCircuitStore((s) => s.isSimulating);

  useEffect(() => {
    pathnameRef.current = pathname;
    useCircuitStore.getState().setViewMode(pathnameToViewMode(pathname));
  }, [pathname]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    if (!isSimulating) {
      useCircuitStore.getState().setSimulationResult(null);
      return;
    }
    const result = solveCircuit(projectName, parts, wires, deviceMap);
    useCircuitStore.getState().setSimulationResult(result);
  }, [isSimulating, projectName, parts, wires, deviceMap]);

  useEffect(() => {
    useCircuitStore.getState().syncSfxEnabled(readStoredSfxEnabled());
    const saved = loadFromLocalStorage();
    if (saved) {
      useCircuitStore.getState().loadProjectData(saved);
    }
  }, []);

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
    const timer = window.setTimeout(() => {
      const payload = serializeProject({
        name: projectName,
        parts,
        wires,
        notes,
        viewport,
      });
      saveToLocalStorage(payload);
      useCircuitStore.getState().setLastSavedAt(formatSavedTime());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [projectName, parts, wires, notes, viewport]);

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
        const payload = serializeProject({
          name: state.projectName,
          parts: state.parts,
          wires: state.wires,
          notes: state.notes,
          viewport: state.viewport,
        });
        downloadProjectJson(payload);
        state.setLastSavedAt(formatSavedTime());
        state.markManualSave();
        return;
      }

      if (mod && (key === "b" || e.code === "KeyB")) {
        e.preventDefault();
        state.toggleSidebar();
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
        pathnameRef.current === "/" || pathnameRef.current === "/schematic";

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

  return (
    <div className="cb-app">
      <TopBar />
      {pathname === "/" && <Toolbar />}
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
          <button
            type="button"
            className="cb-file-btn"
            style={{
              color: "#7f1d1d",
              borderColor: "#f5c2be",
              background: "#ffffff",
            }}
            disabled={devicesLoading}
            onClick={() => void loadDevices()}
          >
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      )}
      <main className="cb-main">{children}</main>
      <ShortcutsModal />
    </div>
  );
};
