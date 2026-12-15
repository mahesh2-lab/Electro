"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Cable,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  Minus,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Spline,
  Square,
  StickyNote,
  Trash2,
  Undo2,
} from "lucide-react";
import { useCircuitStore, WIRE_COLORS } from "../store/useCircuitStore";
import { WireStyle } from "../types/circuit";
import { LoadingButton, ThreeNodeLoader } from "./ui/CircuitLoader";

const WIRE_STYLE_OPTIONS: {
  id: WireStyle;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "orthogonal",
    label: "Ortho",
    shortcut: "1",
    icon: <CornerDownRight size={14} strokeWidth={1.75} />,
  },
  {
    id: "straight",
    label: "Straight",
    shortcut: "2",
    icon: <Minus size={14} strokeWidth={1.75} />,
  },
  {
    id: "curved",
    label: "Curved",
    shortcut: "3",
    icon: <Spline size={14} strokeWidth={1.75} />,
  },
];

export const Toolbar: React.FC = React.memo(() => {
  const wireColor = useCircuitStore((s) => s.wireColor);
  const setWireColor = useCircuitStore((s) => s.setWireColor);
  const wireStyle = useCircuitStore((s) => s.wireStyle);
  const setWireStyle = useCircuitStore((s) => s.setWireStyle);
  const showNotes = useCircuitStore((s) => s.showNotes);
  const toggleShowNotes = useCircuitStore((s) => s.toggleShowNotes);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const simulationPending = useCircuitStore((s) => s.simulationPending);
  const toggleSimulation = useCircuitStore((s) => s.toggleSimulation);

  const hasSelection = useCircuitStore(
    (s) =>
      s.selectedPartIds.length > 0 ||
      s.selectedWireIds.length > 0 ||
      s.selectedNoteId !== null,
  );
  const hasPartSelection = useCircuitStore((s) => s.selectedPartIds.length > 0);
  const canPaste = useCircuitStore((s) => Boolean(s.clipboard?.parts.length));
  const lastCopiedAt = useCircuitStore((s) => s.lastCopiedAt);
  const canUndo = useCircuitStore((s) => s.past.length > 0);
  const canRedo = useCircuitStore((s) => s.future.length > 0);

  const copySelected = useCircuitStore((s) => s.copySelected);
  const pasteClipboard = useCircuitStore((s) => s.pasteClipboard);
  const deleteSelected = useCircuitStore((s) => s.deleteSelected);
  const undo = useCircuitStore((s) => s.undo);
  const redo = useCircuitStore((s) => s.redo);
  const addNote = useCircuitStore((s) => s.addNote);
  const rotateSelected = useCircuitStore((s) => s.rotateSelected);

  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const colorWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lastCopiedAt) return;
    const showTimer = window.setTimeout(() => setJustCopied(true), 0);
    const hideTimer = window.setTimeout(() => setJustCopied(false), 1100);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [lastCopiedAt]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        colorWrapRef.current &&
        !colorWrapRef.current.contains(e.target as Node)
      ) {
        setColorMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div className="cb-toolbar" role="toolbar" aria-label="Circuit tools">
      <div className="cb-toolbar-group">
        <div className="cb-tool-cluster" aria-label="Clipboard and delete">
          <button
            type="button"
            className={`cb-tool-btn ${justCopied ? "confirmed" : ""}`}
            title={justCopied ? "Copied" : "Copy (Ctrl+C)"}
            aria-label={justCopied ? "Copied" : "Copy"}
            disabled={!hasPartSelection}
            onClick={copySelected}
          >
            {justCopied ? (
              <Check size={15} strokeWidth={2.2} />
            ) : (
              <Copy size={15} strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            title="Paste (Ctrl+V)"
            aria-label="Paste"
            disabled={isSimulating || !canPaste}
            onClick={pasteClipboard}
          >
            <ClipboardPaste size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="cb-tool-btn cb-tool-btn-danger"
            title="Delete (Delete)"
            aria-label="Delete selected"
            disabled={isSimulating || !hasSelection}
            onClick={deleteSelected}
          >
            <Trash2 size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cb-tool-cluster" aria-label="Undo and redo">
          <button
            type="button"
            className="cb-tool-btn"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={isSimulating || !canUndo}
            onClick={undo}
          >
            <Undo2 size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            disabled={isSimulating || !canRedo}
            onClick={redo}
          >
            <Redo2 size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cb-tool-cluster" aria-label="Transform">
          <button
            type="button"
            className="cb-tool-btn"
            title="Rotate 90° CCW (Shift+R)"
            aria-label="Rotate counter-clockwise"
            disabled={isSimulating || !hasPartSelection}
            onClick={() => rotateSelected(-90)}
          >
            <RotateCcw size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            title="Rotate 90° CW (R)"
            aria-label="Rotate clockwise"
            disabled={isSimulating || !hasPartSelection}
            onClick={() => rotateSelected(90)}
          >
            <RotateCw size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cb-tool-cluster" aria-label="Notes">
          <button
            type="button"
            className="cb-tool-btn"
            title="Add Note (N)"
            disabled={isSimulating}
            onClick={() => addNote()}
          >
            <StickyNote size={15} strokeWidth={1.75} />
            <span>Note</span>
          </button>
          <button
            type="button"
            className={`cb-tool-btn ${showNotes ? "active" : ""}`}
            title={showNotes ? "Hide Notes (H)" : "Show Notes (H)"}
            aria-label={showNotes ? "Hide Notes" : "Show Notes"}
            onClick={toggleShowNotes}
          >
            {showNotes ? (
              <Eye size={15} strokeWidth={1.75} />
            ) : (
              <EyeOff size={15} strokeWidth={1.75} />
            )}
          </button>
        </div>

        <div className="cb-color-picker-wrap" ref={colorWrapRef}>
          <button
            type="button"
            className="cb-color-trigger"
            title="Wire Color"
            aria-label="Wire color"
            aria-expanded={!isSimulating && colorMenuOpen}
            disabled={isSimulating}
            onClick={() => setColorMenuOpen((v) => !v)}
          >
            <Cable size={14} strokeWidth={1.75} />
            <span
              className="cb-color-swatch"
              style={{ background: wireColor }}
            />
            <span>Wire</span>
            <ChevronDown size={13} strokeWidth={1.75} />
          </button>
          {!isSimulating && colorMenuOpen && (
            <div className="cb-color-popover">
              {WIRE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`cb-color-dot ${wireColor === c ? "selected" : ""}`}
                  style={{ background: c }}
                  onClick={() => {
                    setWireColor(c);
                    setColorMenuOpen(false);
                  }}
                  aria-label={`Select wire color ${c}`}
                />
              ))}
            </div>
          )}
        </div>

        <div
          className="cb-segmented-control"
          role="radiogroup"
          aria-label="Wire style"
        >
          {WIRE_STYLE_OPTIONS.map((opt) => {
            const active = wireStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-wire-style={opt.id}
                className={`cb-seg-btn ${active ? "active" : ""}`}
                title={`${opt.label} routing (${opt.shortcut})`}
                disabled={isSimulating}
                onClick={() => setWireStyle(opt.id)}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="cb-toolbar-group">
        {isSimulating && (
          <span
            className="cb-status-pill cb-status-pill--sim"
            role="status"
            aria-live="polite"
          >
            <ThreeNodeLoader decorative variant="sim" />
            <span>Simulation running.</span>
          </span>
        )}
        <LoadingButton
          className={`cb-sim-btn ${isSimulating ? "running" : ""}`}
          loading={simulationPending}
          loadingLabel="Running simulation…"
          loaderVariant="inverse"
          title={
            isSimulating
              ? "Stop Simulation (Space)"
              : "Start Simulation (Space)"
          }
          onClick={toggleSimulation}
        >
          {isSimulating ? (
            <Square size={12} fill="currentColor" strokeWidth={1.75} />
          ) : (
            <Play size={13} fill="#4ade80" color="#4ade80" strokeWidth={1.75} />
          )}
          <span>{isSimulating ? "Stop Simulation" : "Start Simulation"}</span>
        </LoadingButton>
      </div>
    </div>
  );
});
Toolbar.displayName = "Toolbar";
