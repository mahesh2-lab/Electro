"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { OverloadSpark, renderDeviceArt } from "../art/artRegistry";
import { useCircuitStore } from "../store/useCircuitStore";
import {
  DevicePin,
  Point,
  WarningSeverity,
  WireEndpoint,
  WireStyle,
} from "../types/circuit";
import { isEditableTarget } from "../utils/dom";
import { playSfx } from "../utils/sfx";
import {
  buildWirePath,
  computeDraggedWirePoints,
  findNearestPinTarget,
  findNearestSegmentIndex,
  getPartSvgTransform,
  getPartWorldBounds,
  getPinSnapRadius,
  getPinWorldPos,
  getSegmentDragAxis,
  getWireEndpointGripPos,
  insertBendPointInNearestSegment,
  PinTarget,
  SegmentDragAxis,
  simplifyOrthogonalPoints,
  snapToGrid,
  snapWireCursorPoint,
} from "../utils/geometry";
import { CanvasZoomControls } from "./CanvasZoomControls";
import { PropertyInspector } from "./PropertyInspector";
import {
  WorkspaceContextMenu,
  WorkspaceContextMenuState,
} from "./WorkspaceContextMenu";

function getNoteTiltDeg(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const tilts = [-1.1, -0.55, 0.45, 0.95, -0.8, 0.7];
  return tilts[Math.abs(h) % tilts.length];
}

type DragMode =
  | { kind: "none" }
  | {
      kind: "pan";
      startClientX: number;
      startClientY: number;
      origPanX: number;
      origPanY: number;
    }
  | {
      kind: "moveParts";
      startWorldX: number;
      startWorldY: number;
      origins: { id: string; x: number; y: number }[];
      historyCaptured: boolean;
    }
  | {
      kind: "marquee";
      startWorldX: number;
      startWorldY: number;
      currWorldX: number;
      currWorldY: number;
    }
  | {
      kind: "moveBendPoint";
      wireId: string;
      index: number;
      historyCaptured: boolean;
    }
  | {
      kind: "pendingWireDrag";
      wireId: string;
      startClient: Point;
      startWorld: Point;
    }
  | {
      kind: "dragWireSegment";
      wireId: string;
      style: WireStyle;
      p1: Point;
      p2: Point;
      basePoints: Point[];
      segIdx: number;
      axis: SegmentDragAxis;
      historyCaptured: boolean;
    }
  | {
      kind: "reconnectWireEnd";
      wireId: string;
      end: "from" | "to";
      fixedEndpoint: WireEndpoint;
      fixedPos: Point;
      origEndpoint: WireEndpoint;
      cursorPos: Point;
      snappedPin: PinTarget | null;
    }
  | {
      kind: "moveNote";
      noteId: string;
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
      historyCaptured: boolean;
    };

type PinPolarity = "pos" | "neg" | "neutral";

function getPinPolarity(pin: Pick<DevicePin, "id" | "name">): PinPolarity {
  const id = pin.id.toLowerCase();
  const name = pin.name.toLowerCase();
  if (
    id === "pos" ||
    id === "anode" ||
    id === "vcc" ||
    id === "v+" ||
    name.includes("(+)") ||
    name.includes("positive") ||
    name.includes("anode")
  ) {
    return "pos";
  }
  if (
    id === "neg" ||
    id === "cathode" ||
    id === "com" ||
    id === "gnd" ||
    id === "k" ||
    id === "v-" ||
    name.includes("(-)") ||
    name.includes("negative") ||
    name.includes("cathode")
  ) {
    return "neg";
  }
  return "neutral";
}

const PIN_PALETTE: Record<
  PinPolarity,
  {
    stroke: string;
    idleFill: string;
    wiringFill: string;
    hoverRingFill: string;
  }
> = {
  pos: {
    stroke: "#b42318",
    idleFill: "#b42318",
    wiringFill: "#fef2f2",
    hoverRingFill: "rgba(180, 35, 24, 0.14)",
  },
  neg: {
    stroke: "#18181b",
    idleFill: "#18181b",
    wiringFill: "#f4f4f5",
    hoverRingFill: "rgba(24, 24, 27, 0.12)",
  },
  neutral: {
    stroke: "#52525b",
    idleFill: "#fafafa",
    wiringFill: "#eef4f8",
    hoverRingFill: "rgba(30, 90, 138, 0.14)",
  },
};

interface DrawingWireState {
  from: WireEndpoint;
  startPos: Point;
  bendPoints: Point[];
  cursorPos: Point;
  snappedPin: PinTarget | null;
  pointerDownClient?: Point;
}

interface HoveredPinState {
  partId: string;
  pinId: string;
  name: string;
  clientX: number;
  clientY: number;
}

const PinSnapIndicator: React.FC<{ pos: Point }> = ({ pos }) => (
  <g data-wire-snap-indicator="true">
    <circle
      cx={pos.x}
      cy={pos.y}
      r={4.2}
      fill="rgba(21, 128, 61, 0.16)"
      stroke="#15803d"
      strokeWidth={1.2}
    />
    <circle
      cx={pos.x}
      cy={pos.y}
      r={2.2}
      fill="#15803d"
      stroke="#ffffff"
      strokeWidth={0.9}
    />
  </g>
);

