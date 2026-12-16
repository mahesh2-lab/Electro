"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Cable,
  Check,
  ChevronDown,
  ClipboardPaste,
  Code2,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  LayoutPanelLeft,
  Maximize2,
  Minus,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Spline,
  Square,
  StepForward,
  StickyNote,
  Terminal,
  Trash2,
  Undo2,
} from "lucide-react";
import { microcontrollerRegistry } from "../simulation/microcontrollers/core/MicrocontrollerRegistry";
import "../simulation/microcontrollers/arduino/boards/ArduinoUno";
import { useArduinoStore } from "../store/useArduinoStore";
import { useCircuitStore, WIRE_COLORS } from "../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../store/useWorkbenchLayoutStore";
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
  const hasMcu = useCircuitStore((s) =>
    s.parts.some((p) =>
      microcontrollerRegistry.isMicrocontrollerDevice(p.deviceId)
    )
  );
  const panelOpen = useArduinoStore((s) => s.panelOpen);
  const openPanel = useArduinoStore((s) => s.openPanel);
  const closePanel = useArduinoStore((s) => s.closePanel);
  const togglePanel = useArduinoStore((s) => s.togglePanel);
  const isSimPaused = useArduinoStore((s) => s.isSimPaused);
  const pauseMcuSimulation = useArduinoStore((s) => s.pauseMcuSimulation);
  const resumeMcuSimulation = useArduinoStore((s) => s.resumeMcuSimulation);
  const resetMcuSimulation = useArduinoStore((s) => s.resetMcuSimulation);
  const stepMcuSimulation = useArduinoStore((s) => s.stepMcuSimulation);

  const sidebarOpen = useCircuitStore((s) => s.sidebarOpen);
  const toggleSidebar = useCircuitStore((s) => s.toggleSidebar);

  const componentsDock = useWorkbenchLayoutStore((s) => s.componentsDock);
  const arduinoDock = useWorkbenchLayoutStore((s) => s.arduinoDock);
  const arduinoMaximized = useWorkbenchLayoutStore((s) => s.arduinoMaximized);
  const showTerminalPane = useWorkbenchLayoutStore((s) => s.showTerminalPane);
  const setComponentsDock = useWorkbenchLayoutStore((s) => s.setComponentsDock);
  const setArduinoDock = useWorkbenchLayoutStore((s) => s.setArduinoDock);
  const toggleArduinoMaximized = useWorkbenchLayoutStore(
    (s) => s.toggleArduinoMaximized
  );
  const toggleTerminalPane = useWorkbenchLayoutStore(
    (s) => s.toggleTerminalPane
  );
  const resetLayout = useWorkbenchLayoutStore((s) => s.resetLayout);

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
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const colorWrapRef = useRef<HTMLDivElement>(null);
  const viewWrapRef = useRef<HTMLDivElement>(null);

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
      if (
        viewWrapRef.current &&
        !viewWrapRef.current.contains(e.target as Node)
      ) {
        setViewMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setColorMenuOpen(false);
        setViewMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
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
        <div className="cb-view-menu-wrap" ref={viewWrapRef}>
          <button
            type="button"
            className={`cb-file-btn ${viewMenuOpen ? "active" : ""}`}
            aria-label="View docks and layout"
            aria-expanded={viewMenuOpen}
            title="Show, hide, or rearrange workspace docks"
            onClick={() => setViewMenuOpen((v) => !v)}
          >
            <LayoutPanelLeft size={14} strokeWidth={1.75} />
            <span>View</span>
            <ChevronDown size={13} strokeWidth={1.75} />
          </button>

          {viewMenuOpen && (
            <div
              className="cb-view-popover"
              role="menu"
              aria-label="Workspace docks"
            >
              <div className="cb-view-section-label">Panels</div>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={sidebarOpen}
                className="cb-view-row"
                onClick={toggleSidebar}
              >
                <span className="cb-view-row-left">
                  <PanelRight size={14} strokeWidth={1.75} className="cb-view-icon" />
                  <span className="cb-view-label">Components</span>
                </span>
                <span className="cb-view-row-right">
                  <kbd className="cb-context-kbd">Ctrl+B</kbd>
                  <span
                    className={`cb-view-switch ${sidebarOpen ? "on" : ""}`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {sidebarOpen && (
                <div className="cb-view-subrow">
                  <span className="cb-view-sublabel">Side</span>
                  <div className="cb-view-seg" role="group" aria-label="Components dock side">
                    <button
                      type="button"
                      className={`cb-view-seg-btn ${componentsDock === "left" ? "active" : ""}`}
                      onClick={() => setComponentsDock("left")}
                    >
                      <PanelLeft size={11} strokeWidth={1.85} />
                      <span>Left</span>
                    </button>
                    <button
                      type="button"
                      className={`cb-view-seg-btn ${componentsDock === "right" ? "active" : ""}`}
                      onClick={() => setComponentsDock("right")}
                    >
                      <PanelRight size={11} strokeWidth={1.85} />
                      <span>Right</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={panelOpen}
                className="cb-view-row"
                onClick={togglePanel}
              >
                <span className="cb-view-row-left">
                  <Code2 size={14} strokeWidth={1.75} className="cb-view-icon" />
                  <span className="cb-view-label">Arduino Code</span>
                </span>
                <span className="cb-view-row-right">
                  <kbd className="cb-context-kbd">Ctrl+J</kbd>
                  <span
                    className={`cb-view-switch ${panelOpen ? "on" : ""}`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {panelOpen && (
                <div className="cb-view-subgroup">
                  <div className="cb-view-subrow">
                    <span className="cb-view-sublabel">Position</span>
                    <div className="cb-view-seg" role="group" aria-label="Arduino Code dock position">
                      <button
                        type="button"
                        className={`cb-view-seg-btn icon-only ${arduinoDock === "left" ? "active" : ""}`}
                        onClick={() => setArduinoDock("left")}
                        title="Dock Left"
                        aria-label="Dock Left"
                      >
                        <PanelLeft size={12} strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        className={`cb-view-seg-btn icon-only ${arduinoDock === "bottom" ? "active" : ""}`}
                        onClick={() => setArduinoDock("bottom")}
                        title="Dock Bottom"
                        aria-label="Dock Bottom"
                      >
                        <PanelBottom size={12} strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        className={`cb-view-seg-btn icon-only ${arduinoDock === "right" ? "active" : ""}`}
                        onClick={() => setArduinoDock("right")}
                        title="Dock Right"
                        aria-label="Dock Right"
                      >
                        <PanelRight size={12} strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        className={`cb-view-seg-btn icon-only ${arduinoDock === "top" ? "active" : ""}`}
                        onClick={() => setArduinoDock("top")}
                        title="Dock Top"
                        aria-label="Dock Top"
                      >
                        <PanelTop size={12} strokeWidth={1.85} />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showTerminalPane}
                    className="cb-view-row compact"
                    onClick={toggleTerminalPane}
                  >
                    <span className="cb-view-row-left">
                      <Terminal size={13} strokeWidth={1.75} className="cb-view-icon" />
                      <span className="cb-view-label">Serial Monitor</span>
                    </span>
                    <span className="cb-view-row-right">
                      <span
                        className={`cb-view-switch ${showTerminalPane ? "on" : ""}`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={arduinoMaximized}
                    className="cb-view-row compact"
                    onClick={toggleArduinoMaximized}
                  >
                    <span className="cb-view-row-left">
                      <Maximize2 size={13} strokeWidth={1.75} className="cb-view-icon" />
                      <span className="cb-view-label">Maximize Panel</span>
                    </span>
                    <span className="cb-view-row-right">
                      <span
                        className={`cb-view-switch ${arduinoMaximized ? "on" : ""}`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                </div>
              )}

              <div className="cb-context-divider" />

              <button
                type="button"
                role="menuitem"
                className="cb-view-row"
                onClick={() => {
                  const anyVisible = sidebarOpen || panelOpen;
                  if (anyVisible) {
                    if (sidebarOpen) toggleSidebar();
                    if (panelOpen) closePanel();
                  } else {
                    if (!sidebarOpen) toggleSidebar();
                    openPanel();
                  }
                  setViewMenuOpen(false);
                }}
              >
                <span className="cb-view-row-left">
                  {sidebarOpen || panelOpen ? (
                    <EyeOff size={14} strokeWidth={1.75} className="cb-view-icon" />
                  ) : (
                    <Eye size={14} strokeWidth={1.75} className="cb-view-icon" />
                  )}
                  <span className="cb-view-label">
                    {sidebarOpen || panelOpen
                      ? "Hide All Panels"
                      : "Show All Panels"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                className="cb-view-row"
                onClick={() => {
                  resetLayout();
                  setViewMenuOpen(false);
                }}
              >
                <span className="cb-view-row-left">
                  <RotateCcw size={14} strokeWidth={1.75} className="cb-view-icon" />
                  <span className="cb-view-label">Reset Layout</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {hasMcu && (
          <button
            type="button"
            className={`cb-file-btn ${panelOpen ? "active" : ""}`}
            onClick={togglePanel}
            title="Toggle Arduino Code & Serial Monitor"
            aria-pressed={panelOpen}
          >
            <Code2 size={14} strokeWidth={1.75} />
            <span>Code</span>
          </button>
        )}
        {isSimulating && hasMcu && (
          <div className="cb-tool-cluster" aria-label="MCU execution controls">
            <button
              type="button"
              className="cb-tool-btn"
              title={isSimPaused ? "Resume MCU" : "Pause MCU"}
              aria-label={isSimPaused ? "Resume MCU" : "Pause MCU"}
              onClick={() =>
                void (isSimPaused ? resumeMcuSimulation() : pauseMcuSimulation())
              }
            >
              {isSimPaused ? (
                <Play size={14} strokeWidth={1.75} />
              ) : (
                <Pause size={14} strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              className="cb-tool-btn"
              title="Step 1 AVR Instruction"
              aria-label="Step 1 AVR Instruction"
              onClick={() => void stepMcuSimulation()}
            >
              <StepForward size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="cb-tool-btn"
              title="Reset MCU"
              aria-label="Reset MCU"
              onClick={() => void resetMcuSimulation()}
            >
              <RotateCcw size={14} strokeWidth={1.75} />
            </button>
          </div>
        )}
        {isSimulating && (
          <span
            className="cb-status-pill cb-status-pill--sim"
            role="status"
            aria-live="polite"
          >
            <ThreeNodeLoader decorative variant="sim" />
            <span>{isSimPaused ? "Simulation paused." : "Simulation running."}</span>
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
