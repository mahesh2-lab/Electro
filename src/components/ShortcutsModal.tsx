"use client";

import React, { useEffect } from "react";
import { Keyboard, X } from "lucide-react";
import { useCircuitStore } from "../store/useCircuitStore";

interface ShortcutEntry {
  keys: string;
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Selection & Edit",
    items: [
      { keys: "Ctrl+A", label: "Select all components & wires" },
      { keys: "Ctrl+C", label: "Copy selected" },
      { keys: "Ctrl+V", label: "Paste" },
      { keys: "Ctrl+D", label: "Duplicate selected" },
      { keys: "Del / Backspace", label: "Delete selected" },
      { keys: "Ctrl+Z", label: "Undo" },
      { keys: "Ctrl+Y / Ctrl+Shift+Z", label: "Redo" },
      { keys: "Esc", label: "Cancel wire / Clear selection" },
    ],
  },
  {
    title: "Components & Wiring",
    items: [
      { keys: "R", label: "Rotate selected 90° CW" },
      { keys: "Shift+R", label: "Rotate selected 90° CCW" },
      { keys: "Arrow keys", label: "Nudge selected (10px grid)" },
      { keys: "Shift+Arrows", label: "Nudge selected (20px grid)" },
      {
        keys: "1 / 2 / 3",
        label: "Wire style: Orthogonal / Straight / Curved",
      },
      { keys: "N", label: "Add sticky note" },
      { keys: "H", label: "Show / Hide notes" },
    ],
  },
  {
    title: "Simulation & Workspace",
    items: [
      { keys: "Space", label: "Start / Stop simulation" },
      { keys: "F", label: "Zoom to fit circuit" },
      { keys: "+ / -", label: "Zoom in / out" },
      { keys: "0", label: "Reset zoom to 100%" },
      { keys: "Ctrl+S", label: "Save project JSON" },
      { keys: "Ctrl+B", label: "Toggle components sidebar" },
      { keys: "?", label: "Open keyboard shortcuts" },
    ],
  },
  {
    title: "Canvas & Dials",
    items: [
      { keys: "Right-click", label: "Open context menu" },
      { keys: "Shift+Click", label: "Add / toggle multi-selection" },
      { keys: "Shift+Drag", label: "Marquee box select" },
      { keys: "Double-click wire", label: "Insert bend point on wire" },
      {
        keys: "Wheel on dial",
        label: "Fine-tune Power Supply / Potentiometer",
      },
      { keys: "Focus dial + Arrows", label: "Step dial (Shift for fine step)" },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const open = useCircuitStore((s) => s.shortcutsModalOpen);
  const setOpen = useCircuitStore((s) => s.setShortcutsModalOpen);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div className="cb-modal-backdrop" onClick={() => setOpen(false)}>
      <div
        className="cb-modal cb-shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cb-shortcuts-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Keyboard size={16} style={{ color: "var(--text-secondary)" }} />
            <h3 id="cb-shortcuts-title" className="cb-modal-title">
              Keyboard Shortcuts
            </h3>
          </div>
          <button
            type="button"
            className="cb-tool-btn"
            onClick={() => setOpen(false)}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="cb-modal-body cb-shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="cb-shortcuts-group">
              <h4 className="cb-shortcuts-group-title">{group.title}</h4>
              <div className="cb-shortcuts-list">
                {group.items.map((item) => (
                  <div key={item.keys} className="cb-shortcuts-row">
                    <span className="cb-shortcuts-label">{item.label}</span>
                    <kbd className="cb-context-kbd">{item.keys}</kbd>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
