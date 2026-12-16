"use client";

import React, { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { OverloadSpark, renderDeviceArt } from "../../art/artRegistry";
import { getDevicePins } from "../../registry/deviceLoader";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useCircuitStore } from "../../store/useCircuitStore";
import {
  DevicePin,
  Point,
  WarningSeverity,
  WireEndpoint,
  WireStyle,
} from "../../types/circuit";
import {
  buildWirePath,
  getPartSvgTransform,
  getPinWorldPos,
  getSegmentDragAxis,
  getWireEndpointGripPos,
  insertBendPointInNearestSegment,
  SegmentDragAxis,
} from "../../utils/geometry";
import { playSfx } from "../../utils/sfx";

const EMPTY_IDS: string[] = [];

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

function getNoteTiltDeg(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const tilts = [-1.1, -0.55, 0.45, 0.95, -0.8, 0.7];
  return tilts[Math.abs(h) % tilts.length];
}

/* -------------------------------------------------------------------------- */
/* Parts Layer                                                                */
/* -------------------------------------------------------------------------- */

interface CanvasPartItemProps {
  partId: string;
  zoom: number;
  isSimulating: boolean;
  isDrawingWire: boolean;
  isSeating: boolean;
  warningSeverity: WarningSeverity | null;
  onPartMouseDown: (e: React.MouseEvent, partId: string) => void;
  onPartContextMenu: (e: React.MouseEvent, partId: string) => void;
}

const CanvasPartItem: React.FC<CanvasPartItemProps> = React.memo(
  ({
    partId,
    zoom,
    isSimulating,
    isDrawingWire,
    isSeating,
    warningSeverity,
    onPartMouseDown,
    onPartContextMenu,
  }) => {
    const part = useCircuitStore(
      useCallback((s) => s.parts.find((p) => p.id === partId), [partId])
    );
    const def = useCircuitStore(
      useCallback(
        (s) => (part ? s.deviceMap[part.deviceId] : undefined),
        [part]
      )
    );
    const selected = useCircuitStore(
      useCallback((s) => s.selectedPartIds.includes(partId), [partId])
    );
    const simOutput = useCircuitStore(
      useCallback(
        (s) =>
          isSimulating ? s.simulationResult?.componentOutputs[partId] : undefined,
        [isSimulating, partId]
      )
    );
    const updatePartProperty = useCircuitStore((s) => s.updatePartProperty);

    const rendered = useMemo(() => {
      if (!part || !def) return null;
      return renderDeviceArt(def.art, {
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
          } else if (action === "toggleProp" && typeof payload === "string") {
            const curr = Boolean(part.properties[payload] ?? false);
            updatePartProperty(part.id, payload, !curr);
          } else if (action === "resetMcu") {
            if (!isSimulating) return;
            void useArduinoStore.getState().resetMcuSimulation(part.id);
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
      });
    }, [part, def, simOutput, isSimulating, updatePartProperty]);

    if (!part || !def || !rendered) return null;

    const transform = getPartSvgTransform(part);
    const warningStroke =
      warningSeverity === "error" ? "#b42318" : "#b45309";

    return (
      <g
        data-part-id={part.id}
        onMouseDown={(e) => onPartMouseDown(e, part.id)}
        onContextMenu={(e) => onPartContextMenu(e, part.id)}
        style={{
          cursor: isDrawingWire
            ? "crosshair"
            : isSimulating
              ? "pointer"
              : "move",
        }}
      >
        <g transform={transform}>
          <g className={isSeating ? "cb-part-seat" : undefined}>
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
                  height={rendered.bounds.maxY - rendered.bounds.minY + 6}
                  rx={3}
                  fill="rgba(30, 90, 138, 0.06)"
                  stroke="#1e5a8a"
                  strokeWidth={1.5 / zoom}
                  strokeDasharray="4 3"
                />
              ))}
            {warningSeverity && (
              <rect
                className="cb-warning-target-ring"
                x={rendered.bounds.minX - 5}
                y={rendered.bounds.minY - 5}
                width={rendered.bounds.maxX - rendered.bounds.minX + 10}
                height={rendered.bounds.maxY - rendered.bounds.minY + 10}
                rx={4}
                fill="none"
                stroke={warningStroke}
                strokeWidth={1.6 / zoom}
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
                    rendered.bounds.maxY - rendered.bounds.minY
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
  }
);
CanvasPartItem.displayName = "CanvasPartItem";

