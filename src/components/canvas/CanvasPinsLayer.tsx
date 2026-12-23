import React, { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { DevicePin, Point, WireEndpoint } from "../../types/circuit";
import { collectionIds, findById } from "../../utils/findById";
import { getPositionedPins } from "../../utils/geometry";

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

interface CanvasPartPinsProps {
  partId: string;
  zoom: number;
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
    zoom,
    isSimulating,
    isWiring,
    hoveredPinId,
    wireStartPinId,
    snappedPinId,
    onPinMouseEnter,
    onPinMouseLeave,
    onPinMouseDown,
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
    const pins = useMemo(
      () => (part && def ? getPositionedPins(part, def) : []),
      [part, def]
    );
    const isDense = pins.length > 20;
    const isBreadboard = def?.model === "breadboard" || def?.model === "breadboardSupply";
    const isCompactLcdHeader = def?.model === "i2cLcd16x2";
    const isJunction = def?.model === "wireJunction";

    const basePinLayer = useMemo(() => {
      if (!part || !def) return null;
      const zoomScale = Math.max(zoom, 0.25);
      // Keep visible pin dots subtle and give dense headers a larger invisible
      // target. Pointer-down resolves the closest pin, so these targets may
      // overlap without making adjacent pins ambiguous.
      const hitRadius =
        (isDense || isCompactLcdHeader ? 12 : 9) / zoomScale;
      const pointRadius =
        (isWiring ? (isDense ? 2.2 : 2.6) : isDense ? 1.8 : 2.2) /
        zoomScale;

      const closestPinAtPointer = (event: React.MouseEvent<SVGElement>) => {
        const svg = event.currentTarget.ownerSVGElement;
        const rect = svg?.getBoundingClientRect();
        if (!rect) return pins[0];
        const viewport = useCircuitStore.getState().viewport;
        const zoomScale = Math.max(viewport.zoom, 0.25);
        const worldPointer = {
          x: (event.clientX - rect.left - viewport.panX) / zoomScale,
          y: (event.clientY - rect.top - viewport.panY) / zoomScale,
        };

        let closest = pins[0];
        let best = Infinity;
        for (const pin of pins) {
          const distance = (pin.pos.x - worldPointer.x) ** 2 + (pin.pos.y - worldPointer.y) ** 2;
          if (distance < best) {
            best = distance;
            closest = pin;
          }
        }
        return closest;
      };

      if (isBreadboard) {
        return (
          <g
            key={`breadboard-pin-targets-${part.id}`}
            onMouseMove={(event) => {
              const closest = closestPinAtPointer(event);
              if (closest) onPinMouseEnter(part.id, closest.id, closest.name, event.clientX, event.clientY);
            }}
            onMouseLeave={onPinMouseLeave}
            onMouseDown={(event) => {
              const closest = closestPinAtPointer(event);
              if (closest) onPinMouseDown(event, part.id, closest.id, closest.pos);
            }}
          >
            {pins.map((pin) => {
              const wp = pin.pos;
              return (
                <circle
                  key={pin.id}
                  cx={wp.x}
                  cy={wp.y}
                  r={hitRadius}
                  fill="transparent"
                  data-pin-id={`${part.id}:${pin.id}`}
                  style={{ cursor: isSimulating ? "default" : "crosshair" }}
                />
              );
            })}
          </g>
        );
      }

      return pins.map((pin) => {
        const wp = pin.pos;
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
            {isJunction ? (
              <circle
                className="cb-pin-dot"
                cx={wp.x}
                cy={wp.y}
                r={(isWiring ? 3.2 : 2.6) / zoomScale}
                fill={isWiring ? "#15803d" : "#1e293b"}
                stroke="#ffffff"
                strokeWidth={0.8 / zoomScale}
                style={{ pointerEvents: "none" }}
              />
            ) : (
              <rect
                className="cb-pin-dot"
                x={wp.x - pointRadius}
                y={wp.y - pointRadius}
                width={pointRadius * 2}
                height={pointRadius * 2}
                rx={0.35 / zoomScale}
                fill={pointFill}
                stroke={pointStroke}
                strokeWidth={0.75 / zoomScale}
                opacity={isDense && !isWiring ? 0.55 : 1}
                style={{ pointerEvents: "none" }}
              />
            )}
            <circle
              cx={wp.x}
              cy={wp.y}
              r={hitRadius}
              fill="transparent"
              data-pin-id={`${part.id}:${pin.id}`}
              style={{ cursor: isSimulating ? "default" : "crosshair" }}
              onMouseEnter={(e) => {
                if (isDense || isCompactLcdHeader) {
                  const closest = closestPinAtPointer(e);
                  if (closest) {
                    onPinMouseEnter(part.id, closest.id, closest.name, e.clientX, e.clientY);
                  }
                  return;
                }
                onPinMouseEnter(part.id, pin.id, pin.name, e.clientX, e.clientY);
              }}
              onMouseMove={
                isDense || isCompactLcdHeader
                  ? (e) => {
                      const closest = closestPinAtPointer(e);
                      if (closest) {
                        onPinMouseEnter(part.id, closest.id, closest.name, e.clientX, e.clientY);
                      }
                    }
                  : undefined
              }
              onMouseLeave={onPinMouseLeave}
              onMouseDown={(e) => {
                if (isDense || isCompactLcdHeader) {
                  const closest = closestPinAtPointer(e);
                  onPinMouseDown(
                    e,
                    part.id,
                    closest?.id ?? pin.id,
                    closest?.pos ?? wp
                  );
                  return;
                }
                onPinMouseDown(e, part.id, pin.id, wp);
              }}
            />
          </g>
        );
      });
    }, [
      part,
      def,
      pins,
      zoom,
      isDense,
      isBreadboard,
      isCompactLcdHeader,
      isJunction,
      isWiring,
      isSimulating,
      onPinMouseEnter,
      onPinMouseLeave,
      onPinMouseDown,
    ]);

    if (!part || !def) return null;

    const hasActivePin = Boolean(hoveredPinId || wireStartPinId || snappedPinId);
    const activePins = hasActivePin
      ? pins.filter(
          (pn) =>
            pn.id === hoveredPinId ||
            pn.id === wireStartPinId ||
            pn.id === snappedPinId
        )
      : [];

    return (
      <>
        {basePinLayer}
        {activePins.map((pin) => {
          const wp = pin.pos;
          const isWireStart = wireStartPinId === pin.id;
          const isSnappedTarget = snappedPinId === pin.id;
          const polarity = getPinPolarity(pin);
          const palette = PIN_PALETTE[polarity];
          const activeAccent =
            polarity === "neutral" ? "#1e5a8a" : palette.stroke;
          const zoomScale = Math.max(zoom, 0.25);
          const pointRadius = (isDense ? 2.1 : 2.4) / zoomScale;
          const ringRadius = (isDense ? 3.6 : 4.1) / zoomScale;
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
                  strokeWidth={1 / zoomScale}
                />
              )}
              {isJunction ? (
                <circle
                  className="cb-pin-dot"
                  cx={wp.x}
                  cy={wp.y}
                  r={3.2 / zoomScale}
                  fill={pointFill}
                  stroke="#ffffff"
                  strokeWidth={0.9 / zoomScale}
                />
              ) : (
                <rect
                  className="cb-pin-dot"
                  x={wp.x - pointRadius}
                  y={wp.y - pointRadius}
                  width={pointRadius * 2}
                  height={pointRadius * 2}
                  rx={0.35 / zoomScale}
                  fill={pointFill}
                  stroke="#ffffff"
                  strokeWidth={0.9 / zoomScale}
                />
              )}
            </g>
          );
        })}
      </>
    );
  }
);
CanvasPartPins.displayName = "CanvasPartPins";

export interface CanvasPinsLayerProps {
  zoom: number;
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
    zoom,
    isSimulating,
    isWiring,
    hoveredPin,
    wireStart,
    snappedPin,
    onPinMouseEnter,
    onPinMouseLeave,
    onPinMouseDown,
  }) => {
    const partIds = useCircuitStore(
      useShallow((s) => collectionIds(s.parts))
    );

    return (
      <>
        {partIds.map((partId) => (
          <CanvasPartPins
            key={`pins-${partId}`}
            partId={partId}
            zoom={zoom}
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
            onPinMouseLeave={onPinMouseLeave}
            onPinMouseDown={onPinMouseDown}
          />
        ))}
      </>
    );
  }
);
CanvasPinsLayer.displayName = "CanvasPinsLayer";
