import { useCallback, useRef, useState, type RefObject } from "react";
import { renderDeviceArt } from "../../art/artRegistry";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { Point, WireEndpoint, WireStyle } from "../../types/circuit";
import { findById } from "../../utils/findById";
import {
  buildWirePath,
  computeDraggedWirePoints,
  findNearestSegmentIndex,
  findNearestWireTarget,
  getPartWorldBounds,
  getPinSnapRadius,
  getSegmentDragAxis,
  getWirePinPosition,
  simplifyOrthogonalPoints,
  snapToGrid,
  snapWireCursorPoint,
  type PinTarget,
  type SegmentDragAxis,
  type WireSnapTarget,
} from "../../utils/geometry";
import { playSfx } from "../../utils/sfx";
import { createPartSnapper, createWireSnapper } from "./pinSnapping";
import type { DrawingWireState } from "./WirePreviewLayer";

export type DragMode =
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
      snapParts: ReturnType<typeof createPartSnapper>;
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
      snappedWire: WireSnapTarget | null;
    }
  | {
      kind: "moveNote";
      noteId: string;
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
    };

interface UseCanvasInteractionsOptions {
  isSimulating: boolean;
  clientToWorld: (clientX: number, clientY: number) => Point;
  setViewport: ReturnType<typeof useCircuitStore.getState>["setViewport"];
  clearSelection: () => void;
  dismissContextMenu: () => void;
  openContextMenu: (
    kind: "part" | "wire" | "note",
    e: React.MouseEvent,
    extra: { partId?: string; wireId?: string; noteId?: string }
  ) => void;
  contextMenuOpenRef: RefObject<boolean>;
}