export interface CanvasPartsLayerProps {
  zoom: number;
  isSimulating: boolean;
  isDrawingWire: boolean;
  seatingPartIds: Set<string>;
  hoveredWarning: { partIds: string[]; severity: WarningSeverity } | null;
  onPartMouseDown: (e: React.MouseEvent, partId: string) => void;
  onPartContextMenu: (e: React.MouseEvent, partId: string) => void;
}

export const CanvasPartsLayer: React.FC<CanvasPartsLayerProps> = React.memo(
  ({
    zoom,
    isSimulating,
    isDrawingWire,
    seatingPartIds,
    hoveredWarning,
    onPartMouseDown,
    onPartContextMenu,
  }) => {
    const partIds = useCircuitStore(
      useShallow((s) => s.parts.map((p) => p.id))
    );

    return (
      <>
        {partIds.map((partId) => (
          <CanvasPartItem
            key={partId}
            partId={partId}
            zoom={zoom}
            isSimulating={isSimulating}
            isDrawingWire={isDrawingWire}
            isSeating={seatingPartIds.has(partId)}
            warningSeverity={
              hoveredWarning?.partIds.includes(partId)
                ? hoveredWarning.severity
                : null
            }
            onPartMouseDown={onPartMouseDown}
            onPartContextMenu={onPartContextMenu}
          />
        ))}
      </>
    );
  }
);
CanvasPartsLayer.displayName = "CanvasPartsLayer";

/* -------------------------------------------------------------------------- */
/* Wires Layer                                                                */
/* -------------------------------------------------------------------------- */

interface CanvasWireItemProps {
  wireId: string;
  isSimulating: boolean;
  isDrawingWire: boolean;
  isReconnecting: boolean;
  onWireMouseDown: (e: React.MouseEvent, wireId: string) => void;
  onWireContextMenu: (e: React.MouseEvent, wireId: string) => void;
  clientToWorld: (clientX: number, clientY: number) => Point;
}

const CanvasWireItem: React.FC<CanvasWireItemProps> = React.memo(
  ({
    wireId,
    isSimulating,
    isDrawingWire,
    isReconnecting,
    onWireMouseDown,
    onWireContextMenu,
    clientToWorld,
  }) => {
    const wire = useCircuitStore(
      useCallback((s) => s.wires.find((w) => w.id === wireId), [wireId])
    );
    const isSelected = useCircuitStore(
      useCallback((s) => s.selectedWireIds.includes(wireId), [wireId])
    );
    const p1 = useCircuitStore(
      useShallow((s) => {
        const w = s.wires.find((x) => x.id === wireId);
        if (!w) return null;
        const part = s.parts.find((p) => p.id === w.from.partId);
        const def = part ? s.deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === w.from.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      })
    );
    const p2 = useCircuitStore(
      useShallow((s) => {
        const w = s.wires.find((x) => x.id === wireId);
        if (!w) return null;
        const part = s.parts.find((p) => p.id === w.to.partId);
        const def = part ? s.deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === w.to.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      })
    );
    const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);

    if (!wire || !p1 || !p2) return null;

    const { d } = buildWirePath(p1, p2, wire.points, wire.style);

    return (
      <g
        data-wire-id={wire.id}
        opacity={isReconnecting ? 0.25 : 1}
        onContextMenu={(e) => onWireContextMenu(e, wire.id)}
      >
        <path
          d={d}
          fill="none"
          stroke="transparent"
          strokeWidth={12}
          style={{
            cursor: isDrawingWire ? "crosshair" : "pointer",
          }}
          onMouseDown={(e) => onWireMouseDown(e, wire.id)}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (isSimulating) return;
            const pt = clientToWorld(e.clientX, e.clientY);
            const next = insertBendPointInNearestSegment(
              pt,
              p1,
              p2,
              wire.points,
              wire.style
            );
            updateWirePoints(wire.id, next, true);
            playSfx("wireBend");
          }}
        />
        <path
          d={d}
          fill="none"
          stroke={isSelected ? "#93b8d4" : "rgba(255,255,255,0.75)"}
          strokeWidth={isSelected ? 7 : 5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
        <path
          d={d}
          fill="none"
          stroke={wire.color}
          strokeWidth={isSelected ? 3.4 : 2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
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
  }
);
CanvasWireItem.displayName = "CanvasWireItem";

