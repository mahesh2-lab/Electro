import React, { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCircuitStore } from "../../store/useCircuitStore";
import { OverloadSpark, renderDeviceArt } from "../../art/artRegistry";
import { useArduinoStore } from "../../store/useArduinoStore";
import type { HoveredWarning } from "./WarningStack";
import type { WarningSeverity } from "../../types/circuit";
import { getPartSvgTransform } from "../../utils/geometry";
import { collectionIds, findById, hasId } from "../../utils/findById";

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
      useCallback((s) => findById(s.parts, partId), [partId])
    );
    const def = useCircuitStore(
      useCallback(
        (s) => (part ? s.deviceMap[part.deviceId] : undefined),
        [part]
      )
    );
    const selected = useCircuitStore(
      useCallback((s) => hasId(s.selectedPartIds, partId), [partId])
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
    const showDefaultSelection =
      selected &&
      part.deviceId !== "gas-sensor-module" &&
      !rendered.selectionOutline;
    const outlineOffset = (1.3 / Math.max(zoom, 0.25)).toFixed(2);
    const selectionFilter = showDefaultSelection
      ? `drop-shadow(${outlineOffset}px 0 0 #3b8ed7) drop-shadow(-${outlineOffset}px 0 0 #3b8ed7) drop-shadow(0 ${outlineOffset}px 0 #3b8ed7) drop-shadow(0 -${outlineOffset}px 0 #3b8ed7)`
      : undefined;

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
              part.deviceId !== "gas-sensor-module" &&
              rendered.selectionOutline}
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
            <g style={selectionFilter ? { filter: selectionFilter } : undefined}>
              {rendered.element}
            </g>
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
  hoveredWarning: HoveredWarning | null;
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
      useShallow((s) => collectionIds(s.parts))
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
