"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  Maximize2,
  MousePointerClick,
  Play,
  Power,
  Redo2,
  RotateCcw,
  RotateCw,
  Route,
  SlidersHorizontal,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { microcontrollerRegistry } from '../simulation/microcontrollers/core/MicrocontrollerRegistry';
import '../simulation/microcontrollers/boards';
import { getDevicePins } from '../registry/deviceLoader';
import { useArduinoStore } from '../store/useArduinoStore';
import { useCircuitStore, WIRE_COLORS } from '../store/useCircuitStore';
import { PlacedPart, WireStyle } from '../types/circuit';
import {
  getPinWorldPos,
  insertBendPointInNearestSegment,
  snapToGrid,
} from '../utils/geometry';
import { playSfx } from '../utils/sfx';

export interface WorkspaceContextMenuState {
  kind: 'canvas' | 'part' | 'wire' | 'note';
  clientX: number;
  clientY: number;
  worldX: number;
  worldY: number;
  partId?: string;
  wireId?: string;
  noteId?: string;
}

interface WorkspaceContextMenuProps {
  menu: WorkspaceContextMenuState | null;
  containerRect: DOMRect | null;
  onClose: (restoreFocus?: boolean) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomToFit: () => void;
}

const NOTE_SWATCHES = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff'];
const WIRE_STYLES: { id: WireStyle; label: string }[] = [
  { id: 'orthogonal', label: 'Orthogonal' },
  { id: 'straight', label: 'Straight' },
  { id: 'curved', label: 'Curved' },
];

const MenuItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ icon, label, shortcut, danger, disabled, onClick }) => (
  <button
    type="button"
    role="menuitem"
    tabIndex={-1}
    className={`cb-context-item${danger ? ' danger' : ''}`}
    disabled={disabled}
    onClick={onClick}
  >
    {icon}
    <span>{label}</span>
    {shortcut && <kbd className="cb-context-kbd">{shortcut}</kbd>}
  </button>
);