export interface CanvasWiresLayerProps {
  isSimulating: boolean;
  isDrawingWire: boolean;
  reconnectingWireId: string | null;
  onWireMouseDown: (e: React.MouseEvent, wireId: string) => void;
  onWireContextMenu: (e: React.MouseEvent, wireId: string) => void;
  clientToWorld: (clientX: number, clientY: number) => Point;
}

export const CanvasWiresLayer: React.FC<CanvasWiresLayerProps> = React.memo(
  ({
    isSimulating,
    isDrawingWire,
    reconnectingWireId,
    onWireMouseDown,
    onWireContextMenu,
    clientToWorld,
  }) => {
    const wireIds = useCircuitStore(
      useShallow((s) => s.wires.map((w) => w.id))
    );

    return (
      <>
        {wireIds.map((wireId) => (
          <CanvasWireItem
            key={wireId}
            wireId={wireId}
            isSimulating={isSimulating}
            isDrawingWire={isDrawingWire}
            isReconnecting={reconnectingWireId === wireId}
            onWireMouseDown={onWireMouseDown}
            onWireContextMenu={onWireContextMenu}
            clientToWorld={clientToWorld}
          />
        ))}
      </>
    );
  }
);
CanvasWiresLayer.displayName = "CanvasWiresLayer";

/* -------------------------------------------------------------------------- */
/* Pins Overlay Layer                                                         */
/* -------------------------------------------------------------------------- */

interface CanvasPartPinsProps {
  partId: string;
  isSimulating: boolean;
  isWiring: boolean;
  hoveredPinId: string | null;
  wireStartPinId: string | null;
  snappedPinId: string | null;
  onPinMouseEnter: (
    partId: string,
    pinId: string,
    name: string,
    clientX: number,
    clientY: number
  ) => void;
  onPinMouseMove: (clientX: number, clientY: number) => void;
  onPinMouseLeave: () => void;
  onPinMouseDown: (
    e: React.MouseEvent,
    partId: string,
    pinId: string,
    pos: Point
  ) => void;
}

