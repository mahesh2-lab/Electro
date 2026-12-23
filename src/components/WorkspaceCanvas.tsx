"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WarningStack, type HoveredWarning } from "./canvas/WarningStack";
import { renderDeviceArt } from "../art/artRegistry";
import { useCanvasFeedback } from "./canvas/useCanvasFeedback";
import { useCanvasInteractions } from "./canvas/useCanvasInteractions";
import { useCanvasViewport } from "./canvas/useCanvasViewport";
import {
  DrawingWirePreview,
  ReconnectWirePreview,
} from "./canvas/WirePreviewLayer";
import { CanvasPartsLayer } from "./canvas/CanvasPartsLayer";
import { CanvasNotesLayer } from "./canvas/CanvasNotesLayer";
import { CanvasPinsLayer } from "./canvas/CanvasPinsLayer";
import { BRAND_NAME } from "../lib/brand";
import { CanvasWireHandlesLayer } from "./canvas/CanvasWireHandlesLayer";
import { CanvasWiresLayer } from "./canvas/CanvasWiresLayer";
import { CanvasZoomControls } from "./CanvasZoomControls";
import { PropertyInspector } from "./PropertyInspector";
import {
  WorkspaceContextMenu,
  WorkspaceContextMenuState,
} from "./WorkspaceContextMenu";
import { useCircuitStore } from "../store/useCircuitStore";
import { findById } from "../utils/findById";
import { playSfx } from "../utils/sfx";

interface HoveredPinState {
  partId: string;
  pinId: string;
  name: string;
  clientX: number;
  clientY: number;
}

const EMPTY_SEATING_SET = new Set<string>();