export const WorkspaceContextMenu: React.FC<WorkspaceContextMenuProps> = ({
  menu,
  containerRect,
  onClose,
  onZoomIn,
  onZoomOut,
  onZoomToFit,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const notes = useCircuitStore((s) => s.notes);
  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const selectedPartIds = useCircuitStore((s) => s.selectedPartIds);
  const selectedWireIds = useCircuitStore((s) => s.selectedWireIds);
  const clipboard = useCircuitStore((s) => s.clipboard);
  const past = useCircuitStore((s) => s.past);
  const future = useCircuitStore((s) => s.future);
  const showNotes = useCircuitStore((s) => s.showNotes);
  const isSimulating = useCircuitStore((s) => s.isSimulating);

  const rotateSelected = useCircuitStore((s) => s.rotateSelected);
  const duplicateSelected = useCircuitStore((s) => s.duplicateSelected);
  const copySelected = useCircuitStore((s) => s.copySelected);
  const pasteClipboard = useCircuitStore((s) => s.pasteClipboard);
  const deleteSelected = useCircuitStore((s) => s.deleteSelected);
  const selectAll = useCircuitStore((s) => s.selectAll);
  const clearSelection = useCircuitStore((s) => s.clearSelection);
  const reformatWires = useCircuitStore((s) => s.reformatWires);
  const updatePartProperty = useCircuitStore((s) => s.updatePartProperty);
  const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);
  const setSelectedWireStyle = useCircuitStore((s) => s.setSelectedWireStyle);
  const setSelectedWireColor = useCircuitStore((s) => s.setSelectedWireColor);
  const addNote = useCircuitStore((s) => s.addNote);
  const updateNote = useCircuitStore((s) => s.updateNote);
  const toggleShowNotes = useCircuitStore((s) => s.toggleShowNotes);
  const toggleSimulation = useCircuitStore((s) => s.toggleSimulation);
  const undo = useCircuitStore((s) => s.undo);
  const redo = useCircuitStore((s) => s.redo);

  useLayoutEffect(() => {
    if (!menu || !containerRect) return;
    const el = menuRef.current;
    const w = el?.offsetWidth ?? 232;
    const h = el?.offsetHeight ?? 280;
    const relX = menu.clientX - containerRect.left;
    const relY = menu.clientY - containerRect.top;
    setPos({
      left: Math.max(8, Math.min(relX, Math.max(8, containerRect.width - w - 8))),
      top: Math.max(8, Math.min(relY, Math.max(8, containerRect.height - h - 8))),
    });
  }, [menu, containerRect]);

  useLayoutEffect(() => {
    const panel = menuRef.current;
    if (!menu || !panel) return;
    panel.querySelector<HTMLButtonElement>('button:enabled')?.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('focusin', closeOutside, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('focusin', closeOutside, true);
    };
  }, [menu, onClose]);

  function handleMenuKey(event: React.KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowUp' ? -1 : 1;
    let next = (current + step + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    items[next].focus();
  }

  if (!menu) return null;

  const runAndClose = (fn: () => void) => {
    onClose(true);
    fn();
  };

  const singlePart: PlacedPart | null =
    menu.kind === 'part' && selectedPartIds.length === 1
      ? parts.find((p) => p.id === selectedPartIds[0]) ?? null
      : null;
  const singlePartDef = singlePart ? deviceMap[singlePart.deviceId] ?? null : null;

  const activeWire =
    menu.kind === 'wire'
      ? wires.find((w) => w.id === (menu.wireId ?? selectedWireIds[0])) ?? null
      : null;
  const activeNote =
    menu.kind === 'note' && menu.noteId
      ? notes.find((n) => n.id === menu.noteId) ?? null
      : null;

  const getQuickDeviceAction = () => {
    if (!singlePart || !singlePartDef) return null;
    const id = singlePart.deviceId;
    if (id === 'power-supply' && isSimulating) {
      const propKey = singlePartDef.properties.some((p) => p.id === 'on') ? 'on' : 'powerOn';
      const isOn = Boolean(singlePart.properties[propKey] ?? true);
      return (
        <MenuItem
          icon={<Power size={14} />}
          label={isOn ? 'Turn Off Supply' : 'Turn On Supply'}
          onClick={() =>
            runAndClose(() => {
              playSfx(isOn ? 'psSwitchOff' : 'psSwitchOn');
              updatePartProperty(singlePart.id, propKey, !isOn);
            })
          }
        />
      );
    }
    if (id === 'battery-pack' && String(singlePart.properties.builtInSwitch ?? 'no') === 'yes') {
      const isOn = Boolean(singlePart.properties.switchOn ?? true);
      return (
        <MenuItem
          icon={<Power size={14} />}
          label={isOn ? 'Turn Off Battery Switch' : 'Turn On Battery Switch'}
          onClick={() =>
            runAndClose(() => {
              playSfx(isOn ? 'slideSwitchOff' : 'slideSwitchOn');
              updatePartProperty(singlePart.id, 'switchOn', !isOn);
            })
          }
        />
      );
    }
    if (id === 'switch') {
      const closed = Boolean(singlePart.properties.closed ?? false);
      return (
        <MenuItem
          icon={<SlidersHorizontal size={14} />}
          label={closed ? 'Open Switch' : 'Close Switch'}
          onClick={() =>
            runAndClose(() => {
              playSfx(closed ? 'slideSwitchOff' : 'slideSwitchOn');
              updatePartProperty(singlePart.id, 'closed', !closed);
            })
          }
        />
      );
    }
    if (id === 'push-button') {
      const pressed = Boolean(singlePart.properties.pressed ?? false);
      return (
        <MenuItem
          icon={<SlidersHorizontal size={14} />}
          label={pressed ? 'Release Button' : 'Press Button'}
          onClick={() =>
            runAndClose(() => {
              playSfx(pressed ? 'pushRelease' : 'pushButton');
              updatePartProperty(singlePart.id, 'pressed', !pressed);
            })
          }
        />
      );
    }
    if (id === 'multimeter') {
      const modes = ['V', 'Ω', 'A'];
      const next = modes[(modes.indexOf(String(singlePart.properties.mode ?? 'V')) + 1) % modes.length];
      return (
        <MenuItem
          icon={<SlidersHorizontal size={14} />}
          label={`Switch Mode to ${next}`}
          onClick={() =>
            runAndClose(() => {
              playSfx('multimeter');
              updatePartProperty(singlePart.id, 'mode', next);
            })
          }
        />
      );
    }
    if (microcontrollerRegistry.isMicrocontrollerDevice(id)) {
      return (
        <>
          <MenuItem
            icon={<Code2 size={14} />}
            label="Open Code & Serial"
            onClick={() =>
              runAndClose(() => useArduinoStore.getState().openPanel(singlePart.id))
            }
          />
          {isSimulating && (
            <MenuItem
              icon={<RotateCcw size={14} />}
              label="Reset MCU"
              onClick={() =>
                runAndClose(() => void useArduinoStore.getState().resetMcuSimulation(singlePart.id))
              }
            />
          )}
        </>
      );
    }
    return null;
  };

  const renderPartSelectionActions = (inCanvasMenu: boolean) => (
    <>
      <MenuItem
        icon={<RotateCw size={14} />}
        label={inCanvasMenu ? 'Rotate Selected' : 'Rotate 90°'}
        shortcut="R"
        disabled={isSimulating}
        onClick={() => runAndClose(rotateSelected)}
      />
      <MenuItem
        icon={<CopyPlus size={14} />}
        label={inCanvasMenu ? 'Duplicate Selected' : 'Duplicate'}
        shortcut="Ctrl+D"
        disabled={isSimulating}
        onClick={() => runAndClose(duplicateSelected)}
      />
      <MenuItem
        icon={<Copy size={14} />}
        label={inCanvasMenu ? 'Copy Selected' : 'Copy'}
        shortcut="Ctrl+C"
        onClick={() => runAndClose(copySelected)}
      />
    </>
  );

  const hasSelection = selectedPartIds.length > 0 || selectedWireIds.length > 0;

  return (
    <div
      ref={menuRef}
      role="menu"
      onKeyDown={handleMenuKey}
      tabIndex={-1}
      aria-label="Workspace actions"
      className="cb-context-menu"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.kind === 'part' && (
        <>
          <div className="cb-context-header">
            {selectedPartIds.length > 1
              ? `${selectedPartIds.length} Components`
              : singlePartDef?.name ?? 'Component'}
          </div>
          {getQuickDeviceAction()}
          {renderPartSelectionActions(false)}
          <MenuItem
            icon={<ClipboardPaste size={14} />}
            label="Paste"
            shortcut="Ctrl+V"
            disabled={isSimulating || !clipboard}
            onClick={() => runAndClose(pasteClipboard)}
          />
          <div className="cb-context-divider" />
          <MenuItem
            icon={<X size={14} />}
            label="Deselect"
            shortcut="Esc"
            onClick={() => runAndClose(clearSelection)}
          />
          <MenuItem
            icon={<Trash2 size={14} />}
            label="Delete"
            shortcut="Del"
            danger
            disabled={isSimulating}
            onClick={() => runAndClose(deleteSelected)}
          />
        </>
      )}

      {menu.kind === 'wire' && activeWire && (
        <>
          <div className="cb-context-header">
            {selectedWireIds.length > 1 ? `${selectedWireIds.length} Wires` : 'Wire'}
          </div>
          <MenuItem
            icon={<GitCommitHorizontal size={14} />}
            label="Add Bend Point Here"
            disabled={isSimulating}
            onClick={() =>
              runAndClose(() => {
                const fromPart = parts.find((p) => p.id === activeWire.from.partId);
                const toPart = parts.find((p) => p.id === activeWire.to.partId);
                const fromDef = fromPart ? deviceMap[fromPart.deviceId] : undefined;
                const toDef = toPart ? deviceMap[toPart.deviceId] : undefined;
                const fromPin =
                  fromPart && fromDef
                    ? getDevicePins(fromDef, fromPart).find((p) => p.id === activeWire.from.pinId)
                    : undefined;
                const toPin =
                  toPart && toDef
                    ? getDevicePins(toDef, toPart).find((p) => p.id === activeWire.to.pinId)
                    : undefined;
                const next =
                  fromPart && toPart && fromPin && toPin
                    ? insertBendPointInNearestSegment(
                        { x: menu.worldX, y: menu.worldY },
                        getPinWorldPos(fromPart, fromPin),
                        getPinWorldPos(toPart, toPin),
                        activeWire.points,
                        activeWire.style
                      )
                    : [
                        ...activeWire.points,
                        { x: snapToGrid(menu.worldX), y: snapToGrid(menu.worldY) },
                      ];
                updateWirePoints(activeWire.id, next, true);
              })
            }
          />
          {activeWire.points.length > 0 && (
            <MenuItem
              icon={<X size={14} />}
              label="Clear Bend Points"
              disabled={isSimulating}
              onClick={() => runAndClose(() => updateWirePoints(activeWire.id, [], true))}
            />
          )}
          <div className="cb-context-section-label">Style</div>
          <div className="cb-context-pills" role="group">
            {WIRE_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                disabled={isSimulating}
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={activeWire.style === st.id}
                className={`cb-context-pill ${activeWire.style === st.id ? 'active' : ''}`}
                onClick={() => runAndClose(() => setSelectedWireStyle(st.id))}
              >
                {activeWire.style === st.id && <Check size={11} />}
                <span>{st.label}</span>
              </button>
            ))}
          </div>
          <div className="cb-context-section-label">Color</div>
          <div className="cb-context-swatches" role="group">
            {WIRE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                disabled={isSimulating}
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={activeWire.color === color}
                className={`cb-context-swatch ${activeWire.color === color ? 'selected' : ''}`}
                style={{ background: color }}
                aria-label={`Wire color ${color}`}
                onClick={() => runAndClose(() => setSelectedWireColor(color))}
              />
            ))}
          </div>
          <div className="cb-context-divider" />
          <MenuItem
            icon={<Trash2 size={14} />}
            label="Delete Wire"
            shortcut="Del"
            danger
            disabled={isSimulating}
            onClick={() => runAndClose(deleteSelected)}
          />
        </>
      )}

      {menu.kind === 'note' && activeNote && (
        <>
          <div className="cb-context-header">Sticky Note</div>
          <div className="cb-context-section-label">Note Color</div>
          <div className="cb-context-swatches" role="group">
            {NOTE_SWATCHES.map((color) => (
              <button
                key={color}
                type="button"
                disabled={isSimulating}
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={activeNote.color === color}
                className={`cb-context-swatch ${activeNote.color === color ? 'selected' : ''}`}
                style={{ background: color }}
                aria-label={`Note color ${color}`}
                onClick={() => runAndClose(() => {
                  playSfx('noteFlip');
                  updateNote(activeNote.id, { color }, true);
                })}
              />
            ))}
          </div>
          <div className="cb-context-divider" />
          <MenuItem
            icon={<EyeOff size={14} />}
            label="Hide Notes"
            onClick={() => runAndClose(toggleShowNotes)}
          />
          <MenuItem
            icon={<Trash2 size={14} />}
            label="Delete Note"
            shortcut="Del"
            danger
            disabled={isSimulating}
            onClick={() => runAndClose(deleteSelected)}
          />
        </>
      )}

      {menu.kind === 'canvas' && (
        <>
          <div className="cb-context-header">
            {hasSelection
              ? `Workspace (${selectedPartIds.length} parts, ${selectedWireIds.length} wires selected)`
              : 'Workspace'}
          </div>
          {hasSelection && (
            <>
              {selectedPartIds.length > 0 && renderPartSelectionActions(true)}
              <MenuItem
                icon={<X size={14} />}
                label="Deselect All"
                shortcut="Esc"
                onClick={() => runAndClose(clearSelection)}
              />
              <MenuItem
                icon={<Trash2 size={14} />}
                label="Delete Selected"
                shortcut="Del"
                danger
                disabled={isSimulating}
                onClick={() => runAndClose(deleteSelected)}
              />
              <div className="cb-context-divider" />
            </>
          )}
          <MenuItem
            icon={<ClipboardPaste size={14} />}
            label="Paste"
            shortcut="Ctrl+V"
            disabled={isSimulating || !clipboard}
            onClick={() => runAndClose(pasteClipboard)}
          />
          <MenuItem
            icon={<StickyNote size={14} />}
            label="Add Note Here"
            shortcut="N"
            disabled={isSimulating}
            onClick={() => runAndClose(() => addNote(snapToGrid(menu.worldX), snapToGrid(menu.worldY)))}
          />
          <MenuItem
            icon={showNotes ? <EyeOff size={14} /> : <Eye size={14} />}
            label={showNotes ? 'Hide Notes' : 'Show Notes'}
            onClick={() => runAndClose(toggleShowNotes)}
          />
          <div className="cb-context-divider" />
          <MenuItem
            icon={<MousePointerClick size={14} />}
            label="Select All"
            shortcut="Ctrl+A"
            disabled={parts.length === 0 && wires.length === 0 && notes.length === 0}
            onClick={() => runAndClose(selectAll)}
          />
          <MenuItem
            icon={<Route size={14} />}
            label="Reformat Wiring"
            disabled={isSimulating || wires.length === 0}
            onClick={() =>
              runAndClose(() => {
                const res = reformatWires();
                if (!res.ok) {
                  console.warn('Reformat wiring skipped:', res.error);
                }
              })
            }
          />
          <MenuItem
            icon={isSimulating ? <Square size={14} /> : <Play size={14} />}
            label={isSimulating ? 'Stop Simulation' : 'Start Simulation'}
            shortcut="Space"
            onClick={() => runAndClose(toggleSimulation)}
          />
          <div className="cb-context-divider" />
          <MenuItem
            icon={<Undo2 size={14} />}
            label="Undo"
            shortcut="Ctrl+Z"
            disabled={isSimulating || past.length === 0}
            onClick={() => runAndClose(undo)}
          />
          <MenuItem
            icon={<Redo2 size={14} />}
            label="Redo"
            shortcut="Ctrl+Y"
            disabled={isSimulating || future.length === 0}
            onClick={() => runAndClose(redo)}
          />
          <div className="cb-context-divider" />
          <MenuItem
            icon={<ZoomIn size={14} />}
            label="Zoom In"
            shortcut="+"
            onClick={() => runAndClose(onZoomIn)}
          />
          <MenuItem
            icon={<ZoomOut size={14} />}
            label="Zoom Out"
            shortcut="-"
            onClick={() => runAndClose(onZoomOut)}
          />
          <MenuItem
            icon={<Maximize2 size={14} />}
            label="Zoom to Fit"
            shortcut="F"
            onClick={() => runAndClose(onZoomToFit)}
          />
        </>
      )}
    </div>
  );
};