const CanvasPartPins: React.FC<CanvasPartPinsProps> = React.memo(
  ({
    partId,
    isSimulating,
    isWiring,
    hoveredPinId,
    wireStartPinId,
    snappedPinId,
    onPinMouseEnter,
    onPinMouseMove,
    onPinMouseLeave,
    onPinMouseDown,
  }) => {
    const part = useCircuitStore(
      useCallback((s) => s.parts.find((p) => p.id === partId), [partId])
    );
    const def = useCircuitStore(
      useCallback(
        (s) => (part ? s.deviceMap[part.deviceId] : undefined),
        [part]
      )
    );

    const pins = useMemo(
      () => (part && def ? getDevicePins(def, part) : []),
      [part, def]
    );
    const isDense = pins.length > 20;

    const basePinLayer = useMemo(() => {
      if (!part || !def) return null;
      const pointRadius = isWiring
        ? isDense
          ? 1.6
          : 2.0
        : isDense
          ? 1.2
          : 1.6;
      return pins.map((pin) => {
        const wp = getPinWorldPos(part, pin);
        const polarity = getPinPolarity(pin);
        const palette = PIN_PALETTE[polarity];
        const pointFill = isWiring ? palette.wiringFill : palette.idleFill;
        const pointStroke =
          polarity === "neutral"
            ? isWiring
              ? "#1e5a8a"
              : palette.stroke
            : isWiring
              ? palette.stroke
              : "#ffffff";

        return (
          <g key={`${part.id}:${pin.id}`}>
            <circle
              className="cb-pin-dot"
              cx={wp.x}
              cy={wp.y}
              r={pointRadius}
              fill={pointFill}
              stroke={pointStroke}
              strokeWidth={0.75}
              opacity={isDense && !isWiring ? 0.55 : 1}
              style={{ pointerEvents: "none" }}
            />
            <circle
              cx={wp.x}
              cy={wp.y}
              r={isDense ? 4.8 : 7}
              fill="transparent"
              data-pin-id={`${part.id}:${pin.id}`}
              style={{ cursor: isSimulating ? "default" : "crosshair" }}
              onMouseEnter={(e) =>
                onPinMouseEnter(
                  part.id,
                  pin.id,
                  pin.name,
                  e.clientX,
                  e.clientY
                )
              }
              onMouseMove={(e) => onPinMouseMove(e.clientX, e.clientY)}
              onMouseLeave={onPinMouseLeave}
              onMouseDown={(e) => onPinMouseDown(e, part.id, pin.id, wp)}
            />
          </g>
        );
      });
    }, [
      part,
      def,
      pins,
      isDense,
      isWiring,
      isSimulating,
      onPinMouseEnter,
      onPinMouseMove,
      onPinMouseLeave,
      onPinMouseDown,
    ]);

    if (!part || !def) return null;

    const activeIds = new Set<string>();
    if (hoveredPinId) activeIds.add(hoveredPinId);
    if (wireStartPinId) activeIds.add(wireStartPinId);
    if (snappedPinId) activeIds.add(snappedPinId);

    const activePins =
      activeIds.size > 0 ? pins.filter((pn) => activeIds.has(pn.id)) : [];

    return (
      <>
        {basePinLayer}
        {activePins.map((pin) => {
          const wp = getPinWorldPos(part, pin);
          const isWireStart = wireStartPinId === pin.id;
          const isSnappedTarget = snappedPinId === pin.id;
          const polarity = getPinPolarity(pin);
          const palette = PIN_PALETTE[polarity];
          const activeAccent =
            polarity === "neutral" ? "#1e5a8a" : palette.stroke;
          const pointRadius = isDense ? 1.8 : 2.2;
          const ringRadius = isDense ? 3.2 : 3.8;
          const pointFill =
            isWireStart || isSnappedTarget ? "#15803d" : activeAccent;

          return (
            <g
              key={`active-${part.id}:${pin.id}`}
              style={{ pointerEvents: "none" }}
            >
              {!isSnappedTarget && (
                <circle
                  className="cb-pin-ring"
                  cx={wp.x}
                  cy={wp.y}
                  r={ringRadius}
                  fill={
                    isWireStart
                      ? "rgba(21, 128, 61, 0.16)"
                      : palette.hoverRingFill
                  }
                  stroke={isWireStart ? "#15803d" : activeAccent}
                  strokeWidth={1}
                />
              )}
              <circle
                className="cb-pin-dot"
                cx={wp.x}
                cy={wp.y}
                r={pointRadius}
                fill={pointFill}
                stroke="#ffffff"
                strokeWidth={0.9}
              />
            </g>
          );
        })}
      </>
    );
  }
);
CanvasPartPins.displayName = "CanvasPartPins";

export interface CanvasPinsLayerProps {
  isSimulating: boolean;
  isWiring: boolean;
  hoveredPin: { partId: string; pinId: string } | null;
  wireStart: WireEndpoint | null;
  snappedPin: { partId: string; pinId: string } | null;
  onPinMouseEnter: (
    partId: string,
    pinId: string,
    name: string,
    clientX: number,
    clientY: number
  ) => void;
  onPinMouseMove: (clientX: number, clientY: number) => void;
  onPinMouseLeave: () => void;
  onPinMouseDown: (
    e: React.MouseEvent,
    partId: string,
    pinId: string,
    pos: Point
  ) => void;
}

export const CanvasPinsLayer: React.FC<CanvasPinsLayerProps> = React.memo(
  ({
    isSimulating,
    isWiring,
    hoveredPin,
    wireStart,
    snappedPin,
    onPinMouseEnter,
    onPinMouseMove,
    onPinMouseLeave,
    onPinMouseDown,
  }) => {
    const partIds = useCircuitStore(
      useShallow((s) => s.parts.map((p) => p.id))
    );

    return (
      <>
        {partIds.map((partId) => (
          <CanvasPartPins
            key={`pins-${partId}`}
            partId={partId}
            isSimulating={isSimulating}
            isWiring={isWiring}
            hoveredPinId={
              hoveredPin?.partId === partId ? hoveredPin.pinId : null
            }
            wireStartPinId={
              wireStart?.partId === partId ? wireStart.pinId : null
            }
            snappedPinId={
              snappedPin?.partId === partId ? snappedPin.pinId : null
            }
            onPinMouseEnter={onPinMouseEnter}
            onPinMouseMove={onPinMouseMove}
            onPinMouseLeave={onPinMouseLeave}
            onPinMouseDown={onPinMouseDown}
          />
        ))}
      </>
    );
  }
);
CanvasPinsLayer.displayName = "CanvasPinsLayer";