export function useCanvasInteractions({
  isSimulating,
  clientToWorld,
  setViewport,
  clearSelection,
  dismissContextMenu,
  openContextMenu,
  contextMenuOpenRef,
}: UseCanvasInteractionsOptions) {
  const addPart = useCircuitStore((s) => s.addPart);
  const moveParts = useCircuitStore((s) => s.moveParts);
  const captureHistory = useCircuitStore((s) => s.captureHistory);
  const selectPart = useCircuitStore((s) => s.selectPart);
  const setSelection = useCircuitStore((s) => s.setSelection);
  const addWire = useCircuitStore((s) => s.addWire);
  const addWireToJunction = useCircuitStore((s) => s.addWireToJunction);
  const selectWire = useCircuitStore((s) => s.selectWire);
  const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);
  const reconnectWireEnd = useCircuitStore((s) => s.reconnectWireEnd);
  const reconnectWireEndToJunction = useCircuitStore(
    (s) => s.reconnectWireEndToJunction
  );
  const selectNote = useCircuitStore((s) => s.selectNote);
  const updateNote = useCircuitStore((s) => s.updateNote);

  const [dragMode, setDragModeState] = useState<DragMode>({ kind: "none" });
  const dragModeRef = useRef<DragMode>({ kind: "none" });
  const dragHistoryCapturedRef = useRef(false);
  const lastDragDeltaRef = useRef<{ dx: number; dy: number } | null>(null);

  const setDragMode = useCallback((next: DragMode) => {
    if (next.kind === "none") {
      lastDragDeltaRef.current = null;
    }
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
      const next =
        typeof updater === "function" ? updater(drawingWireRef.current) : updater;
      if (next === drawingWireRef.current) return;
      drawingWireRef.current = next;
      setDrawingWireState(next);
    },
    []
  );

  const [dropPreview, setDropPreview] = useState<{
    deviceId: string;
    x: number;
    y: number;
  } | null>(null);

  const activeDrawingWire = isSimulating ? null : drawingWire;

  const isDrawingActiveNow = () =>
    !useCircuitStore.getState().isSimulating && drawingWireRef.current !== null;

  const [snapWire] = useState(createWireSnapper);
  const resolveSnappedPinFromStore = useCallback(
    (point: Point, exclude: WireEndpoint, fallback: PinTarget | null = null) =>
      snapWire(useCircuitStore.getState(), point, exclude) ?? fallback,
    [snapWire]
  );

  const resolveSnappedWireFromStore = useCallback(
    (point: Point, excludeWireId?: string) => {
      const { wires, parts, deviceMap, viewport } = useCircuitStore.getState();
      return findNearestWireTarget(
        point,
        wires,
        parts,
        deviceMap,
        getPinSnapRadius(viewport.zoom),
        { excludeWireId }
      );
    },
    []
  );

  const handleViewportEscape = useCallback(() => {
    if (drawingWireRef.current) {
      setDrawingWire(null);
      return true;
    }
    if (dragModeRef.current.kind === "reconnectWireEnd") {
      setDragMode({ kind: "none" });
      return true;
    }
    return false;
  }, [setDragMode, setDrawingWire]);

  const handleViewportEscapeIdle = useCallback(() => {
    if (!contextMenuOpenRef.current) clearSelection();
  }, [clearSelection, contextMenuOpenRef]);

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    dismissContextMenu();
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
        const wireTarget =
          resolveSnappedWireFromStore(pt) ?? activeDrawingWire.snappedWire;
        if (wireTarget) {
          addWireToJunction(
            activeDrawingWire.from,
            wireTarget,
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
      const vp = useCircuitStore.getState().viewport;
      dragHistoryCapturedRef.current = false;
      setDragMode({
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: vp.panX,
        origPanY: vp.panY,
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
        snapParts: createPartSnapper(origins),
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
      setDragMode({ kind: "dragWireSegment", ...payload });
    },
    [setDragMode]
  );

  const handleStartBendDrag = useCallback(
    (wireId: string, index: number) => {
      dragHistoryCapturedRef.current = false;
      setDragMode({ kind: "moveBendPoint", wireId, index });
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
        snappedWire: null,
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

  const handlePinMouseDown = useCallback(
    (e: React.MouseEvent, partId: string, pinId: string, pos: Point) => {
      e.stopPropagation();
      if (e.button !== 0 || useCircuitStore.getState().isSimulating) return;

      const nearestPin = resolveSnappedPinFromStore(
        clientToWorld(e.clientX, e.clientY),
        { partId: "", pinId: "" }
      );
      const target = nearestPin ?? { partId, pinId, pos };

      const currentDrawing = drawingWireRef.current;
      if (!currentDrawing) {
        setDrawingWire({
          from: { partId: target.partId, pinId: target.pinId },
          startPos: target.pos,
          bendPoints: [],
          cursorPos: target.pos,
          snappedPin: null,
          snappedWire: null,
          pointerDownClient: { x: e.clientX, y: e.clientY },
        });
        return;
      }

      if (
        currentDrawing.from.partId === target.partId &&
        currentDrawing.from.pinId === target.pinId
      ) {
        setDrawingWire(null);
        return;
      }

      addWire(
        currentDrawing.from,
        { partId: target.partId, pinId: target.pinId },
        currentDrawing.bendPoints
      );
      setDrawingWire(null);
    },
    [addWire, clientToWorld, resolveSnappedPinFromStore, setDrawingWire]
  );

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeDrawingWire) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setDrawingWire((prev) => {
        if (!prev) return null;
        const snappedPin = resolveSnappedPinFromStore(pt, prev.from);
        if (snappedPin) {
          if (
            prev.snappedPin?.partId === snappedPin.partId &&
            prev.snappedPin?.pinId === snappedPin.pinId &&
            prev.cursorPos.x === snappedPin.pos.x &&
            prev.cursorPos.y === snappedPin.pos.y
          ) {
            return prev;
          }
          return { ...prev, snappedPin, cursorPos: snappedPin.pos, snappedWire: null };
        }
        const snappedWire = resolveSnappedWireFromStore(pt);
        if (snappedWire) {
          if (
            !prev.snappedPin &&
            prev.snappedWire?.wireId === snappedWire.wireId &&
            prev.cursorPos.x === snappedWire.pos.x &&
            prev.cursorPos.y === snappedWire.pos.y
          ) {
            return prev;
          }
          return { ...prev, snappedPin: null, snappedWire, cursorPos: snappedWire.pos };
        }
        const anchor =
          prev.bendPoints[prev.bendPoints.length - 1] ?? prev.startPos;
        const nextCursor = snapWireCursorPoint(pt, [anchor]);
        if (
          !prev.snappedPin &&
          !prev.snappedWire &&
          prev.cursorPos.x === nextCursor.x &&
          prev.cursorPos.y === nextCursor.y
        ) {
          return prev;
        }
        return { ...prev, snappedPin: null, snappedWire: null, cursorPos: nextCursor };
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
      const snappedDx = snapToGrid(pt.x - activeDrag.startWorldX);
      const snappedDy = snapToGrid(pt.y - activeDrag.startWorldY);
      if (snappedDx === 0 && snappedDy === 0 && !dragHistoryCapturedRef.current) {
        return;
      }
      const prevDelta = lastDragDeltaRef.current;
      if (prevDelta && prevDelta.dx === snappedDx && prevDelta.dy === snappedDy) {
        return;
      }
      lastDragDeltaRef.current = { dx: snappedDx, dy: snappedDy };

      if (!dragHistoryCapturedRef.current) {
        dragHistoryCapturedRef.current = true;
        captureHistory();
      }
      const moves = activeDrag.snapParts(useCircuitStore.getState(), {
        x: snappedDx,
        y: snappedDy,
      });
      moveParts(moves, false);
      return;
    }

    if (activeDrag.kind === "pendingWireDrag") {
      const dist = Math.hypot(
        e.clientX - activeDrag.startClient.x,
        e.clientY - activeDrag.startClient.y
      );
      if (dist < 4) return;
      const { wires, parts, deviceMap } = useCircuitStore.getState();
      const wire = findById(wires, activeDrag.wireId);
      if (!wire) {
        setDragMode({ kind: "none" });
        return;
      }
      const p1 = getWirePinPosition(parts, deviceMap, wire.from);
      const p2 = getWirePinPosition(parts, deviceMap, wire.to);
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
      const snappedWire = snappedPin
        ? null
        : resolveSnappedWireFromStore(pt, activeDrag.wireId);
      setDragMode({
        ...activeDrag,
        snappedPin,
        snappedWire,
        cursorPos: snappedPin
          ? snappedPin.pos
          : snappedWire
            ? snappedWire.pos
            : pt,
      });
      return;
    }

    if (activeDrag.kind === "moveBendPoint") {
      const pt = clientToWorld(e.clientX, e.clientY);
      const { wires, parts, deviceMap } = useCircuitStore.getState();
      const wire = findById(wires, activeDrag.wireId);
      if (!wire) return;
      const p1 = getWirePinPosition(parts, deviceMap, wire.from);
      const p2 = getWirePinPosition(parts, deviceMap, wire.to);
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
      const prevDelta = lastDragDeltaRef.current;
      if (prevDelta && prevDelta.dx === dx && prevDelta.dy === dy) return;
      lastDragDeltaRef.current = { dx, dy };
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
    const currentWire = drawingWireRef.current;
    if (currentWire && e.type === "mouseup") {
      const down = currentWire.pointerDownClient;
      if (down) {
        const dragDist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (dragDist >= 6) {
          const pt = clientToWorld(e.clientX, e.clientY);
          const target = resolveSnappedPinFromStore(
            pt,
            currentWire.from,
            currentWire.snappedPin
          );
          if (target) {
            addWire(
              currentWire.from,
              { partId: target.partId, pinId: target.pinId },
              currentWire.bendPoints
            );
            setDrawingWire(null);
            dragHistoryCapturedRef.current = false;
            setDragMode({ kind: "none" });
            return;
          }
          const wireTarget =
            resolveSnappedWireFromStore(pt) ?? currentWire.snappedWire;
          if (wireTarget) {
            addWireToJunction(
              currentWire.from,
              wireTarget,
              currentWire.bendPoints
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
        } else {
          const wireTarget =
            resolveSnappedWireFromStore(pt, activeDrag.wireId) ??
            activeDrag.snappedWire;
          if (wireTarget) {
            reconnectWireEndToJunction(
              activeDrag.wireId,
              activeDrag.end,
              wireTarget
            );
          }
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
      const wire = findById(useCircuitStore.getState().wires, activeDrag.wireId);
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
      const nextX = snapToGrid(pt.x);
      const nextY = snapToGrid(pt.y);
      setDropPreview((prev) =>
        prev && prev.deviceId === deviceId && prev.x === nextX && prev.y === nextY
          ? prev
          : { deviceId, x: nextX, y: nextY }
      );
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

  return {
    dragMode,
    drawingWire,
    setDrawingWire,
    activeDrawingWire,
    dropPreview,
    setDropPreview,
    handleViewportEscape,
    handleViewportEscapeIdle,
    handleSvgMouseDown,
    handleSvgMouseMove,
    handleSvgMouseUp,
    handlePartMouseDown,
    handlePartContextMenu,
    handleWireMouseDown,
    handleWireContextMenu,
    handleStartSegmentDrag,
    handleStartBendDrag,
    handleStartReconnectEnd,
    handleStartMoveNote,
    handleNoteContextMenu,
    handlePinMouseDown,
    handleDragOver,
    handleDrop,
  };
}
