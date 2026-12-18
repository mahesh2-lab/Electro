"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  useWorkbenchLayoutStore,
  type PanelDockPosition,
  type SidebarDockPosition,
} from "../store/useWorkbenchLayoutStore";
import { readStoredSfxEnabled, setSfxEnabledState } from "../utils/sfx";

const COMPONENTS_DOCK_OPTIONS: ReadonlyArray<{ value: SidebarDockPosition; label: string }> = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

const ARDUINO_DOCK_OPTIONS: ReadonlyArray<{ value: PanelDockPosition; label: string }> = [
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

const sfxListeners = new Set<() => void>();

function subscribeSfx(listener: () => void) {
  sfxListeners.add(listener);
  return () => {
    sfxListeners.delete(listener);
  };
}

function getSfxSnapshot() {
  return readStoredSfxEnabled();
}

function getSfxServerSnapshot() {
  return true;
}

const emptySubscribe = () => () => {};

const EDITOR_SHORTCUTS = [
  { keys: "R", action: "Rotate selected component" },
  { keys: "Delete / Backspace", action: "Remove selected part or wire" },
  { keys: "Ctrl / ⌘ + Z", action: "Undo last change" },
  { keys: "Ctrl / ⌘ + Shift + Z", action: "Redo change" },
  { keys: "Space + Drag", action: "Pan the circuit canvas" },
  { keys: "Esc", action: "Cancel wiring or clear selection" },
] as const;

export function WorkspaceSettings() {
  const sfxEnabled = useSyncExternalStore(
    subscribeSfx,
    getSfxSnapshot,
    getSfxServerSnapshot,
  );
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [layoutResetNote, setLayoutResetNote] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const componentsDock = useWorkbenchLayoutStore((s) => s.componentsDock);
  const arduinoDock = useWorkbenchLayoutStore((s) => s.arduinoDock);
  const hydrateLayout = useWorkbenchLayoutStore((s) => s.hydrateLayout);
  const setComponentsDock = useWorkbenchLayoutStore((s) => s.setComponentsDock);
  const setArduinoDock = useWorkbenchLayoutStore((s) => s.setArduinoDock);
  const resetLayout = useWorkbenchLayoutStore((s) => s.resetLayout);

  useEffect(() => {
    hydrateLayout();
  }, [hydrateLayout]);

  useEffect(() => {
    if (!layoutResetNote) return;
    const timer = window.setTimeout(() => setLayoutResetNote(false), 2000);
    return () => window.clearTimeout(timer);
  }, [layoutResetNote]);

  function toggleSfx() {
    setSfxEnabledState(!sfxEnabled, true);
    sfxListeners.forEach((listener) => listener());
  }

  function handleResetLayout() {
    resetLayout();
    setLayoutResetNote(true);
  }

  const effectiveComponentsDock = mounted ? componentsDock : "right";
  const effectiveArduinoDock = mounted ? arduinoDock : "bottom";

  return (
    <section className="cb-settings-section" aria-labelledby="cb-workspace-heading">
      <div className="cb-settings-section-head">
        <h2 id="cb-workspace-heading">Workspace</h2>
        <span className="cb-settings-section-note">Saved in this browser</span>
      </div>

      <div className="cb-settings-card">
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span id="cb-sfx-label" className="cb-settings-row-label">
              Sound effects
            </span>
            <p className="cb-settings-row-desc">
              Subtle tactile clicks when wiring, placing parts, and toggling switches.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className="cb-settings-switch"
            aria-labelledby="cb-sfx-label"
            aria-checked={sfxEnabled}
            onClick={toggleSfx}
          />
        </div>

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span id="cb-comp-dock-label" className="cb-settings-row-label">
              Component panel
            </span>
            <p className="cb-settings-row-desc">
              Default side for the component library inside the circuit editor.
            </p>
          </div>
          <div
            className="cb-settings-segmented"
            role="group"
            aria-labelledby="cb-comp-dock-label"
          >
            {COMPONENTS_DOCK_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={effectiveComponentsDock === option.value ? "is-active" : undefined}
                aria-pressed={effectiveComponentsDock === option.value}
                onClick={() => setComponentsDock(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span id="cb-arduino-dock-label" className="cb-settings-row-label">
              Code &amp; serial dock
            </span>
            <p className="cb-settings-row-desc">
              Where the code editor and serial monitor open by default.
            </p>
          </div>
          <div
            className="cb-settings-segmented"
            role="group"
            aria-labelledby="cb-arduino-dock-label"
          >
            {ARDUINO_DOCK_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={effectiveArduinoDock === option.value ? "is-active" : undefined}
                aria-pressed={effectiveArduinoDock === option.value}
                onClick={() => setArduinoDock(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Editor panel layout</span>
            <p className="cb-settings-row-desc">
              Restore default dock positions, split ratios, and panel widths.
            </p>
          </div>
          <div className="cb-settings-row-control">
            {layoutResetNote && (
              <span className="cb-settings-status" role="status">
                Reset
              </span>
            )}
            <button
              type="button"
              className="cb-settings-btn"
              onClick={handleResetLayout}
            >
              Reset layout
            </button>
          </div>
        </div>

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Keyboard shortcuts</span>
            <p className="cb-settings-row-desc">
              Quick reference for navigating and editing circuits.
            </p>
          </div>
          <button
            type="button"
            className="cb-settings-btn"
            aria-expanded={shortcutsOpen}
            aria-controls="cb-shortcuts-panel"
            onClick={() => setShortcutsOpen((open) => !open)}
          >
            {shortcutsOpen ? "Hide" : "Show"}
          </button>
        </div>

        {shortcutsOpen && (
          <div id="cb-shortcuts-panel" className="cb-settings-shortcuts">
            {EDITOR_SHORTCUTS.map((item) => (
              <div className="cb-settings-shortcut-row" key={item.keys}>
                <span>{item.action}</span>
                <kbd>{item.keys}</kbd>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