/* -------------------------------------------------------------------------- */
/* Selected Wire Handles Layer                                                */
/* -------------------------------------------------------------------------- */

interface SelectedWireHandlesProps {
  wireId: string;
  onStartSegmentDrag: (payload: {
    wireId: string;
    style: WireStyle;
    p1: Point;
    p2: Point;
    basePoints: Point[];
    segIdx: number;
    axis: SegmentDragAxis;
  }) => void;
  onStartBendDrag: (wireId: string, index: number) => void;
  onStartReconnectEnd: (payload: {
    wireId: string;
    end: "from" | "to";
    fixedEndpoint: WireEndpoint;
    fixedPos: Point;
    origEndpoint: WireEndpoint;
    cursorPos: Point;
  }) => void;
}

const SelectedWireHandlesItem: React.FC<SelectedWireHandlesProps> = React.memo(
  ({
    wireId,
    onStartSegmentDrag,
    onStartBendDrag,
    onStartReconnectEnd,
  }) => {
    const wire = useCircuitStore(
      useCallback((s) => s.wires.find((w) => w.id === wireId), [wireId])
    );
    const p1 = useCircuitStore(
      useShallow((s) => {
        const w = s.wires.find((x) => x.id === wireId);
        if (!w) return null;
        const part = s.parts.find((p) => p.id === w.from.partId);
        const def = part ? s.deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === w.from.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      })
    );
    const p2 = useCircuitStore(
      useShallow((s) => {
        const w = s.wires.find((x) => x.id === wireId);
        if (!w) return null;
        const part = s.parts.find((p) => p.id === w.to.partId);
        const def = part ? s.deviceMap[part.deviceId] : undefined;
        const pin =
          part && def
            ? getDevicePins(def, part).find((pn) => pn.id === w.to.pinId)
            : undefined;
        return part && pin ? getPinWorldPos(part, pin) : null;
      })
    );
    const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);

    if (!wire || !p1 || !p2) return null;

    const { allPoints } = buildWirePath(p1, p2, wire.points, wire.style);
    const basePoints =
      wire.style === "orthogonal" ? allPoints.slice(1, -1) : wire.points;
    const fullPoly = [p1, ...basePoints, p2];
    const fromGrip = getWireEndpointGripPos(p1, allPoints[1] ?? p2);
    const toGrip = getWireEndpointGripPos(
      p2,
      allPoints[allPoints.length - 2] ?? p1
    );

    return (
      <g>
        {fullPoly.slice(0, -1).map((a, segIdx) => {
          const b = fullPoly[segIdx + 1];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len < 18) return null;
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const axis = getSegmentDragAxis(wire.style, fullPoly, segIdx);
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
                onStartSegmentDrag({
                  wireId: wire.id,
                  style: wire.style,
                  p1,
                  p2,
                  basePoints,
                  segIdx,
                  axis,
                });
              }}
            >
              <title>Drag segment to re-route wire</title>
            </circle>
          );
        })}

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
              onStartBendDrag(wire.id, idx);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              updateWirePoints(
                wire.id,
                wire.points.filter((_, i) => i !== idx),
                true
              );
              playSfx("wireBend");
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              updateWirePoints(
                wire.id,
                wire.points.filter((_, i) => i !== idx),
                true
              );
              playSfx("wireBend");
            }}
          >
            <title>
              Drag to move bend · Right-click or double-click to remove
            </title>
          </circle>
        ))}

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
              onStartReconnectEnd({
                wireId: wire.id,
                end: g.end,
                fixedEndpoint: g.fixedEndpoint,
                fixedPos: g.fixedPos,
                origEndpoint: g.origEndpoint,
                cursorPos: g.cursorPos,
              });
            }}
          >
            <title>{g.title}</title>
          </circle>
        ))}
      </g>
    );
  }
);
SelectedWireHandlesItem.displayName = "SelectedWireHandlesItem";

