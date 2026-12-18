import React, { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCircuitStore } from "../../store/useCircuitStore";
import { playSfx } from "../../utils/sfx";
import { useCanvasWire } from "./useCanvasWire";
import { collectionIds, hasId } from "../../utils/findById";
import { buildWirePath, insertBendPointInNearestSegment } from "../../utils/geometry";
import type { Point } from "../../types/circuit";

interface CanvasWireItemProps {
  wireId: string;
  zoom: number;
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
    zoom,
    isSimulating,
    isDrawingWire,
    isReconnecting,
    onWireMouseDown,
    onWireContextMenu,
    clientToWorld,
  }) => {
    const { wire, p1, p2, updateWirePoints } = useCanvasWire(wireId);
    const isSelected = useCircuitStore(
      useCallback((s) => hasId(s.selectedWireIds, wireId), [wireId])
    );

    const wirePath = useMemo(
      () =>
        wire && p1 && p2
          ? buildWirePath(p1, p2, wire.points, wire.style).d
          : null,
      [wire, p1, p2]
    );

    if (!wire || !p1 || !p2 || !wirePath) return null;

    const d = wirePath;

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
          strokeWidth={16 / Math.max(zoom, 0.01)}
          pointerEvents="stroke"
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
          strokeWidth={isSelected ? 4 : 3}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
        <path
          d={d}
          fill="none"
          stroke={wire.color}
          strokeWidth={isSelected ? 1.8 : 1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pointerEvents: "none" }}
        />
        <circle
          cx={p1.x}
          cy={p1.y}
          r={0.7}
          fill={wire.color}
          style={{ pointerEvents: "none" }}
        />
        <circle
          cx={p2.x}
          cy={p2.y}
          r={0.7}
          fill={wire.color}
          style={{ pointerEvents: "none" }}
        />
      </g>
    );
  }
);
CanvasWireItem.displayName = "CanvasWireItem";

export interface CanvasWiresLayerProps {
  zoom: number;
  isSimulating: boolean;
  isDrawingWire: boolean;
  reconnectingWireId: string | null;
  onWireMouseDown: (e: React.MouseEvent, wireId: string) => void;
  onWireContextMenu: (e: React.MouseEvent, wireId: string) => void;
  clientToWorld: (clientX: number, clientY: number) => Point;
}

export const CanvasWiresLayer: React.FC<CanvasWiresLayerProps> = React.memo(
  ({
    zoom,
    isSimulating,
    isDrawingWire,
    reconnectingWireId,
    onWireMouseDown,
    onWireContextMenu,
    clientToWorld,
  }) => {
    const wireIds = useCircuitStore(
      useShallow((s) => collectionIds(s.wires))
    );

    return (
      <>
        {wireIds.map((wireId) => (
          <CanvasWireItem
            key={wireId}
            wireId={wireId}
            zoom={zoom}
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
