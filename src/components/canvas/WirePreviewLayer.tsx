import React, { useCallback } from "react";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { Point, WireEndpoint, WireStyle } from "../../types/circuit";
import { findById } from "../../utils/findById";
import { buildWirePath, type PinTarget, type WireSnapTarget } from "../../utils/geometry";

export interface DrawingWireState {
  from: WireEndpoint;
  startPos: Point;
  bendPoints: Point[];
  cursorPos: Point;
  snappedPin: PinTarget | null;
  snappedWire: WireSnapTarget | null;
  pointerDownClient?: Point;
}

export const WireSnapIndicator: React.FC<{ pos: Point; color: string; zoom: number }> = ({
  pos,
  color,
  zoom,
}) => {
  const zoomScale = Math.max(zoom, 0.25);
  return (
    <g className="cb-wire-snap-indicator" data-wire-junction-snap="true">
      <circle
        cx={pos.x}
        cy={pos.y}
        r={5.5 / zoomScale}
        fill="rgba(21, 128, 61, 0.16)"
        stroke="#15803d"
        strokeWidth={1 / zoomScale}
      />
      <circle
        cx={pos.x}
        cy={pos.y}
        r={2.8 / zoomScale}
        fill={color}
        stroke="#ffffff"
        strokeWidth={0.9 / zoomScale}
      />
    </g>
  );
};

export const PinSnapIndicator: React.FC<{ pos: Point; zoom: number }> = ({
  pos,
  zoom,
}) => {
  const zoomScale = Math.max(zoom, 0.25);
  return (
    <g className="cb-pin-snap-indicator" data-wire-snap-indicator="true">
      <circle
        cx={pos.x}
        cy={pos.y}
        r={5.5 / zoomScale}
        fill="rgba(21, 128, 61, 0.16)"
        stroke="#15803d"
        strokeWidth={1 / zoomScale}
      />
      <circle
        cx={pos.x}
        cy={pos.y}
        r={2.2 / zoomScale}
        fill="#15803d"
        stroke="#ffffff"
        strokeWidth={0.8 / zoomScale}
      />
    </g>
  );
};

export const ReconnectWirePreview: React.FC<{
  wireId: string;
  end: "from" | "to";
  fixedPos: Point;
  cursorPos: Point;
  snappedPin: PinTarget | null;
  snappedWire: WireSnapTarget | null;
  zoom: number;
}> = React.memo(({ wireId, end, fixedPos, cursorPos, snappedPin, snappedWire, zoom }) => {
  const wire = useCircuitStore(
    useCallback((s) => findById(s.wires, wireId), [wireId])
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
      {snappedPin && <PinSnapIndicator pos={snappedPin.pos} zoom={zoom} />}
      {!snappedPin && snappedWire && (
        <WireSnapIndicator pos={snappedWire.pos} color={snappedWire.color} zoom={zoom} />
      )}
    </g>
  );
});
ReconnectWirePreview.displayName = "ReconnectWirePreview";

export const DrawingWirePreview: React.FC<{
  drawingWire: DrawingWireState;
  wireColor: string;
  wireStyle: WireStyle;
  zoom: number;
}> = React.memo(({ drawingWire, wireColor, wireStyle, zoom }) => {
  const anchor =
    drawingWire.bendPoints[drawingWire.bendPoints.length - 1] ??
    drawingWire.startPos;
  const axisAlignedX =
    !drawingWire.snappedPin && drawingWire.cursorPos.x === anchor.x;
  const axisAlignedY =
    !drawingWire.snappedPin && drawingWire.cursorPos.y === anchor.y;
  const { d } = buildWirePath(
    drawingWire.startPos,
    drawingWire.cursorPos,
    drawingWire.bendPoints,
    wireStyle
  );

  return (
    <g style={{ pointerEvents: "none" }}>
      {(axisAlignedX || axisAlignedY) && (
        <line
          x1={anchor.x}
          y1={anchor.y}
          x2={drawingWire.cursorPos.x}
          y2={drawingWire.cursorPos.y}
          stroke="#1e5a8a"
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.35}
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={wireColor}
        strokeWidth={2.6}
        strokeDasharray="6 4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {drawingWire.bendPoints.map((bp, i) => (
        <circle key={i} cx={bp.x} cy={bp.y} r={3.5} fill={wireColor} />
      ))}
      {drawingWire.snappedPin && (
        <PinSnapIndicator pos={drawingWire.snappedPin.pos} zoom={zoom} />
      )}
      {!drawingWire.snappedPin && drawingWire.snappedWire && (
        <WireSnapIndicator
          pos={drawingWire.snappedWire.pos}
          color={drawingWire.snappedWire.color}
          zoom={zoom}
        />
      )}
    </g>
  );
});
DrawingWirePreview.displayName = "DrawingWirePreview";
