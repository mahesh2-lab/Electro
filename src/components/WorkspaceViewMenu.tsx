"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  Code2,
  Eye,
  EyeOff,
  LayoutPanelLeft,
  Maximize2,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Terminal,
} from "lucide-react";
import { useArduinoStore } from "../store/useArduinoStore";
import { useCircuitStore } from "../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../store/useWorkbenchLayoutStore";
import { ArduinoDockButtons } from "./arduino/ArduinoDockButtons";
import { ControlPopover } from "./ui/ControlPopover";

export function WorkspaceViewMenu() {
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewTrigger = useRef<HTMLButtonElement>(null);
  const panelOpen = useArduinoStore((s) => s.panelOpen);
  const openPanel = useArduinoStore((s) => s.openPanel);
  const closePanel = useArduinoStore((s) => s.closePanel);
  const togglePanel = useArduinoStore((s) => s.togglePanel);

  const sidebarOpen = useCircuitStore((s) => s.sidebarOpen);
  const toggleSidebar = useCircuitStore((s) => s.toggleSidebar);

  const componentsDock = useWorkbenchLayoutStore((s) => s.componentsDock);
  const arduinoMaximized = useWorkbenchLayoutStore((s) => s.arduinoMaximized);
  const showTerminalPane = useWorkbenchLayoutStore((s) => s.showTerminalPane);
  const setComponentsDock = useWorkbenchLayoutStore((s) => s.setComponentsDock);
  const toggleArduinoMaximized = useWorkbenchLayoutStore(
    (s) => s.toggleArduinoMaximized
  );
  const toggleTerminalPane = useWorkbenchLayoutStore(
    (s) => s.toggleTerminalPane
  );
  const resetLayout = useWorkbenchLayoutStore((s) => s.resetLayout);

  return (
    <div className="cb-topbar-workspace-menu cb-view-menu-wrap">
      <button
        type="button"
        className={`cb-file-btn ${viewMenuOpen ? "active" : ""}`}
        ref={viewTrigger}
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
        <ControlPopover
          className="cb-view-popover"
          trigger={viewTrigger}
          setOpen={setViewMenuOpen}
          label="Workspace docks"
        >
          <div className="cb-view-section-label">Panels</div>

          <button
            type="button"
            aria-pressed={sidebarOpen}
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
                  aria-pressed={componentsDock === "left"}
                  className={`cb-view-seg-btn ${componentsDock === "left" ? "active" : ""}`}
                  onClick={() => setComponentsDock("left")}
                >
                  <PanelLeft size={11} strokeWidth={1.85} />
                  <span>Left</span>
                </button>
                <button
                  type="button"
                  aria-pressed={componentsDock === "right"}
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
            aria-pressed={panelOpen}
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
                <ArduinoDockButtons />
              </div>

              <button
                type="button"
                aria-pressed={showTerminalPane}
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
                aria-pressed={arduinoMaximized}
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
        </ControlPopover>
      )}
    </div>
  );
}
