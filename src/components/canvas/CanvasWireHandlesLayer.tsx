import React from "react";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { Point, WireEndpoint, WireStyle } from "../../types/circuit";
import { buildWirePath, getSegmentDragAxis, getWireEndpointGripPos, type SegmentDragAxis } from "../../utils/geometry";
import { playSfx } from "../../utils/sfx";
import { useCanvasWire } from "./useCanvasWire";

const EMPTY_IDS: string[] = [];

interface SelectedWireHandlesProps {
  wireId: string;
  zoom: number;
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
    zoom,
    onStartSegmentDrag,
    onStartBendDrag,
    onStartReconnectEnd,
  }) => {
    const { wire, p1, p2, updateWirePoints } = useCanvasWire(wireId);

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
              r={4 / Math.max(zoom, 0.25)}
              fill="#eef4f8"
              stroke="#1e5a8a"
              strokeWidth={1.5 / Math.max(zoom, 0.25)}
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
            r={5.5 / Math.max(zoom, 0.25)}
            fill="#ffffff"
            stroke="#1e5a8a"
            strokeWidth={2 / Math.max(zoom, 0.25)}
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
            r={4.5 / Math.max(zoom, 0.25)}
            fill="#ffffff"
            stroke="#15803d"
            strokeWidth={1.8 / Math.max(zoom, 0.25)}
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
  zoom: number;
  onStartSegmentDrag: SelectedWireHandlesProps["onStartSegmentDrag"];
  onStartBendDrag: SelectedWireHandlesProps["onStartBendDrag"];
  onStartReconnectEnd: SelectedWireHandlesProps["onStartReconnectEnd"];
}

export const CanvasWireHandlesLayer: React.FC<CanvasWireHandlesLayerProps> =
  React.memo(
    ({
      visible,
      zoom,
      onStartSegmentDrag,
      onStartBendDrag,
      onStartReconnectEnd,
    }) => {
      const selectedWireIds = useCircuitStore(
        s => visible ? s.selectedWireIds : EMPTY_IDS
      );

      if (!visible || selectedWireIds.length === 0) return null;

      return (
        <>
          {selectedWireIds.map((wireId) => (
            <SelectedWireHandlesItem
              key={`handles-${wireId}`}
              wireId={wireId}
              zoom={zoom}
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
