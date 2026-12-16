"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { renderDeviceArt } from "../art/artRegistry";
import { getDevicePins } from "../registry/deviceLoader";
import { useCircuitStore } from "../store/useCircuitStore";
import {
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
  getPartWorldBounds,
  getPinSnapRadius,
  getPinWorldPos,
  getSegmentDragAxis,
  PinTarget,
  SegmentDragAxis,
  simplifyOrthogonalPoints,
  snapToGrid,
  snapWireCursorPoint,
} from "../utils/geometry";
import {
  CanvasNotesLayer,
  CanvasPartsLayer,
  CanvasPinsLayer,
  CanvasWireHandlesLayer,
  CanvasWiresLayer,
} from "./canvas/CanvasLayers";
import { CanvasZoomControls } from "./CanvasZoomControls";
import { PropertyInspector } from "./PropertyInspector";
import {
  WorkspaceContextMenu,
  WorkspaceContextMenuState,
} from "./WorkspaceContextMenu";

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
  <g className="cb-pin-snap-indicator" data-wire-snap-indicator="true">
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

const ReconnectWirePreview: React.FC<{
  wireId: string;
  end: "from" | "to";
  fixedPos: Point;
  cursorPos: Point;
  snappedPin: PinTarget | null;
}> = React.memo(({ wireId, end, fixedPos, cursorPos, snappedPin }) => {
  const wire = useCircuitStore(
    useCallback((s) => s.wires.find((w) => w.id === wireId), [wireId])
  );
  if (!wire) return null;
  const start = end === "to" ? fixedPos : cursorPos;
  const finish = end === "to" ? cursorPos : fixedPos;
  const { d } = buildWirePath(start, finish, wire.points, wire.style);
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
      {snappedPin && <PinSnapIndicator pos={snappedPin.pos} />}
    </g>
  );
});
ReconnectWirePreview.displayName = "ReconnectWirePreview";

const EMPTY_SEATING_SET = new Set<string>();