export const WorkspaceCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const viewport = useCircuitStore((s) => s.viewport);
  const setViewport = useCircuitStore((s) => s.setViewport);
  const zoomToFit = useCircuitStore((s) => s.zoomToFit);
  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const notes = useCircuitStore((s) => s.notes);
  const showNotes = useCircuitStore((s) => s.showNotes);
  const selectedPartIds = useCircuitStore((s) => s.selectedPartIds);
  const selectedWireIds = useCircuitStore((s) => s.selectedWireIds);
  const selectedNoteId = useCircuitStore((s) => s.selectedNoteId);
  const wireColor = useCircuitStore((s) => s.wireColor);
  const wireStyle = useCircuitStore((s) => s.wireStyle);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const simulationResult = useCircuitStore((s) => s.simulationResult);

  const addPart = useCircuitStore((s) => s.addPart);
  const moveParts = useCircuitStore((s) => s.moveParts);
  const captureHistory = useCircuitStore((s) => s.captureHistory);
  const selectPart = useCircuitStore((s) => s.selectPart);
  const setSelection = useCircuitStore((s) => s.setSelection);
  const clearSelection = useCircuitStore((s) => s.clearSelection);
  const updatePartProperty = useCircuitStore((s) => s.updatePartProperty);
  const addWire = useCircuitStore((s) => s.addWire);
  const selectWire = useCircuitStore((s) => s.selectWire);
  const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);
  const reconnectWireEnd = useCircuitStore((s) => s.reconnectWireEnd);
  const selectNote = useCircuitStore((s) => s.selectNote);
  const updateNote = useCircuitStore((s) => s.updateNote);
  const deleteSelected = useCircuitStore((s) => s.deleteSelected);

  const [dragMode, setDragMode] = useState<DragMode>({ kind: "none" });
  const [drawingWire, setDrawingWire] = useState<DrawingWireState | null>(null);
  const [hoveredPin, setHoveredPin] = useState<HoveredPinState | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    deviceId: string;
    x: number;
    y: number;
  } | null>(null);
  const [contextMenu, setContextMenu] =
    useState<WorkspaceContextMenuState | null>(null);
  const [contextMenuRect, setContextMenuRect] = useState<DOMRect | null>(null);
  const [svgOrigin, setSvgOrigin] = useState<Point>({ x: 0, y: 0 });
  const [seatingPartIds, setSeatingPartIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [wireLatches, setWireLatches] = useState<
    { key: string; x: number; y: number; color: string }[]
  >([]);
  const [hoveredWarning, setHoveredWarning] = useState<{
    partIds: string[];
    severity: WarningSeverity;
  } | null>(null);

  const prevPartIdsRef = useRef<Set<string> | null>(null);
  const prevWireEndsRef = useRef<Map<string, { from: string; to: string }> | null>(
    null,
  );

  const adjustZoom = useCallback(
    (factor: number, centerClient?: Point) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const cx = centerClient
        ? centerClient.x - (rect?.left ?? 0)
        : (rect?.width ?? 800) / 2;
      const cy = centerClient
        ? centerClient.y - (rect?.top ?? 0)
        : (rect?.height ?? 600) / 2;
      setViewport((prev) => {
        const nextZoom = Math.min(3, Math.max(0.25, prev.zoom * factor));
        const scale = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          panX: cx - (cx - prev.panX) * scale,
          panY: cy - (cy - prev.panY) * scale,
        };
      });
    },
    [setViewport],
  );

  useEffect(() => {
    const updateOrigin = () => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) {
        setSvgOrigin({ x: rect.left, y: rect.top });
      }
    };
    updateOrigin();
    window.addEventListener("resize", updateOrigin);
    const ro =
      typeof ResizeObserver !== "undefined" && svgRef.current
        ? new ResizeObserver(updateOrigin)
        : null;
    if (ro && svgRef.current) ro.observe(svgRef.current);
    return () => {
      window.removeEventListener("resize", updateOrigin);
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isEditing = isEditableTarget(e.target);

      if (e.key === "Escape") {
        if (drawingWire) {
          setDrawingWire(null);
        } else if (dragMode.kind === "reconnectWireEnd") {
          setDragMode({ kind: "none" });
        } else if (!contextMenu && !isEditing) {
          clearSelection();
        }
        return;
      }

      if (isEditing) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (!mod && key === "f") {
        e.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        zoomToFit(rect?.width ?? 1000, rect?.height ?? 700);
        return;
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        adjustZoom(1.15);
        return;
      }

      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        adjustZoom(1 / 1.15);
        return;
      }

      if (e.key === "0") {
        e.preventDefault();
        setViewport({ panX: 0, panY: 0, zoom: 1 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    drawingWire,
    dragMode.kind,
    contextMenu,
    clearSelection,
    zoomToFit,
    adjustZoom,
    setViewport,
  ]);

  const { pinPositionLookup, pinTargets } = useMemo(() => {
    const map = new Map<string, Point>();
    const targets: PinTarget[] = [];
    for (const part of parts) {
      const def = deviceMap[part.deviceId];
      if (!def) continue;
      for (const pin of def.pins) {
        const pos = getPinWorldPos(part, pin);
        map.set(`${part.id}:${pin.id}`, pos);
        targets.push({ partId: part.id, pinId: pin.id, name: pin.name, pos });
      }
    }
    return { pinPositionLookup: map, pinTargets: targets };
  }, [parts, deviceMap]);

  // Subtle grid-seat confirmation for newly placed/pasted/duplicated parts
  useEffect(() => {
    const currIds = new Set(parts.map((p) => p.id));
    const prev = prevPartIdsRef.current;
    prevPartIdsRef.current = currIds;
    if (!prev) return;

    const added = parts.filter((p) => !prev.has(p.id)).map((p) => p.id);
    // Skip wholesale project loads (e.g. localStorage restore or JSON import)
    if (added.length === 0 || (prev.size === 0 && added.length > 2) || (prev.size > 0 && added.length === parts.length)) {
      return;
    }
    setSeatingPartIds((s) => {
      const next = new Set(s);
      for (const id of added) next.add(id);
      return next;
    });
    const t = window.setTimeout(() => {
      setSeatingPartIds((s) => {
        const next = new Set(s);
        for (const id of added) next.delete(id);
        return next;
      });
    }, 170);
    return () => window.clearTimeout(t);
  }, [parts]);

  // Brief latch ring when a wire connects or reconnects to a pin
  useEffect(() => {
    const nextMap = new Map<string, { from: string; to: string }>();
    for (const w of wires) {
      nextMap.set(w.id, {
        from: `${w.from.partId}:${w.from.pinId}`,
        to: `${w.to.partId}:${w.to.pinId}`,
      });
    }
    const prev = prevWireEndsRef.current;
    prevWireEndsRef.current = nextMap;
    if (!prev) return;

    const freshLatches: { key: string; x: number; y: number; color: string }[] = [];
    const pushLatch = (wireId: string, end: string, key: string) => {
      const pos = pinPositionLookup.get(key);
      if (pos) {
        freshLatches.push({
          key: `${wireId}-${end}-${Date.now()}`,
          x: pos.x,
          y: pos.y,
          color: "#15803d",
        });
      }
    };

    for (const w of wires) {
      const prevEnd = prev.get(w.id);
      const fromKey = `${w.from.partId}:${w.from.pinId}`;
      const toKey = `${w.to.partId}:${w.to.pinId}`;
      if (!prevEnd && wires.length - prev.size <= 2) {
        pushLatch(w.id, "to", toKey);
      } else if (prevEnd) {
        if (prevEnd.from !== fromKey) pushLatch(w.id, "from", fromKey);
        if (prevEnd.to !== toKey) pushLatch(w.id, "to", toKey);
      }
    }

    if (freshLatches.length === 0) return;
    const keys = new Set(freshLatches.map((l) => l.key));
    const showTimer = window.setTimeout(() => {
      setWireLatches((cur) => [...cur, ...freshLatches]);
    }, 0);
    const hideTimer = window.setTimeout(() => {
      setWireLatches((cur) => cur.filter((l) => !keys.has(l.key)));
    }, 180);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [wires, pinPositionLookup]);

  const activeHoveredWarning = isSimulating ? hoveredWarning : null;

  const resolveSnappedPin = (
    pt: Point,
    exclude: WireEndpoint,
    fallback: PinTarget | null = null,
  ) =>
    findNearestPinTarget(
      pt,
      pinTargets,
      getPinSnapRadius(viewport.zoom),
      exclude,
    ) ?? fallback;

  const clientToWorld = (clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.panX) / viewport.zoom,
      y: (clientY - rect.top - viewport.panY) / viewport.zoom,
    };
  };

  const focusWarningParts = (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setSelection(targetIds, []);
    const targetPart = parts.find((p) => p.id === targetIds[0]);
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

  const handleZoomToFit = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    zoomToFit(rect?.width ?? 1000, rect?.height ?? 700);
  };

  const openContextMenu = (
    kind: WorkspaceContextMenuState["kind"],
    e: React.MouseEvent,
    extra?: { partId?: string; wireId?: string; noteId?: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = clientToWorld(e.clientX, e.clientY);
    setContextMenuRect(containerRef.current?.getBoundingClientRect() ?? null);
    setContextMenu({
      kind,
      clientX: e.clientX,
      clientY: e.clientY,
      worldX: pt.x,
      worldY: pt.y,
      ...extra,
    });
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (contextMenu) setContextMenu(null);
    if ((e.target as Element | null)?.closest?.('[data-dial-control="true"]')) {
      return;
    }
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    adjustZoom(factor, { x: e.clientX, y: e.clientY });
  };

  const activeDrawingWire = isSimulating ? null : drawingWire;

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (contextMenu) setContextMenu(null);
    if (activeDrawingWire) {
      if (e.button === 0) {
        const pt = clientToWorld(e.clientX, e.clientY);
        const target = resolveSnappedPin(
          pt,
          activeDrawingWire.from,
          activeDrawingWire.snappedPin,
        );
        if (target) {
          addWire(
            activeDrawingWire.from,
            { partId: target.partId, pinId: target.pinId },
            activeDrawingWire.bendPoints,
          );
          setDrawingWire(null);
          return;
        }
        const anchor =
          activeDrawingWire.bendPoints[
            activeDrawingWire.bendPoints.length - 1
          ] ?? activeDrawingWire.startPos;
        const snapped = snapWireCursorPoint(pt, [anchor]);
        setDrawingWire((prev) =>
          prev ? { ...prev, bendPoints: [...prev.bendPoints, snapped] } : null,
        );
        playSfx("wireBend");
      } else if (e.button === 2) {
        setDrawingWire(null);
      }
      return;
    }

    if (e.button === 1 || (e.button === 0 && !e.shiftKey)) {
      if (e.button === 0) clearSelection();
      setDragMode({
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: viewport.panX,
        origPanY: viewport.panY,
      });
    } else if (e.button === 0 && e.shiftKey) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDragMode({
        kind: "marquee",
        startWorldX: pt.x,
        startWorldY: pt.y,
        currWorldX: pt.x,
        currWorldY: pt.y,
      });
    }
  };

  const handlePartMouseDown = (e: React.MouseEvent, partId: string) => {
    if (activeDrawingWire) return;
    e.stopPropagation();
    if (e.button !== 0) return;

    const alreadySelected = selectedPartIds.includes(partId);
    if (e.shiftKey) {
      selectPart(partId, true);
    } else if (!alreadySelected) {
      selectPart(partId, false);
    }

    if (isSimulating) return;

    const activeIds = e.shiftKey
      ? alreadySelected
        ? selectedPartIds
        : [...selectedPartIds, partId]
      : alreadySelected
        ? selectedPartIds
        : [partId];

    const worldPt = clientToWorld(e.clientX, e.clientY);
    const origins = parts
      .filter((p) => activeIds.includes(p.id))
      .map((p) => ({ id: p.id, x: p.x, y: p.y }));

    setDragMode({
      kind: "moveParts",
      startWorldX: worldPt.x,
      startWorldY: worldPt.y,
      origins,
      historyCaptured: false,
    });
  };

  const handlePinMouseDown = (
    e: React.MouseEvent,
    partId: string,
    pinId: string,
    pos: Point,
  ) => {
    e.stopPropagation();
    if (e.button !== 0 || isSimulating) return;

    if (!activeDrawingWire) {
      setDrawingWire({
        from: { partId, pinId },
        startPos: pos,
        bendPoints: [],
        cursorPos: pos,
        snappedPin: null,
        pointerDownClient: { x: e.clientX, y: e.clientY },
      });
      return;
    }

    if (
      activeDrawingWire.from.partId === partId &&
      activeDrawingWire.from.pinId === pinId
    ) {
      setDrawingWire(null);
      return;
    }

    addWire(
      activeDrawingWire.from,
      { partId, pinId },
      activeDrawingWire.bendPoints,
    );
    setDrawingWire(null);
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeDrawingWire) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDrawingWire((prev) => {
        if (!prev) return null;
        const snappedPin = resolveSnappedPin(pt, prev.from);
        if (snappedPin) {
          return { ...prev, snappedPin, cursorPos: snappedPin.pos };
        }
        const anchor =
          prev.bendPoints[prev.bendPoints.length - 1] ?? prev.startPos;
        return {
          ...prev,
          snappedPin: null,
          cursorPos: snapWireCursorPoint(pt, [anchor]),
        };
      });
    }

    if (dragMode.kind === "none") return;

    if (dragMode.kind === "pan") {
      const dx = e.clientX - dragMode.startClientX;
      const dy = e.clientY - dragMode.startClientY;
      setViewport({
        panX: dragMode.origPanX + dx,
        panY: dragMode.origPanY + dy,
      });
      return;
    }

    if (dragMode.kind === "moveParts") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const dx = pt.x - dragMode.startWorldX;
      const dy = pt.y - dragMode.startWorldY;
      const snappedDx = snapToGrid(dx);
      const snappedDy = snapToGrid(dy);
      if (snappedDx === 0 && snappedDy === 0 && !dragMode.historyCaptured)
        return;

      if (!dragMode.historyCaptured) {
        captureHistory();
        setDragMode({ ...dragMode, historyCaptured: true });
      }
      moveParts(
        dragMode.origins.map((o) => ({
          id: o.id,
          x: o.x + snappedDx,
          y: o.y + snappedDy,
        })),
        false,
      );
      return;
    }

    if (dragMode.kind === "pendingWireDrag") {
      const dist = Math.hypot(
        e.clientX - dragMode.startClient.x,
        e.clientY - dragMode.startClient.y,
      );
      if (dist < 4) return;
      const wire = wires.find((w) => w.id === dragMode.wireId);
      if (!wire) {
        setDragMode({ kind: "none" });
        return;
      }
      const p1 = pinPositionLookup.get(
        `${wire.from.partId}:${wire.from.pinId}`,
      );
      const p2 = pinPositionLookup.get(`${wire.to.partId}:${wire.to.pinId}`);
      if (!p1 || !p2) {
        setDragMode({ kind: "none" });
        return;
      }
      const { allPoints } = buildWirePath(p1, p2, wire.points, wire.style);
      const basePoints =
        wire.style === "orthogonal" ? allPoints.slice(1, -1) : wire.points;
      const fullPoly = [p1, ...basePoints, p2];
      const segIdx = findNearestSegmentIndex(dragMode.startWorld, fullPoly);
      const axis = getSegmentDragAxis(wire.style, fullPoly, segIdx);
      const pt = clientToWorld(e.clientX, e.clientY);
      const nextPts = computeDraggedWirePoints({
        style: wire.style,
        p1,
        p2,
        basePoints,
        segIdx,
        axis,
        cursor: pt,
      });
      updateWirePoints(wire.id, nextPts, true);
      setDragMode({
        kind: "dragWireSegment",
        wireId: wire.id,
        style: wire.style,
        p1,
        p2,
        basePoints,
        segIdx,
        axis,
        historyCaptured: true,
      });
      return;
    }

    if (dragMode.kind === "dragWireSegment") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const nextPts = computeDraggedWirePoints({
        style: dragMode.style,
        p1: dragMode.p1,
        p2: dragMode.p2,
        basePoints: dragMode.basePoints,
        segIdx: dragMode.segIdx,
        axis: dragMode.axis,
        cursor: pt,
      });
      updateWirePoints(dragMode.wireId, nextPts, !dragMode.historyCaptured);
      if (!dragMode.historyCaptured) {
        setDragMode({ ...dragMode, historyCaptured: true });
      }
      return;
    }

    if (dragMode.kind === "reconnectWireEnd") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const snappedPin = resolveSnappedPin(pt, dragMode.fixedEndpoint);
      setDragMode({
        ...dragMode,
        snappedPin,
        cursorPos: snappedPin ? snappedPin.pos : pt,
      });
      return;
    }

    if (dragMode.kind === "moveBendPoint") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const wire = wires.find((w) => w.id === dragMode.wireId);
      if (!wire) return;
      const p1 = pinPositionLookup.get(
        `${wire.from.partId}:${wire.from.pinId}`,
      );
      const p2 = pinPositionLookup.get(`${wire.to.partId}:${wire.to.pinId}`);
      const prevAnchor =
        dragMode.index > 0 ? wire.points[dragMode.index - 1] : p1;
      const nextAnchor =
        dragMode.index < wire.points.length - 1
          ? wire.points[dragMode.index + 1]
          : p2;
      const anchors = [prevAnchor, nextAnchor].filter((a): a is Point =>
        Boolean(a),
      );
      const snappedPt = snapWireCursorPoint(pt, anchors);
      const nextPts = wire.points.map((p, idx) =>
        idx === dragMode.index ? snappedPt : p,
      );
      updateWirePoints(dragMode.wireId, nextPts, !dragMode.historyCaptured);
      if (!dragMode.historyCaptured) {
        setDragMode({ ...dragMode, historyCaptured: true });
      }
      return;
    }

    if (dragMode.kind === "moveNote") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const dx = snapToGrid(pt.x - dragMode.startWorldX);
      const dy = snapToGrid(pt.y - dragMode.startWorldY);
      if (dx === 0 && dy === 0 && !dragMode.historyCaptured) return;
      if (!dragMode.historyCaptured) {
        playSfx("notePeel");
      }
      updateNote(
        dragMode.noteId,
        { x: dragMode.origX + dx, y: dragMode.origY + dy },
        !dragMode.historyCaptured,
      );
      if (!dragMode.historyCaptured) {
        setDragMode({ ...dragMode, historyCaptured: true });
      }
      return;
    }

    if (dragMode.kind === "marquee") {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDragMode({ ...dragMode, currWorldX: pt.x, currWorldY: pt.y });
    }
  };

  const handleSvgMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawingWire && e.type === "mouseup") {
      const down = drawingWire.pointerDownClient;
      if (down) {
        const dragDist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (dragDist >= 6) {
          const pt = clientToWorld(e.clientX, e.clientY);
          const target = resolveSnappedPin(
            pt,
            drawingWire.from,
            drawingWire.snappedPin,
          );
          if (target) {
            addWire(
              drawingWire.from,
              { partId: target.partId, pinId: target.pinId },
              drawingWire.bendPoints,
            );
            setDrawingWire(null);
            setDragMode({ kind: "none" });
            return;
          }
        }
        setDrawingWire((prev) =>
          prev ? { ...prev, pointerDownClient: undefined } : null,
        );
      }
    }

    if (dragMode.kind === "reconnectWireEnd") {
      if (e.type === "mouseup") {
        const pt = clientToWorld(e.clientX, e.clientY);
        const target = resolveSnappedPin(
          pt,
          dragMode.fixedEndpoint,
          dragMode.snappedPin,
        );
        if (target) {
          reconnectWireEnd(dragMode.wireId, dragMode.end, {
            partId: target.partId,
            pinId: target.pinId,
          });
        }
      }
      setDragMode({ kind: "none" });
      return;
    }

    if (
      dragMode.kind === "dragWireSegment" &&
      dragMode.style === "orthogonal"
    ) {
      const wire = wires.find((w) => w.id === dragMode.wireId);
      if (wire) {
        const simplified = simplifyOrthogonalPoints(
          wire.points,
          dragMode.p1,
          dragMode.p2,
        );
        updateWirePoints(wire.id, simplified, false);
      }
      setDragMode({ kind: "none" });
      return;
    }

    if (dragMode.kind === "marquee") {
      const minX = Math.min(dragMode.startWorldX, dragMode.currWorldX);
      const maxX = Math.max(dragMode.startWorldX, dragMode.currWorldX);
      const minY = Math.min(dragMode.startWorldY, dragMode.currWorldY);
      const maxY = Math.max(dragMode.startWorldY, dragMode.currWorldY);

      const matched = parts
        .filter((part) => {
          const def = deviceMap[part.deviceId];
          if (!def) return false;
          const localBounds = renderDeviceArt(def.art, {
            device: def,
            part,
          }).bounds;
          const b = getPartWorldBounds(part, localBounds);
          return (
            b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY
          );
        })
        .map((p) => p.id);

      setSelection(matched, []);
    }

    if (dragMode.kind === "moveNote" && dragMode.historyCaptured) {
      playSfx("noteStick");
    }

    setDragMode({ kind: "none" });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isSimulating) {
      e.dataTransfer.dropEffect = "none";
      if (dropPreview) setDropPreview(null);
      return;
    }
    e.dataTransfer.dropEffect = "copy";
    const deviceId = e.dataTransfer.getData(
      "application/x-circuitbench-component",
    );
    const pt = clientToWorld(e.clientX, e.clientY);
    if (deviceId) {
      setDropPreview({ deviceId, x: snapToGrid(pt.x), y: snapToGrid(pt.y) });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDropPreview(null);
    if (isSimulating) return;
    const deviceId =
      e.dataTransfer.getData("application/x-circuitbench-component") ||
      e.dataTransfer.getData("text/plain");
    if (!deviceId || !deviceMap[deviceId]) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    addPart(deviceId, pt.x, pt.y);
  };

  const gridStep = 20 * viewport.zoom;
  const gridOffsetX = ((viewport.panX % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((viewport.panY % gridStep) + gridStep) % gridStep;

  const activeSnappedPin =
    activeDrawingWire?.snappedPin ??
    (!isSimulating && dragMode.kind === "reconnectWireEnd"
      ? dragMode.snappedPin
      : null);

  const prevSnappedPinKeyRef = useRef<string | null>(null);
  const activeSnappedPinKey = activeSnappedPin
    ? `${activeSnappedPin.partId}:${activeSnappedPin.pinId}`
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

  const hoveredVoltage =
    activeTooltipPin && isSimulating && simulationResult
      ? simulationResult.componentOutputs[activeTooltipPin.partId]?.pinVoltages[
          activeTooltipPin.pinId
        ]
      : undefined;

  const dropDef = dropPreview ? deviceMap[dropPreview.deviceId] : undefined;
  const dropBounds = dropDef
    ? renderDeviceArt(dropDef.art, { device: dropDef }).bounds
    : null;

  return (
    <div
      className="cb-workspace"
      ref={containerRef}
      onDragOver={handleDragOver}
      onDragLeave={() => setDropPreview(null)}
      onDrop={handleDrop}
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
        onWheel={handleWheel}
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleSvgMouseMove}
        onMouseUp={handleSvgMouseUp}
        onMouseLeave={handleSvgMouseUp}
        onContextMenu={(e) => {
          if (drawingWire) {
            e.preventDefault();
            setDrawingWire(null);
            return;
          }
          openContextMenu("canvas", e);
        }}
        aria-label="Circuit canvas"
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
          {/* Parts Layer */}
          {parts.map((part) => {
            const def = deviceMap[part.deviceId];
            if (!def) return null;
            const selected = selectedPartIds.includes(part.id);
            const simOutput = simulationResult?.componentOutputs[part.id];
            const transform = getPartSvgTransform(part);

            const artContext = {
              device: def,
              part,
              simOutput,
              isRunning: isSimulating,
              onInteractiveAction: (action: string, payload?: unknown) => {
                if (action === "togglePower") {
                  if (!isSimulating) return;
                  const propKey = def.properties.some((p) => p.id === "on")
                    ? "on"
                    : "powerOn";
                  const curr = part.properties[propKey] ?? true;
                  updatePartProperty(part.id, propKey, !curr);
                } else if (
                  action === "toggleProp" &&
                  typeof payload === "string"
                ) {
                  const curr = Boolean(part.properties[payload] ?? false);
                  updatePartProperty(part.id, payload, !curr);
                } else if (
                  action === "setProp" &&
                  payload &&
                  typeof payload === "object"
                ) {
                  const p = payload as {
                    key: string;
                    value: string | number | boolean;
                    record?: boolean;
                  };
                  updatePartProperty(part.id, p.key, p.value, p.record ?? true);
                }
              },
            };

            const rendered = renderDeviceArt(def.art, artContext);
            const isSeating = seatingPartIds.has(part.id);
            const isWarningTarget = Boolean(
              activeHoveredWarning?.partIds.includes(part.id),
            );
            const warningStroke =
              activeHoveredWarning?.severity === "error" ? "#b42318" : "#b45309";

            return (
              <g
                key={part.id}
                data-part-id={part.id}
                onMouseDown={(e) => handlePartMouseDown(e, part.id)}
                onContextMenu={(e) => {
                  if (activeDrawingWire) return;
                  if (!selectedPartIds.includes(part.id)) {
                    selectPart(part.id, false);
                  }
                  openContextMenu("part", e, { partId: part.id });
                }}
                style={{
                  cursor: activeDrawingWire
                    ? "crosshair"
                    : isSimulating
                      ? "pointer"
                      : "move",
                }}
              >
                <g transform={transform}>
                  <g className={isSeating ? "cb-part-seat" : undefined}>
                    {/* Invisible hit target so gaps between leads remain easy to drag */}
                    <rect
                      x={rendered.bounds.minX}
                      y={rendered.bounds.minY}
                      width={rendered.bounds.maxX - rendered.bounds.minX}
                      height={rendered.bounds.maxY - rendered.bounds.minY}
                      fill="transparent"
                    />
                    {selected &&
                      (rendered.selectionOutline ?? (
                        <rect
                          x={rendered.bounds.minX - 3}
                          y={rendered.bounds.minY - 3}
                          width={rendered.bounds.maxX - rendered.bounds.minX + 6}
                          height={
                            rendered.bounds.maxY - rendered.bounds.minY + 6
                          }
                          rx={3}
                          fill="rgba(30, 90, 138, 0.06)"
                          stroke="#1e5a8a"
                          strokeWidth={1.5 / viewport.zoom}
                          strokeDasharray="4 3"
                        />
                      ))}
                    {isWarningTarget && (
                      <rect
                        className="cb-warning-target-ring"
                        x={rendered.bounds.minX - 5}
                        y={rendered.bounds.minY - 5}
                        width={rendered.bounds.maxX - rendered.bounds.minX + 10}
                        height={rendered.bounds.maxY - rendered.bounds.minY + 10}
                        rx={4}
                        fill="none"
                        stroke={warningStroke}
                        strokeWidth={1.6 / viewport.zoom}
                        strokeDasharray="4 2.5"
                      />
                    )}
                    {rendered.element}
                    {isSimulating && simOutput?.overcurrent && (
                      <OverloadSpark
                        x={
                          rendered.sparkAnchor?.x ??
                          (rendered.bounds.minX + rendered.bounds.maxX) / 2
                        }
                        y={
                          rendered.sparkAnchor?.y ??
                          (rendered.bounds.minY + rendered.bounds.maxY) / 2
                        }
                        scale={
                          Math.min(
                            rendered.bounds.maxX - rendered.bounds.minX,
                            rendered.bounds.maxY - rendered.bounds.minY,
                          ) < 28
                            ? 0.85
                            : 1.05
                        }
                      />
                    )}
                  </g>
                </g>
              </g>
            );
          })}

          {/* Wires Layer */}
          {wires.map((wire) => {
            const p1 = pinPositionLookup.get(
              `${wire.from.partId}:${wire.from.pinId}`,
            );
            const p2 = pinPositionLookup.get(
              `${wire.to.partId}:${wire.to.pinId}`,
            );
            if (!p1 || !p2) return null;

            const isSelected = selectedWireIds.includes(wire.id);
            const isReconnecting =
              dragMode.kind === "reconnectWireEnd" &&
              dragMode.wireId === wire.id;
            const { d } = buildWirePath(p1, p2, wire.points, wire.style);

            return (
              <g
                key={wire.id}
                data-wire-id={wire.id}
                opacity={isReconnecting ? 0.25 : 1}
                onContextMenu={(e) => {
                  if (activeDrawingWire) return;
                  if (!selectedWireIds.includes(wire.id)) {
                    selectWire(wire.id, false);
                  }
                  openContextMenu("wire", e, { wireId: wire.id });
                }}
              >
                {/* Wide hit area (click to select, drag to re-route, double-click to insert bend) */}
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  style={{
                    cursor: activeDrawingWire ? "crosshair" : "pointer",
                  }}
                  onMouseDown={(e) => {
                    if (activeDrawingWire) return;
                    e.stopPropagation();
                    if (!selectedWireIds.includes(wire.id) || e.shiftKey) {
                      selectWire(wire.id, e.shiftKey);
                    }
                    if (!isSimulating && e.button === 0 && !e.shiftKey) {
                      setDragMode({
                        kind: "pendingWireDrag",
                        wireId: wire.id,
                        startClient: { x: e.clientX, y: e.clientY },
                        startWorld: clientToWorld(e.clientX, e.clientY),
                      });
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (isSimulating) return;
                    const pt = clientToWorld(e.clientX, e.clientY);
                    const next = insertBendPointInNearestSegment(
                      pt,
                      p1,
                      p2,
                      wire.points,
                      wire.style,
                    );
                    updateWirePoints(wire.id, next, true);
                    playSfx("wireBend");
                  }}
                />
                {/* Halo */}
                <path
                  d={d}
                  fill="none"
                  stroke={isSelected ? "#93b8d4" : "rgba(255,255,255,0.75)"}
                  strokeWidth={isSelected ? 7 : 5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ pointerEvents: "none" }}
                />
                {/* Actual wire */}
                <path
                  d={d}
                  fill="none"
                  stroke={wire.color}
                  strokeWidth={isSelected ? 3.4 : 2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ pointerEvents: "none" }}
                />
                {/* Endpoint solder dots */}
                <circle
                  cx={p1.x}
                  cy={p1.y}
                  r={3.2}
                  fill={wire.color}
                  style={{ pointerEvents: "none" }}
                />
                <circle
                  cx={p2.x}
                  cy={p2.y}
                  r={3.2}
                  fill={wire.color}
                  style={{ pointerEvents: "none" }}
                />
              </g>
            );
          })}

          {/* Reconnect Wire Endpoint Preview */}
          {!isSimulating &&
            dragMode.kind === "reconnectWireEnd" &&
            (() => {
              const wire = wires.find((w) => w.id === dragMode.wireId);
              if (!wire) return null;
              const start =
                dragMode.end === "to" ? dragMode.fixedPos : dragMode.cursorPos;
              const end =
                dragMode.end === "to" ? dragMode.cursorPos : dragMode.fixedPos;
              const { d } = buildWirePath(start, end, wire.points, wire.style);
              return (
                <g style={{ pointerEvents: "none" }}>
                  <path
                    d={d}
                    fill="none"
                    stroke={wire.color}
                    strokeWidth={2.8}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {dragMode.snappedPin && (
                    <PinSnapIndicator pos={dragMode.snappedPin.pos} />
                  )}
                </g>
              );
            })()}

          {/* Active Wire Drawing Preview */}
          {activeDrawingWire &&
            (() => {
              const anchor =
                activeDrawingWire.bendPoints[
                  activeDrawingWire.bendPoints.length - 1
                ] ?? activeDrawingWire.startPos;
              const axisAlignedX =
                !activeDrawingWire.snappedPin &&
                activeDrawingWire.cursorPos.x === anchor.x;
              const axisAlignedY =
                !activeDrawingWire.snappedPin &&
                activeDrawingWire.cursorPos.y === anchor.y;
              return (
                <g style={{ pointerEvents: "none" }}>
                  {(axisAlignedX || axisAlignedY) && (
                    <line
                      x1={anchor.x}
                      y1={anchor.y}
                      x2={activeDrawingWire.cursorPos.x}
                      y2={activeDrawingWire.cursorPos.y}
                      stroke="#1e5a8a"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      opacity={0.35}
                    />
                  )}
                  <path
                    d={
                      buildWirePath(
                        activeDrawingWire.startPos,
                        activeDrawingWire.cursorPos,
                        activeDrawingWire.bendPoints,
                        wireStyle,
                      ).d
                    }
                    fill="none"
                    stroke={wireColor}
                    strokeWidth={2.6}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {activeDrawingWire.bendPoints.map((bp, i) => (
                    <circle
                      key={i}
                      cx={bp.x}
                      cy={bp.y}
                      r={3.5}
                      fill={wireColor}
                    />
                  ))}
                  {activeDrawingWire.snappedPin && (
                    <PinSnapIndicator pos={activeDrawingWire.snappedPin.pos} />
                  )}
                </g>
              );
            })()}

          {/* Pins Overlay Layer (always clickable on top of parts & wires) */}
          {parts.map((part) => {
            const def = deviceMap[part.deviceId];
            if (!def) return null;
            return def.pins.map((pin) => {
              const wp = pinPositionLookup.get(`${part.id}:${pin.id}`);
              if (!wp) return null;
              const isHovered =
                hoveredPin?.partId === part.id && hoveredPin?.pinId === pin.id;
              const isWireStart =
                activeDrawingWire?.from.partId === part.id &&
                activeDrawingWire?.from.pinId === pin.id;
              const isSnappedTarget =
                activeSnappedPin?.partId === part.id &&
                activeSnappedPin?.pinId === pin.id;
              const isDense = def.pins.length > 20;

              const isActivePin = isHovered || isWireStart || isSnappedTarget;
              const isWiring =
                Boolean(activeDrawingWire) ||
                (!isSimulating && dragMode.kind === "reconnectWireEnd");
              const polarity = getPinPolarity(pin);
              const palette = PIN_PALETTE[polarity];
              const pointRadius = isActivePin
                ? isDense
                  ? 1.8
                  : 2.2
                : isWiring
                  ? isDense
                    ? 1.6
                    : 2.0
                  : isDense
                    ? 1.2
                    : 1.6;
              const ringRadius = isDense ? 3.2 : 3.8;
              const activeAccent =
                polarity === "neutral" ? "#1e5a8a" : palette.stroke;
              const pointFill =
                isWireStart || isSnappedTarget
                  ? "#15803d"
                  : isHovered
                    ? activeAccent
                    : isWiring
                      ? palette.wiringFill
                      : palette.idleFill;
              const pointStroke = isActivePin
                ? "#ffffff"
                : polarity === "neutral"
                  ? isWiring
                    ? "#1e5a8a"
                    : palette.stroke
                  : isWiring
                    ? palette.stroke
                    : "#ffffff";

              return (
                <g key={`${part.id}:${pin.id}`}>
                  {/* Hover / active wire highlight ring */}
                  {(isActivePin || isWiring) && !isSnappedTarget && (
                    <circle
                      className="cb-pin-ring"
                      cx={wp.x}
                      cy={wp.y}
                      r={isActivePin ? ringRadius : pointRadius + 1.2}
                      fill={
                        isWireStart
                          ? "rgba(21, 128, 61, 0.16)"
                          : isActivePin
                            ? palette.hoverRingFill
                            : "transparent"
                      }
                      stroke={isWireStart ? "#15803d" : activeAccent}
                      strokeWidth={1}
                      opacity={isActivePin ? 1 : 0}
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  {/* Visible crisp connection point */}
                  <circle
                    className="cb-pin-dot"
                    cx={wp.x}
                    cy={wp.y}
                    r={pointRadius}
                    fill={pointFill}
                    stroke={pointStroke}
                    strokeWidth={isActivePin ? 0.9 : 0.75}
                    opacity={isDense && !isActivePin && !isWiring ? 0.55 : 1}
                    style={{ pointerEvents: "none" }}
                  />
                  {/* Generous invisible hit area so small pin points stay easy to click */}
                  <circle
                    cx={wp.x}
                    cy={wp.y}
                    r={isDense ? 4.8 : 7}
                    fill="transparent"
                    data-pin-id={`${part.id}:${pin.id}`}
                    style={{ cursor: isSimulating ? "default" : "crosshair" }}
                    onMouseEnter={(e) =>
                      setHoveredPin({
                        partId: part.id,
                        pinId: pin.id,
                        name: pin.name,
                        clientX: e.clientX,
                        clientY: e.clientY,
                      })
                    }
                    onMouseMove={(e) =>
                      setHoveredPin((prev) =>
                        prev
                          ? { ...prev, clientX: e.clientX, clientY: e.clientY }
                          : null,
                      )
                    }
                    onMouseLeave={() => setHoveredPin(null)}
                    onMouseDown={(e) =>
                      handlePinMouseDown(e, part.id, pin.id, wp)
                    }
                  />
                </g>
              );
            });
          })}

          {/* Selected Wire Re-Routing & Reconnection Handles */}
          {!isSimulating &&
            !activeDrawingWire &&
            dragMode.kind !== "reconnectWireEnd" &&
            wires.map((wire) => {
              if (!selectedWireIds.includes(wire.id)) return null;
              const p1 = pinPositionLookup.get(
                `${wire.from.partId}:${wire.from.pinId}`,
              );
              const p2 = pinPositionLookup.get(
                `${wire.to.partId}:${wire.to.pinId}`,
              );
              if (!p1 || !p2) return null;

              const { allPoints } = buildWirePath(
                p1,
                p2,
                wire.points,
                wire.style,
              );
              const basePoints =
                wire.style === "orthogonal"
                  ? allPoints.slice(1, -1)
                  : wire.points;
              const fullPoly = [p1, ...basePoints, p2];
              const fromGrip = getWireEndpointGripPos(p1, allPoints[1] ?? p2);
              const toGrip = getWireEndpointGripPos(
                p2,
                allPoints[allPoints.length - 2] ?? p1,
              );

              return (
                <g key={`handles-${wire.id}`}>
                  {/* Segment midpoint re-route handles */}
                  {fullPoly.slice(0, -1).map((a, segIdx) => {
                    const b = fullPoly[segIdx + 1];
                    const len = Math.hypot(b.x - a.x, b.y - a.y);
                    if (len < 18) return null;
                    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                    const axis = getSegmentDragAxis(
                      wire.style,
                      fullPoly,
                      segIdx,
                    );
                    const cursor =
                      axis === "x"
                        ? "ew-resize"
                        : axis === "y"
                          ? "ns-resize"
                          : "grab";
                    return (
                      <circle
                        key={`seg-${segIdx}`}
                        cx={mid.x}
                        cy={mid.y}
                        r={4}
                        fill="#eef4f8"
                        stroke="#1e5a8a"
                        strokeWidth={1.5}
                        data-wire-segment-handle={`${wire.id}:${segIdx}`}
                        style={{ cursor }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          if (e.button !== 0) return;
                          setDragMode({
                            kind: "dragWireSegment",
                            wireId: wire.id,
                            style: wire.style,
                            p1,
                            p2,
                            basePoints,
                            segIdx,
                            axis,
                            historyCaptured: false,
                          });
                        }}
                      >
                        <title>Drag segment to re-route wire</title>
                      </circle>
                    );
                  })}

                  {/* Existing manual bend point handles */}
                  {wire.points.map((bp, idx) => (
                    <circle
                      key={`bend-${idx}`}
                      cx={bp.x}
                      cy={bp.y}
                      r={5.5}
                      fill="#ffffff"
                      stroke="#1e5a8a"
                      strokeWidth={2}
                      data-wire-bend-handle={`${wire.id}:${idx}`}
                      style={{ cursor: "grab" }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        setDragMode({
                          kind: "moveBendPoint",
                          wireId: wire.id,
                          index: idx,
                          historyCaptured: false,
                        });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        updateWirePoints(
                          wire.id,
                          wire.points.filter((_, i) => i !== idx),
                          true,
                        );
                        playSfx("wireBend");
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        updateWirePoints(
                          wire.id,
                          wire.points.filter((_, i) => i !== idx),
                          true,
                        );
                        playSfx("wireBend");
                      }}
                    >
                      <title>
                        Drag to move bend · Right-click or double-click to
                        remove
                      </title>
                    </circle>
                  ))}

                  {/* Endpoint reconnect grips (offset along wire so pins stay clickable) */}
                  {(
                    [
                      {
                        end: "from" as const,
                        grip: fromGrip,
                        fixedEndpoint: wire.to,
                        fixedPos: p2,
                        origEndpoint: wire.from,
                        cursorPos: p1,
                        title: "Drag to reconnect wire start to another pin",
                      },
                      {
                        end: "to" as const,
                        grip: toGrip,
                        fixedEndpoint: wire.from,
                        fixedPos: p1,
                        origEndpoint: wire.to,
                        cursorPos: p2,
                        title: "Drag to reconnect wire end to another pin",
                      },
                    ] as const
                  ).map((g) => (
                    <circle
                      key={g.end}
                      cx={g.grip.x}
                      cy={g.grip.y}
                      r={4.5}
                      fill="#ffffff"
                      stroke="#15803d"
                      strokeWidth={1.8}
                      data-wire-endpoint-handle={`${wire.id}:${g.end}`}
                      style={{ cursor: "grab" }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        setDragMode({
                          kind: "reconnectWireEnd",
                          wireId: wire.id,
                          end: g.end,
                          fixedEndpoint: g.fixedEndpoint,
                          fixedPos: g.fixedPos,
                          origEndpoint: g.origEndpoint,
                          cursorPos: g.cursorPos,
                          snappedPin: null,
                        });
                      }}
                    >
                      <title>{g.title}</title>
                    </circle>
                  ))}
                </g>
              );
            })}

          {/* Sticky Notes Layer */}
          {showNotes &&
            notes.map((note) => {
              const isSelected = selectedNoteId === note.id;
              const isDraggingNote =
                dragMode.kind === "moveNote" && dragMode.noteId === note.id;
              const tiltDeg = getNoteTiltDeg(note.id);
              return (
                <foreignObject
                  key={note.id}
                  x={note.x}
                  y={note.y}
                  width={note.width}
                  height={note.height}
                  className="cb-note-foreign"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    selectNote(note.id);
                  }}
                  onContextMenu={(e) => {
                    selectNote(note.id);
                    openContextMenu("note", e, { noteId: note.id });
                  }}
                >
                  <div
                    className="cb-note-card"
                    data-selected={isSelected ? "true" : undefined}
                    data-dragging={isDraggingNote ? "true" : undefined}
                    style={{ "--note-tilt": `${tiltDeg}deg` } as React.CSSProperties}
                  >
                    <div
                      className="cb-note-paper"
                      style={{ backgroundColor: note.color }}
                    >
                      <div
                        className="cb-note-head"
                        title={
                          isSimulating
                            ? "Sticky note (locked during simulation)"
                            : "Drag sticky note"
                        }
                        style={{ cursor: isSimulating ? "default" : undefined }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          selectNote(note.id);
                          if (isSimulating) return;
                          const pt = clientToWorld(e.clientX, e.clientY);
                          setDragMode({
                            kind: "moveNote",
                            noteId: note.id,
                            startWorldX: pt.x,
                            startWorldY: pt.y,
                            origX: note.x,
                            origY: note.y,
                            historyCaptured: false,
                          });
                        }}
                      >
                        <button
                          type="button"
                          className="cb-note-delete"
                          disabled={isSimulating}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isSimulating) return;
                            selectNote(note.id);
                            deleteSelected();
                          }}
                          aria-label="Delete note"
                          title="Delete note"
                        >
                          ×
                        </button>
                      </div>
                      <textarea
                        className="cb-note-textarea"
                        placeholder="Write a note..."
                        value={note.text}
                        readOnly={isSimulating}
                        onFocus={() => {
                          if (!isSimulating) captureHistory();
                        }}
                        onChange={(e) =>
                          updateNote(note.id, { text: e.target.value }, false)
                        }
                      />
                    </div>
                    <svg
                      className="cb-note-curl"
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                    >
                      <path
                        d="M0 16 L16 0 L3.2 0 C1.6 0 0 1.6 0 3.2 Z"
                        fill={note.color}
                      />
                      <path
                        d="M0 16 L16 0 L3.2 0 C1.6 0 0 1.6 0 3.2 Z"
                        fill="rgba(255, 255, 255, 0.34)"
                      />
                      <path
                        d="M0 16 L16 0 L13.8 2.2 L2.2 13.8 Z"
                        fill="rgba(0, 0, 0, 0.09)"
                      />
                    </svg>
                  </div>
                </foreignObject>
              );
            })}

          {/* Drag-drop preview */}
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

          {/* Wire connection latch settle rings */}
          {wireLatches.map((l) => (
            <circle
              key={l.key}
              className="cb-wire-latch-ring"
              cx={l.x}
              cy={l.y}
              r={5}
              fill="none"
              stroke={l.color}
              strokeWidth={1.3}
            />
          ))}

          {/* Marquee multi-select box */}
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

      {parts.length === 0 && (
        <div className="cb-empty-hint">
          <h3>CircuitBench Workspace</h3>
          <p>
            Drag components from the right sidebar onto the grid, then click
            pins to draw wires.
          </p>
        </div>
      )}

      <PropertyInspector />

      <WorkspaceContextMenu
        menu={contextMenu}
        containerRect={contextMenuRect}
        onClose={() => setContextMenu(null)}
        onZoomIn={() => adjustZoom(1.15)}
        onZoomOut={() => adjustZoom(1 / 1.15)}
        onZoomToFit={handleZoomToFit}
      />

      {isSimulating &&
        simulationResult &&
        simulationResult.warnings.length > 0 && (
          <div className="cb-warnings-stack" role="status" aria-live="polite">
            {simulationResult.warnings.map((w) => {
              const targetIds = w.partIds ?? w.componentIds ?? [];
              const hasTargets = targetIds.length > 0;
              const icon =
                w.severity === "error" ? (
                  <OctagonAlert
                    size={13}
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                ) : w.severity === "warning" ? (
                  <AlertTriangle
                    size={13}
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                ) : (
                  <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                );

              return hasTargets ? (
                <button
                  key={w.id}
                  type="button"
                  className={`cb-warning-pill interactive ${w.severity}`}
                  title="Click to select affected component"
                  onMouseEnter={() =>
                    setHoveredWarning({
                      partIds: targetIds,
                      severity: w.severity,
                    })
                  }
                  onMouseLeave={() => setHoveredWarning(null)}
                  onFocus={() =>
                    setHoveredWarning({
                      partIds: targetIds,
                      severity: w.severity,
                    })
                  }
                  onBlur={() => setHoveredWarning(null)}
                  onClick={() => focusWarningParts(targetIds)}
                >
                  {icon}
                  <span>{w.message}</span>
                </button>
              ) : (
                <div key={w.id} className={`cb-warning-pill ${w.severity}`}>
                  {icon}
                  <span>{w.message}</span>
                </div>
              );
            })}
          </div>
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