export interface CanvasWireHandlesLayerProps {
  visible: boolean;
  onStartSegmentDrag: SelectedWireHandlesProps["onStartSegmentDrag"];
  onStartBendDrag: SelectedWireHandlesProps["onStartBendDrag"];
  onStartReconnectEnd: SelectedWireHandlesProps["onStartReconnectEnd"];
}

export const CanvasWireHandlesLayer: React.FC<CanvasWireHandlesLayerProps> =
  React.memo(
    ({
      visible,
      onStartSegmentDrag,
      onStartBendDrag,
      onStartReconnectEnd,
    }) => {
      const selectedWireIds = useCircuitStore(
        useShallow((s) => (visible ? s.selectedWireIds : EMPTY_IDS))
      );

      if (!visible || selectedWireIds.length === 0) return null;

      return (
        <>
          {selectedWireIds.map((wireId) => (
            <SelectedWireHandlesItem
              key={`handles-${wireId}`}
              wireId={wireId}
              onStartSegmentDrag={onStartSegmentDrag}
              onStartBendDrag={onStartBendDrag}
              onStartReconnectEnd={onStartReconnectEnd}
            />
          ))}
        </>
      );
    }
  );
CanvasWireHandlesLayer.displayName = "CanvasWireHandlesLayer";

/* -------------------------------------------------------------------------- */
/* Sticky Notes Layer                                                         */
/* -------------------------------------------------------------------------- */

interface CanvasNoteItemProps {
  noteId: string;
  isSimulating: boolean;
  isDragging: boolean;
  onStartMoveNote: (
    e: React.MouseEvent,
    noteId: string,
    origX: number,
    origY: number
  ) => void;
  onNoteContextMenu: (e: React.MouseEvent, noteId: string) => void;
}

const CanvasNoteItem: React.FC<CanvasNoteItemProps> = React.memo(
  ({
    noteId,
    isSimulating,
    isDragging,
    onStartMoveNote,
    onNoteContextMenu,
  }) => {
    const note = useCircuitStore(
      useCallback((s) => s.notes.find((n) => n.id === noteId), [noteId])
    );
    const isSelected = useCircuitStore(
      useCallback((s) => s.selectedNoteId === noteId, [noteId])
    );
    const selectNote = useCircuitStore((s) => s.selectNote);
    const updateNote = useCircuitStore((s) => s.updateNote);
    const deleteSelected = useCircuitStore((s) => s.deleteSelected);
    const captureHistory = useCircuitStore((s) => s.captureHistory);

    if (!note) return null;

    const tiltDeg = getNoteTiltDeg(note.id);

    return (
      <foreignObject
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
          onNoteContextMenu(e, note.id);
        }}
      >
        <div
          className="cb-note-card"
          data-selected={isSelected ? "true" : undefined}
          data-dragging={isDragging ? "true" : undefined}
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
              onMouseDown={(e) => onStartMoveNote(e, note.id, note.x, note.y)}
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
          <svg className="cb-note-curl" viewBox="0 0 16 16" aria-hidden="true">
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
  }
);
CanvasNoteItem.displayName = "CanvasNoteItem";

export interface CanvasNotesLayerProps {
  isSimulating: boolean;
  draggingNoteId: string | null;
  onStartMoveNote: CanvasNoteItemProps["onStartMoveNote"];
  onNoteContextMenu: CanvasNoteItemProps["onNoteContextMenu"];
}

export const CanvasNotesLayer: React.FC<CanvasNotesLayerProps> = React.memo(
  ({ isSimulating, draggingNoteId, onStartMoveNote, onNoteContextMenu }) => {
    const noteIds = useCircuitStore(
      useShallow((s) =>
        s.showNotes ? s.notes.map((n) => n.id) : EMPTY_IDS
      )
    );

    if (noteIds.length === 0) return null;

    return (
      <>
        {noteIds.map((noteId) => (
          <CanvasNoteItem
            key={noteId}
            noteId={noteId}
            isSimulating={isSimulating}
            isDragging={draggingNoteId === noteId}
            onStartMoveNote={onStartMoveNote}
            onNoteContextMenu={onNoteContextMenu}
          />
        ))}
      </>
    );
  }
);
CanvasNotesLayer.displayName = "CanvasNotesLayer";