export const WorkspaceCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const menuOpener = useRef<Element | null>(null);
  const contextMenuOpenRef = useRef(false);

  const hasParts = useCircuitStore((s) => s.parts.length > 0);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const wireColor = useCircuitStore((s) => s.wireColor);
  const wireStyle = useCircuitStore((s) => s.wireStyle);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const setSelection = useCircuitStore((s) => s.setSelection);
  const clearSelection = useCircuitStore((s) => s.clearSelection);

  const [hoveredPin, setHoveredPin] = useState<HoveredPinState | null>(null);
  const [contextMenu, setContextMenu] =
    useState<(WorkspaceContextMenuState & { rect: DOMRect }) | null>(null);
  const [hoveredWarning, setHoveredWarning] = useState<HoveredWarning | null>(
    null
  );
  const { seatingPartIds, wireLatches } = useCanvasFeedback();

  useEffect(() => {
    contextMenuOpenRef.current = contextMenu !== null;
  }, [contextMenu]);

  const dismissContextMenu = useCallback(() => {
    if (contextMenuOpenRef.current) setContextMenu(null);
  }, []);

  const closeContextMenu = useCallback((restoreFocus = false) => {
    const opener = menuOpener.current;
    setContextMenu(null);
    if (
      restoreFocus &&
      (opener instanceof HTMLElement || opener instanceof SVGElement)
    ) {
      opener.focus();
    }
  }, []);

  const escapeRef = useRef<() => boolean>(() => false);
  const escapeIdleRef = useRef<() => void>(() => {});
  const onViewportEscape = useCallback(() => escapeRef.current(), []);
  const onViewportEscapeIdle = useCallback(() => escapeIdleRef.current(), []);

  const {
    viewport,
    setViewport,
    svgOrigin,
    adjustZoom,
    handleZoomToFit,
    clientToWorld,
  } = useCanvasViewport({
    containerRef,
    svgRef,
    onDismissMenu: dismissContextMenu,
    onEscape: onViewportEscape,
    onEscapeIdle: onViewportEscapeIdle,
  });

  const openContextMenu = useCallback(
    (
      kind: WorkspaceContextMenuState["kind"],
      e: React.MouseEvent | React.KeyboardEvent<SVGSVGElement>,
      extra?: { partId?: string; wireId?: string; noteId?: string }
    ) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const clientX = "clientX" in e ? e.clientX : rect.left + rect.width / 2;
      const clientY = "clientY" in e ? e.clientY : rect.top + rect.height / 2;
      const pt = clientToWorld(clientX, clientY);
      menuOpener.current = document.activeElement;
      setContextMenu({
        rect,
        kind,
        clientX,
        clientY,
        worldX: pt.x,
        worldY: pt.y,
        ...extra,
      });
    },
    [clientToWorld]
  );

  const interactions = useCanvasInteractions({
    isSimulating,
    clientToWorld,
    setViewport,
    clearSelection,
    dismissContextMenu,
    openContextMenu,
    contextMenuOpenRef,
  });

  useEffect(() => {
    escapeRef.current = interactions.handleViewportEscape;
    escapeIdleRef.current = interactions.handleViewportEscapeIdle;
  }, [
    interactions.handleViewportEscape,
    interactions.handleViewportEscapeIdle,
  ]);

  const handlePinMouseEnter = useCallback(
    (
      partId: string,
      pinId: string,
      name: string,
      clientX: number,
      clientY: number
    ) => {
      setHoveredPin((prev) =>
        prev && prev.partId === partId && prev.pinId === pinId
          ? prev
          : { partId, pinId, name, clientX, clientY }
      );
    },
    []
  );

  const handlePinMouseLeave = useCallback(() => {
    setHoveredPin(null);
  }, []);

  const focusWarningParts = (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setSelection(targetIds, []);
    const targetPart = findById(useCircuitStore.getState().parts, targetIds[0]);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!targetPart || !rect) return;
    const screenX = targetPart.x * viewport.zoom + viewport.panX;
    const screenY = targetPart.y * viewport.zoom + viewport.panY;
    const margin = 64;
    const inView =
      screenX >= margin &&
      screenX <= rect.width - margin &&
      screenY >= margin &&
      screenY <= rect.height - margin;
    if (!inView) {
      setViewport({
        panX: rect.width / 2 - targetPart.x * viewport.zoom,
        panY: rect.height / 2 - targetPart.y * viewport.zoom,
      });
    }
  };

  const { activeDrawingWire, dragMode, dropPreview, setDropPreview } =
    interactions;

  const gridStep = 20 * viewport.zoom;
  const gridOffsetX = ((viewport.panX % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((viewport.panY % gridStep) + gridStep) % gridStep;

  const activeSnappedPin =
    activeDrawingWire?.snappedPin ??
    (!isSimulating && dragMode.kind === "reconnectWireEnd"
      ? dragMode.snappedPin
      : null);

  const activeSnappedWire =
    activeDrawingWire?.snappedWire ??
    (!isSimulating && dragMode.kind === "reconnectWireEnd"
      ? dragMode.snappedWire
      : null);

  const prevSnappedPinKeyRef = useRef<string | null>(null);
  const activeSnappedPinKey = activeSnappedPin
    ? `pin:${activeSnappedPin.partId}:${activeSnappedPin.pinId}`
    : activeSnappedWire
      ? `wire:${activeSnappedWire.wireId}`
      : null;

  useEffect(() => {
    if (
      activeSnappedPinKey &&
      activeSnappedPinKey !== prevSnappedPinKeyRef.current
    ) {
      playSfx("wireSnap");
    }
    prevSnappedPinKeyRef.current = activeSnappedPinKey;
  }, [activeSnappedPinKey]);

  const snappedTooltipPin: HoveredPinState | null =
    !hoveredPin && activeSnappedPin
      ? {
          partId: activeSnappedPin.partId,
          pinId: activeSnappedPin.pinId,
          name: activeSnappedPin.name,
          clientX:
            svgOrigin.x +
            activeSnappedPin.pos.x * viewport.zoom +
            viewport.panX,
          clientY:
            svgOrigin.y +
            activeSnappedPin.pos.y * viewport.zoom +
            viewport.panY,
        }
      : null;

  const activeTooltipPin = hoveredPin ?? snappedTooltipPin;
  const tooltipPartId = activeTooltipPin?.partId ?? null;
  const tooltipPinId = activeTooltipPin?.pinId ?? null;

  const hoveredVoltage = useCircuitStore(
    useCallback(
      (s) =>
        tooltipPartId && tooltipPinId && s.isSimulating && s.simulationResult
          ? s.simulationResult.componentOutputs[tooltipPartId]?.pinVoltages[
              tooltipPinId
            ]
          : undefined,
      [tooltipPartId, tooltipPinId]
    )
  );

  const dropDef = useCircuitStore(
    useCallback(
      (s) => (dropPreview ? s.deviceMap[dropPreview.deviceId] : undefined),
      [dropPreview]
    )
  );
  const dropBounds = useMemo(
    () =>
      dropDef ? renderDeviceArt(dropDef.art, { device: dropDef }).bounds : null,
    [dropDef]
  );

  const hoveredPartId = hoveredPin?.partId ?? null;
  const hoveredPinId = hoveredPin?.pinId ?? null;
  const stableHoveredPinKey = useMemo(
    () =>
      hoveredPartId && hoveredPinId
        ? { partId: hoveredPartId, pinId: hoveredPinId }
        : null,
    [hoveredPartId, hoveredPinId]
  );
  const stableWireStart = activeDrawingWire?.from ?? null;
  const snappedPartId = activeSnappedPin?.partId ?? null;
  const snappedPinId = activeSnappedPin?.pinId ?? null;
  const stableSnappedPin = useMemo(
    () =>
      snappedPartId && snappedPinId
        ? { partId: snappedPartId, pinId: snappedPinId }
        : null,
    [snappedPartId, snappedPinId]
  );

  return (
    <div
      className="cb-workspace"
      ref={containerRef}
      onDragOver={interactions.handleDragOver}
      onDragLeave={() => setDropPreview(null)}
      onDrop={interactions.handleDrop}
    >
      <svg
        ref={svgRef}
        className="cb-canvas-svg"
        style={{
          cursor: activeDrawingWire
            ? "crosshair"
            : dragMode.kind === "pan"
              ? "grabbing"
              : dragMode.kind === "marquee"
                ? "crosshair"
                : "default",
        }}
        onMouseDown={interactions.handleSvgMouseDown}
        onMouseMove={interactions.handleSvgMouseMove}
        onMouseUp={interactions.handleSvgMouseUp}
        onMouseLeave={interactions.handleSvgMouseUp}
        onContextMenu={(e) => {
          if (interactions.drawingWire) {
            e.preventDefault();
            interactions.setDrawingWire(null);
            return;
          }
          openContextMenu("canvas", e);
        }}
        tabIndex={0}
        role="group"
        aria-label="Circuit canvas"
        aria-keyshortcuts="Shift+F10"
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (
            event.key === "ContextMenu" ||
            (event.shiftKey && event.key === "F10")
          ) {
            event.currentTarget.focus();
            openContextMenu("canvas", event);
          }
        }}
      >
        <defs>
          <pattern
            id="cb-grid-dots"
            width={gridStep}
            height={gridStep}
            patternUnits="userSpaceOnUse"
            x={gridOffsetX}
            y={gridOffsetY}
          >
            <circle cx={0} cy={0} r={1.1} fill="#d4d4d8" />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="#f4f4f5" />
        <rect width="100%" height="100%" fill="url(#cb-grid-dots)" />

        <g
          transform={`translate(${viewport.panX}, ${viewport.panY}) scale(${viewport.zoom})`}
        >
          <CanvasPartsLayer
            zoom={viewport.zoom}
            isSimulating={isSimulating}
            isDrawingWire={Boolean(activeDrawingWire)}
            seatingPartIds={
              seatingPartIds.size > 0 ? seatingPartIds : EMPTY_SEATING_SET
            }
            hoveredWarning={isSimulating ? hoveredWarning : null}
            onPartMouseDown={interactions.handlePartMouseDown}
            onPartContextMenu={interactions.handlePartContextMenu}
          />

          <CanvasWiresLayer
            zoom={viewport.zoom}
            isSimulating={isSimulating}
            isDrawingWire={Boolean(activeDrawingWire)}
            reconnectingWireId={
              dragMode.kind === "reconnectWireEnd" ? dragMode.wireId : null
            }
            onWireMouseDown={interactions.handleWireMouseDown}
            onWireContextMenu={interactions.handleWireContextMenu}
            clientToWorld={clientToWorld}
          />

          {!isSimulating && dragMode.kind === "reconnectWireEnd" && (
            <ReconnectWirePreview
              wireId={dragMode.wireId}
              end={dragMode.end}
              fixedPos={dragMode.fixedPos}
              cursorPos={dragMode.cursorPos}
              snappedPin={dragMode.snappedPin}
              snappedWire={dragMode.snappedWire}
              zoom={viewport.zoom}
            />
          )}

          {activeDrawingWire && (
            <DrawingWirePreview
              drawingWire={activeDrawingWire}
              wireColor={wireColor}
              wireStyle={wireStyle}
              zoom={viewport.zoom}
            />
          )}

          <CanvasPinsLayer
            zoom={viewport.zoom}
            isSimulating={isSimulating}
            isWiring={
              Boolean(activeDrawingWire) ||
              (!isSimulating && dragMode.kind === "reconnectWireEnd")
            }
            hoveredPin={stableHoveredPinKey}
            wireStart={stableWireStart}
            snappedPin={stableSnappedPin}
            onPinMouseEnter={handlePinMouseEnter}
            onPinMouseLeave={handlePinMouseLeave}
            onPinMouseDown={interactions.handlePinMouseDown}
          />

          <CanvasWireHandlesLayer
            visible={
              !isSimulating &&
              !activeDrawingWire &&
              dragMode.kind !== "reconnectWireEnd"
            }
            zoom={viewport.zoom}
            onStartSegmentDrag={interactions.handleStartSegmentDrag}
            onStartBendDrag={interactions.handleStartBendDrag}
            onStartReconnectEnd={interactions.handleStartReconnectEnd}
          />

          <CanvasNotesLayer
            isSimulating={isSimulating}
            draggingNoteId={
              dragMode.kind === "moveNote" ? dragMode.noteId : null
            }
            onStartMoveNote={interactions.handleStartMoveNote}
            onNoteContextMenu={interactions.handleNoteContextMenu}
          />

          {dropPreview && dropBounds && (
            <g opacity={0.5} style={{ pointerEvents: "none" }}>
              <rect
                x={dropPreview.x + dropBounds.minX}
                y={dropPreview.y + dropBounds.minY}
                width={dropBounds.maxX - dropBounds.minX}
                height={dropBounds.maxY - dropBounds.minY}
                rx={3}
                fill="rgba(30, 90, 138, 0.1)"
                stroke="#1e5a8a"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            </g>
          )}

          {wireLatches.map((l) => (
            <circle
              key={l.key}
              className="cb-wire-latch-ring"
              cx={l.x}
              cy={l.y}
              r={5}
              fill="none"
              stroke="#15803d"
              strokeWidth={1.3}
            />
          ))}

          {dragMode.kind === "marquee" && (
            <rect
              x={Math.min(dragMode.startWorldX, dragMode.currWorldX)}
              y={Math.min(dragMode.startWorldY, dragMode.currWorldY)}
              width={Math.abs(dragMode.currWorldX - dragMode.startWorldX)}
              height={Math.abs(dragMode.currWorldY - dragMode.startWorldY)}
              fill="rgba(30, 90, 138, 0.08)"
              stroke="#1e5a8a"
              strokeWidth={1.5 / viewport.zoom}
              strokeDasharray="5 3"
            />
          )}
        </g>
      </svg>
      <span className="cb-canvas-focus-indicator" aria-hidden="true">Canvas focused</span>

      {activeTooltipPin && (
        <div
          className="cb-pin-tooltip"
          style={{
            left: activeTooltipPin.clientX + 12,
            top: activeTooltipPin.clientY - 30,
          }}
        >
          Pin {activeTooltipPin.pinId}: {activeTooltipPin.name}
          {hoveredVoltage !== undefined
            ? ` (${hoveredVoltage.toFixed(2)}V)`
            : ""}
        </div>
      )}

      {!hasParts && !projectLoading && (
        <div className="cb-empty-hint">
          <h3>{BRAND_NAME} Workspace</h3>
          <p>
            Drag components from the right sidebar onto the grid, then click
            pins to draw wires.
          </p>
        </div>
      )}

      <PropertyInspector />

      <WorkspaceContextMenu
        menu={contextMenu}
        containerRect={contextMenu?.rect ?? null}
        onClose={closeContextMenu}
        onZoomIn={() => adjustZoom(1.15)}
        onZoomOut={() => adjustZoom(1 / 1.15)}
        onZoomToFit={handleZoomToFit}
      />

      {isSimulating && (
        <WarningStack
          onHighlight={setHoveredWarning}
          onSelect={focusWarningParts}
        />
      )}

      <CanvasZoomControls
        zoom={viewport.zoom}
        onZoomOut={() => adjustZoom(1 / 1.15)}
        onZoomIn={() => adjustZoom(1.15)}
        onFit={handleZoomToFit}
      />
    </div>
  );
};