export const WorkspaceCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const viewport = useCircuitStore((s) => s.viewport);
  const setViewport = useCircuitStore((s) => s.setViewport);
  const zoomToFit = useCircuitStore((s) => s.zoomToFit);
  const hasParts = useCircuitStore((s) => s.parts.length > 0);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const wireColor = useCircuitStore((s) => s.wireColor);
  const wireStyle = useCircuitStore((s) => s.wireStyle);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const warnings = useCircuitStore((s) =>
    s.isSimulating ? (s.simulationResult?.warnings ?? null) : null
  );

  const addPart = useCircuitStore((s) => s.addPart);
  const moveParts = useCircuitStore((s) => s.moveParts);
  const captureHistory = useCircuitStore((s) => s.captureHistory);
  const selectPart = useCircuitStore((s) => s.selectPart);
  const setSelection = useCircuitStore((s) => s.setSelection);
  const clearSelection = useCircuitStore((s) => s.clearSelection);
  const addWire = useCircuitStore((s) => s.addWire);
  const selectWire = useCircuitStore((s) => s.selectWire);
  const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);
  const reconnectWireEnd = useCircuitStore((s) => s.reconnectWireEnd);
  const selectNote = useCircuitStore((s) => s.selectNote);
  const updateNote = useCircuitStore((s) => s.updateNote);

  const [dragMode, setDragModeState] = useState<DragMode>({ kind: "none" });
  const dragModeRef = useRef<DragMode>({ kind: "none" });
  const dragHistoryCapturedRef = useRef(false);

  const setDragMode = useCallback((next: DragMode) => {
    dragModeRef.current = next;
    setDragModeState(next);
  }, []);

  const [drawingWire, setDrawingWireState] = useState<DrawingWireState | null>(
    null
  );
  const drawingWireRef = useRef<DrawingWireState | null>(null);
  const setDrawingWire = useCallback(
    (
      updater:
        | DrawingWireState
        | null
        | ((prev: DrawingWireState | null) => DrawingWireState | null)
    ) => {
      if (typeof updater === "function") {
        setDrawingWireState((prev) => {
          const next = updater(prev);
          drawingWireRef.current = next;
          return next;
        });
      } else {
        drawingWireRef.current = updater;
        setDrawingWireState(updater);
      }
    },
    []
  );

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
    () => new Set()
  );
  const [wireLatches, setWireLatches] = useState<
    { key: string; x: number; y: number; color: string }[]
  >([]);
  const [hoveredWarning, setHoveredWarning] = useState<{
    partIds: string[];
    severity: WarningSeverity;
  } | null>(null);

  const prevPartIdsRef = useRef<Set<string> | null>(null);
  const prevWireEndsRef = useRef<Map<
    string,
    { from: string; to: string }
  > | null>(null);

  const activeDrawingWire = isSimulating ? null : drawingWire;

  const isDrawingActiveNow = () =>
    !useCircuitStore.getState().isSimulating && drawingWireRef.current !== null;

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
    [setViewport]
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
        } else if (dragModeRef.current.kind === "reconnectWireEnd") {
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
    contextMenu,
    clearSelection,
    zoomToFit,
    adjustZoom,
    setViewport,
    setDragMode,
  ]);

  // Subtle grid-seat confirmation and wire latch rings via store subscription
  useEffect(() => {
    const timers: number[] = [];

    const handlePartsChange = (parts: ReturnType<typeof useCircuitStore.getState>["parts"]) => {
      const currIds = new Set(parts.map((p) => p.id));
      const prev = prevPartIdsRef.current;
      prevPartIdsRef.current = currIds;
      if (!prev) return;

      const added = parts.filter((p) => !prev.has(p.id)).map((p) => p.id);
      if (
        added.length === 0 ||
        (prev.size === 0 && added.length > 2) ||
        (prev.size > 0 && added.length === parts.length)
      ) {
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
      timers.push(t);
    };

    const handleWiresChange = (
      state: ReturnType<typeof useCircuitStore.getState>
    ) => {
      const nextMap = new Map<string, { from: string; to: string }>();
      for (const w of state.wires) {
        nextMap.set(w.id, {
          from: `${w.from.partId}:${w.from.pinId}`,
          to: `${w.to.partId}:${w.to.pinId}`,
        });
      }
      const prev = prevWireEndsRef.current;
      prevWireEndsRef.current = nextMap;
      if (!prev) return;

      const freshLatches: { key: string; x: number; y: number; color: string }[] = [];
        const pushLatch = (wireId: string, end: string, partId: string, pinId: string) => {
        const part = state.parts.find((p) => p.id === partId);
        const def = part ? state.deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === pinId)
            : undefined;
        if (part && pin) {
          const pos = getPinWorldPos(part, pin);
          freshLatches.push({
            key: `${wireId}-${end}-${Date.now()}`,
            x: pos.x,
            y: pos.y,
            color: "#15803d",
          });
        }
      };

      for (const w of state.wires) {
        const prevEnd = prev.get(w.id);
        const fromKey = `${w.from.partId}:${w.from.pinId}`;
        const toKey = `${w.to.partId}:${w.to.pinId}`;
        if (!prevEnd && state.wires.length - prev.size <= 2) {
          pushLatch(w.id, "to", w.to.partId, w.to.pinId);
        } else if (prevEnd) {
          if (prevEnd.from !== fromKey) {
            pushLatch(w.id, "from", w.from.partId, w.from.pinId);
          }
          if (prevEnd.to !== toKey) {
            pushLatch(w.id, "to", w.to.partId, w.to.pinId);
          }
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
      timers.push(showTimer, hideTimer);
    };

    const initial = useCircuitStore.getState();
    prevPartIdsRef.current = new Set(initial.parts.map((p) => p.id));
    prevWireEndsRef.current = new Map(
      initial.wires.map((w) => [
        w.id,
        {
          from: `${w.from.partId}:${w.from.pinId}`,
          to: `${w.to.partId}:${w.to.pinId}`,
        },
      ])
    );

    let prevParts = initial.parts;
    let prevWires = initial.wires;
    const unsubscribe = useCircuitStore.subscribe((next) => {
      if (next.parts !== prevParts) {
        prevParts = next.parts;
        handlePartsChange(next.parts);
      }
      if (next.wires !== prevWires) {
        prevWires = next.wires;
        handleWiresChange(next);
      }
    });

    return () => {
      unsubscribe();
      for (const t of timers) window.clearTimeout(t);
    };
  }, []);

  const activeHoveredWarning = isSimulating ? hoveredWarning : null;

  const clientToWorld = useCallback((clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const vp = useCircuitStore.getState().viewport;
    return {
      x: (clientX - rect.left - vp.panX) / vp.zoom,
      y: (clientY - rect.top - vp.panY) / vp.zoom,
    };
  }, []);

  const resolveSnappedPinFromStore = useCallback(
    (
      pt: Point,
      exclude: WireEndpoint,
      fallback: PinTarget | null = null
    ): PinTarget | null => {
      const { parts, deviceMap, viewport: vp } = useCircuitStore.getState();
      const targets: PinTarget[] = [];
      for (const part of parts) {
        const def = deviceMap[part.deviceId];
        if (!def) continue;
        for (const pin of getDevicePins(def, part)) {
          targets.push({
            partId: part.id,
            pinId: pin.id,
            name: pin.name,
            pos: getPinWorldPos(part, pin),
          });
        }
      }
      return (
        findNearestPinTarget(pt, targets, getPinSnapRadius(vp.zoom), exclude) ??
        fallback
      );
    },
    []
  );

  const focusWarningParts = (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    setSelection(targetIds, []);
    const targetPart = useCircuitStore
      .getState()
      .parts.find((p) => p.id === targetIds[0]);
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

  const handleZoomToFit = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    zoomToFit(rect?.width ?? 1000, rect?.height ?? 700);
  }, [zoomToFit]);

  const openContextMenu = useCallback(
    (
      kind: WorkspaceContextMenuState["kind"],
      e: React.MouseEvent,
      extra?: { partId?: string; wireId?: string; noteId?: string }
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
    },
    [clientToWorld]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (contextMenu) setContextMenu(null);
    if ((e.target as Element | null)?.closest?.('[data-dial-control="true"]')) {
      return;
    }
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    adjustZoom(factor, { x: e.clientX, y: e.clientY });
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (contextMenu) setContextMenu(null);
    if (activeDrawingWire) {
      if (e.button === 0) {
        const pt = clientToWorld(e.clientX, e.clientY);
        const target = resolveSnappedPinFromStore(
          pt,
          activeDrawingWire.from,
          activeDrawingWire.snappedPin
        );
        if (target) {
          addWire(
            activeDrawingWire.from,
            { partId: target.partId, pinId: target.pinId },
            activeDrawingWire.bendPoints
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
          prev ? { ...prev, bendPoints: [...prev.bendPoints, snapped] } : null
        );
        playSfx("wireBend");
      } else if (e.button === 2) {
        setDrawingWire(null);
      }
      return;
    }

    if (e.button === 1 || (e.button === 0 && !e.shiftKey)) {
      if (e.button === 0) clearSelection();
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: viewport.panX,
        origPanY: viewport.panY,
      });
    } else if (e.button === 0 && e.shiftKey) {
      const pt = clientToWorld(e.clientX, e.clientY);
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "marquee",
        startWorldX: pt.x,
        startWorldY: pt.y,
        currWorldX: pt.x,
        currWorldY: pt.y,
      });
    }
  };

  const handlePartMouseDown = useCallback(
    (e: React.MouseEvent, partId: string) => {
      if (isDrawingActiveNow()) return;
      e.stopPropagation();
      if (e.button !== 0) return;

      const {
        selectedPartIds,
        parts,
        isSimulating: simRunning,
      } = useCircuitStore.getState();
      const alreadySelected = selectedPartIds.includes(partId);
      if (e.shiftKey) {
        selectPart(partId, true);
      } else if (!alreadySelected) {
        selectPart(partId, false);
      }

      if (simRunning) return;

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

      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "moveParts",
        startWorldX: worldPt.x,
        startWorldY: worldPt.y,
        origins,
      });
    },
    [clientToWorld, selectPart, setDragMode]
  );

  const handlePartContextMenu = useCallback(
    (e: React.MouseEvent, partId: string) => {
      if (isDrawingActiveNow()) return;
      const { selectedPartIds } = useCircuitStore.getState();
      if (!selectedPartIds.includes(partId)) {
        selectPart(partId, false);
      }
      openContextMenu("part", e, { partId });
    },
    [openContextMenu, selectPart]
  );

  const handleWireMouseDown = useCallback(
    (e: React.MouseEvent, wireId: string) => {
      if (isDrawingActiveNow()) return;
      e.stopPropagation();
      const { selectedWireIds, isSimulating: simRunning } =
        useCircuitStore.getState();
      if (!selectedWireIds.includes(wireId) || e.shiftKey) {
        selectWire(wireId, e.shiftKey);
      }
      if (!simRunning && e.button === 0 && !e.shiftKey) {
        dragHistoryCapturedRef.current = false;
        setDragMode({
          kind: "pendingWireDrag",
          wireId,
          startClient: { x: e.clientX, y: e.clientY },
          startWorld: clientToWorld(e.clientX, e.clientY),
        });
      }
    },
    [clientToWorld, selectWire, setDragMode]
  );

  const handleWireContextMenu = useCallback(
    (e: React.MouseEvent, wireId: string) => {
      if (isDrawingActiveNow()) return;
      const { selectedWireIds } = useCircuitStore.getState();
      if (!selectedWireIds.includes(wireId)) {
        selectWire(wireId, false);
      }
      openContextMenu("wire", e, { wireId });
    },
    [openContextMenu, selectWire]
  );

  const handleStartSegmentDrag = useCallback(
    (payload: {
      wireId: string;
      style: WireStyle;
      p1: Point;
      p2: Point;
      basePoints: Point[];
      segIdx: number;
      axis: SegmentDragAxis;
    }) => {
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "dragWireSegment",
        ...payload,
      });
    },
    [setDragMode]
  );

  const handleStartBendDrag = useCallback(
    (wireId: string, index: number) => {
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "moveBendPoint",
        wireId,
        index,
      });
    },
    [setDragMode]
  );

  const handleStartReconnectEnd = useCallback(
    (payload: {
      wireId: string;
      end: "from" | "to";
      fixedEndpoint: WireEndpoint;
      fixedPos: Point;
      origEndpoint: WireEndpoint;
      cursorPos: Point;
    }) => {
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "reconnectWireEnd",
        ...payload,
        snappedPin: null,
      });
    },
    [setDragMode]
  );

  const handleStartMoveNote = useCallback(
    (e: React.MouseEvent, noteId: string, origX: number, origY: number) => {
      e.stopPropagation();
      selectNote(noteId);
      if (useCircuitStore.getState().isSimulating) return;
      const pt = clientToWorld(e.clientX, e.clientY);
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "moveNote",
        noteId,
        startWorldX: pt.x,
        startWorldY: pt.y,
        origX,
        origY,
      });
    },
    [clientToWorld, selectNote, setDragMode]
  );

  const handleNoteContextMenu = useCallback(
    (e: React.MouseEvent, noteId: string) => {
      openContextMenu("note", e, { noteId });
    },
    [openContextMenu]
  );

  const handlePinMouseEnter = useCallback(
    (
      partId: string,
      pinId: string,
      name: string,
      clientX: number,
      clientY: number
    ) => {
      setHoveredPin({ partId, pinId, name, clientX, clientY });
    },
    []
  );

  const handlePinMouseMove = useCallback((clientX: number, clientY: number) => {
    setHoveredPin((prev) => (prev ? { ...prev, clientX, clientY } : null));
  }, []);

  const handlePinMouseLeave = useCallback(() => {
    setHoveredPin(null);
  }, []);

  const handlePinMouseDown = useCallback(
    (e: React.MouseEvent, partId: string, pinId: string, pos: Point) => {
      e.stopPropagation();
      if (e.button !== 0 || useCircuitStore.getState().isSimulating) return;

      const currentDrawing = drawingWireRef.current;
      if (!currentDrawing) {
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
        currentDrawing.from.partId === partId &&
        currentDrawing.from.pinId === pinId
      ) {
        setDrawingWire(null);
        return;
      }

      addWire(
        currentDrawing.from,
        { partId, pinId },
        currentDrawing.bendPoints
      );
      setDrawingWire(null);
    },
    [addWire, setDrawingWire]
  );

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeDrawingWire) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDrawingWire((prev) => {
        if (!prev) return null;
        const snappedPin = resolveSnappedPinFromStore(pt, prev.from);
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

    const activeDrag = dragModeRef.current;
    if (activeDrag.kind === "none") return;

    if (activeDrag.kind === "pan") {
      const dx = e.clientX - activeDrag.startClientX;
      const dy = e.clientY - activeDrag.startClientY;
      setViewport({
        panX: activeDrag.origPanX + dx,
        panY: activeDrag.origPanY + dy,
      });
      return;
    }

    if (activeDrag.kind === "moveParts") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const dx = pt.x - activeDrag.startWorldX;
      const dy = pt.y - activeDrag.startWorldY;
      const snappedDx = snapToGrid(dx);
      const snappedDy = snapToGrid(dy);
      if (
        snappedDx === 0 &&
        snappedDy === 0 &&
        !dragHistoryCapturedRef.current
      ) {
        return;
      }

      if (!dragHistoryCapturedRef.current) {
        dragHistoryCapturedRef.current = true;
        captureHistory();
      }
      moveParts(
        activeDrag.origins.map((o) => ({
          id: o.id,
          x: o.x + snappedDx,
          y: o.y + snappedDy,
        })),
        false
      );
      return;
    }

    if (activeDrag.kind === "pendingWireDrag") {
      const dist = Math.hypot(
        e.clientX - activeDrag.startClient.x,
        e.clientY - activeDrag.startClient.y
      );
      if (dist < 4) return;
      const { wires, parts, deviceMap } = useCircuitStore.getState();
      const wire = wires.find((w) => w.id === activeDrag.wireId);
      if (!wire) {
        setDragMode({ kind: "none" });
        return;
      }
      const getPos = (ep: WireEndpoint): Point | null => {
        const part = parts.find((p) => p.id === ep.partId);
        const def = part ? deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === ep.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      };
      const p1 = getPos(wire.from);
      const p2 = getPos(wire.to);
      if (!p1 || !p2) {
        setDragMode({ kind: "none" });
        return;
      }
      const { allPoints } = buildWirePath(p1, p2, wire.points, wire.style);
      const basePoints =
        wire.style === "orthogonal" ? allPoints.slice(1, -1) : wire.points;
      const fullPoly = [p1, ...basePoints, p2];
      const segIdx = findNearestSegmentIndex(activeDrag.startWorld, fullPoly);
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

      const recordFirst = !dragHistoryCapturedRef.current;
      dragHistoryCapturedRef.current = true;
      updateWirePoints(wire.id, nextPts, recordFirst);
      setDragMode({
        kind: "dragWireSegment",
        wireId: wire.id,
        style: wire.style,
        p1,
        p2,
        basePoints,
        segIdx,
        axis,
      });
      return;
    }

    if (activeDrag.kind === "dragWireSegment") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const nextPts = computeDraggedWirePoints({
        style: activeDrag.style,
        p1: activeDrag.p1,
        p2: activeDrag.p2,
        basePoints: activeDrag.basePoints,
        segIdx: activeDrag.segIdx,
        axis: activeDrag.axis,
        cursor: pt,
      });
      const recordFirst = !dragHistoryCapturedRef.current;
      dragHistoryCapturedRef.current = true;
      updateWirePoints(activeDrag.wireId, nextPts, recordFirst);
      return;
    }

    if (activeDrag.kind === "reconnectWireEnd") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const snappedPin = resolveSnappedPinFromStore(
        pt,
        activeDrag.fixedEndpoint
      );
      setDragMode({
        ...activeDrag,
        snappedPin,
        cursorPos: snappedPin ? snappedPin.pos : pt,
      });
      return;
    }

    if (activeDrag.kind === "moveBendPoint") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const { wires, parts, deviceMap } = useCircuitStore.getState();
      const wire = wires.find((w) => w.id === activeDrag.wireId);
      if (!wire) return;
      const getPos = (ep: WireEndpoint): Point | null => {
        const part = parts.find((p) => p.id === ep.partId);
        const def = part ? deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === ep.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      };
      const p1 = getPos(wire.from);
      const p2 = getPos(wire.to);
      const prevAnchor =
        activeDrag.index > 0 ? wire.points[activeDrag.index - 1] : p1;
      const nextAnchor =
        activeDrag.index < wire.points.length - 1
          ? wire.points[activeDrag.index + 1]
          : p2;
      const anchors = [prevAnchor, nextAnchor].filter((a): a is Point =>
        Boolean(a)
      );
      const snappedPt = snapWireCursorPoint(pt, anchors);
      const nextPts = wire.points.map((p, idx) =>
        idx === activeDrag.index ? snappedPt : p
      );
      const recordFirst = !dragHistoryCapturedRef.current;
      dragHistoryCapturedRef.current = true;
      updateWirePoints(activeDrag.wireId, nextPts, recordFirst);
      return;
    }

    if (activeDrag.kind === "moveNote") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const dx = snapToGrid(pt.x - activeDrag.startWorldX);
      const dy = snapToGrid(pt.y - activeDrag.startWorldY);
      if (dx === 0 && dy === 0 && !dragHistoryCapturedRef.current) return;
      const recordFirst = !dragHistoryCapturedRef.current;
      if (recordFirst) {
        dragHistoryCapturedRef.current = true;
        playSfx("notePeel");
      }
      updateNote(
        activeDrag.noteId,
        { x: activeDrag.origX + dx, y: activeDrag.origY + dy },
        recordFirst
      );
      return;
    }

    if (activeDrag.kind === "marquee") {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDragMode({ ...activeDrag, currWorldX: pt.x, currWorldY: pt.y });
    }
  };

  const handleSvgMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (drawingWire && e.type === "mouseup") {
      const down = drawingWire.pointerDownClient;
      if (down) {
        const dragDist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (dragDist >= 6) {
          const pt = clientToWorld(e.clientX, e.clientY);
          const target = resolveSnappedPinFromStore(
            pt,
            drawingWire.from,
            drawingWire.snappedPin
          );
          if (target) {
            addWire(
              drawingWire.from,
              { partId: target.partId, pinId: target.pinId },
              drawingWire.bendPoints
            );
            setDrawingWire(null);
            dragHistoryCapturedRef.current = false;
            setDragMode({ kind: "none" });
            return;
          }
        }
        setDrawingWire((prev) =>
          prev ? { ...prev, pointerDownClient: undefined } : null
        );
      }
    }

    const activeDrag = dragModeRef.current;

    if (activeDrag.kind === "reconnectWireEnd") {
      if (e.type === "mouseup") {
        const pt = clientToWorld(e.clientX, e.clientY);
        const target = resolveSnappedPinFromStore(
          pt,
          activeDrag.fixedEndpoint,
          activeDrag.snappedPin
        );
        if (target) {
          reconnectWireEnd(activeDrag.wireId, activeDrag.end, {
            partId: target.partId,
            pinId: target.pinId,
          });
        }
      }
      dragHistoryCapturedRef.current = false;
      setDragMode({ kind: "none" });
      return;
    }

    if (
      activeDrag.kind === "dragWireSegment" &&
      activeDrag.style === "orthogonal"
    ) {
      const wire = useCircuitStore
        .getState()
        .wires.find((w) => w.id === activeDrag.wireId);
      if (wire) {
        const simplified = simplifyOrthogonalPoints(
          wire.points,
          activeDrag.p1,
          activeDrag.p2
        );
        updateWirePoints(wire.id, simplified, false);
      }
      dragHistoryCapturedRef.current = false;
      setDragMode({ kind: "none" });
      return;
    }

    if (activeDrag.kind === "marquee") {
      const minX = Math.min(activeDrag.startWorldX, activeDrag.currWorldX);
      const maxX = Math.max(activeDrag.startWorldX, activeDrag.currWorldX);
      const minY = Math.min(activeDrag.startWorldY, activeDrag.currWorldY);
      const maxY = Math.max(activeDrag.startWorldY, activeDrag.currWorldY);

      const { parts, deviceMap } = useCircuitStore.getState();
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

    if (activeDrag.kind === "moveNote" && dragHistoryCapturedRef.current) {
      playSfx("noteStick");
    }

    dragHistoryCapturedRef.current = false;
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
      "application/x-circuitbench-component"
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
    if (!deviceId || !useCircuitStore.getState().deviceMap[deviceId]) return;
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

  const hoveredVoltage = useCircuitStore(
    useCallback(
      (s) =>
        activeTooltipPin && s.isSimulating && s.simulationResult
          ? s.simulationResult.componentOutputs[activeTooltipPin.partId]
              ?.pinVoltages[activeTooltipPin.pinId]
          : undefined,
      [activeTooltipPin]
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
  const stableWireStart = useMemo(
    () => activeDrawingWire?.from ?? null,
    [activeDrawingWire?.from]
  );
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
          <CanvasPartsLayer
            zoom={viewport.zoom}
            isSimulating={isSimulating}
            isDrawingWire={Boolean(activeDrawingWire)}
            seatingPartIds={
              seatingPartIds.size > 0 ? seatingPartIds : EMPTY_SEATING_SET
            }
            hoveredWarning={activeHoveredWarning}
            onPartMouseDown={handlePartMouseDown}
            onPartContextMenu={handlePartContextMenu}
          />

          <CanvasWiresLayer
            isSimulating={isSimulating}
            isDrawingWire={Boolean(activeDrawingWire)}
            reconnectingWireId={
              dragMode.kind === "reconnectWireEnd" ? dragMode.wireId : null
            }
            onWireMouseDown={handleWireMouseDown}
            onWireContextMenu={handleWireContextMenu}
            clientToWorld={clientToWorld}
          />

          {!isSimulating && dragMode.kind === "reconnectWireEnd" && (
            <ReconnectWirePreview
              wireId={dragMode.wireId}
              end={dragMode.end}
              fixedPos={dragMode.fixedPos}
              cursorPos={dragMode.cursorPos}
              snappedPin={dragMode.snappedPin}
            />
          )}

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
                        wireStyle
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

          <CanvasPinsLayer
            isSimulating={isSimulating}
            isWiring={
              Boolean(activeDrawingWire) ||
              (!isSimulating && dragMode.kind === "reconnectWireEnd")
            }
            hoveredPin={stableHoveredPinKey}
            wireStart={stableWireStart}
            snappedPin={stableSnappedPin}
            onPinMouseEnter={handlePinMouseEnter}
            onPinMouseMove={handlePinMouseMove}
            onPinMouseLeave={handlePinMouseLeave}
            onPinMouseDown={handlePinMouseDown}
          />

          <CanvasWireHandlesLayer
            visible={
              !isSimulating &&
              !activeDrawingWire &&
              dragMode.kind !== "reconnectWireEnd"
            }
            onStartSegmentDrag={handleStartSegmentDrag}
            onStartBendDrag={handleStartBendDrag}
            onStartReconnectEnd={handleStartReconnectEnd}
          />

          <CanvasNotesLayer
            isSimulating={isSimulating}
            draggingNoteId={
              dragMode.kind === "moveNote" ? dragMode.noteId : null
            }
            onStartMoveNote={handleStartMoveNote}
            onNoteContextMenu={handleNoteContextMenu}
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
              stroke={l.color}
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
          <h3>Cirkit Workspace</h3>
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

      {isSimulating && warnings && warnings.length > 0 && (
        <div className="cb-warnings-stack" role="status" aria-live="polite">
          {warnings.map((w) => {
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
