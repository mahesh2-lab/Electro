"use client";

import React, { useMemo } from "react";
import { CircuitBoard } from "lucide-react";
import { renderDeviceArt } from "../art/artRegistry";
import { getDevicePins } from "../registry/deviceLoader";
import type { DeviceDefinition, Point, SavedProject } from "../types/circuit";
import {
  buildWirePath,
  getPartSvgTransform,
  getPartWorldBounds,
  getPinWorldPos,
} from "../utils/geometry";

interface CircuitPreviewProps {
  project: Pick<SavedProject, "name" | "parts" | "wires">;
  devices: DeviceDefinition[];
  compact?: boolean;
}

function fallbackDevice(deviceId: string): DeviceDefinition {
  return {
    id: deviceId,
    name: deviceId,
    category: "Unknown",
    refPrefix: "?",
    model: "",
    art: "art/unknown.svg",
    pins: [],
    properties: [],
  };
}

export const CircuitPreview: React.FC<CircuitPreviewProps> = React.memo(
  ({ project, devices, compact = false }) => {
    const scene = useMemo(() => {
      const devicesById = new Map(devices.map((device) => [device.id, device]));
      const renderedParts = project.parts.map((part) => {
        const source = devicesById.get(part.deviceId) ?? fallbackDevice(part.deviceId);
        const safeDevice = { ...source, customSvg: undefined };
        const art = renderDeviceArt(safeDevice.art, {
          device: safeDevice,
          part,
        });
        return {
          part,
          art,
          bounds: getPartWorldBounds(part, art.bounds),
        };
      });
      const partsById = new Map(project.parts.map((part) => [part.id, part]));
      const wires = project.wires.flatMap((wire) => {
        const startPart = partsById.get(wire.from.partId);
        const endPart = partsById.get(wire.to.partId);
        const startDevice = startPart && devicesById.get(startPart.deviceId);
        const endDevice = endPart && devicesById.get(endPart.deviceId);
        const startPin =
          startPart && startDevice
            ? getDevicePins(startDevice, startPart).find((pin) => pin.id === wire.from.pinId)
            : undefined;
        const endPin =
          endPart && endDevice
            ? getDevicePins(endDevice, endPart).find((pin) => pin.id === wire.to.pinId)
            : undefined;
        if (!startPart || !endPart || !startPin || !endPin) return [];

        const start = getPinWorldPos(startPart, startPin);
        const end = getPinWorldPos(endPart, endPin);
        const path = buildWirePath(start, end, wire.points, wire.style);
        return [{ wire, d: path.d, points: path.allPoints }];
      });

      const allPoints: Point[] = [
        ...renderedParts.flatMap(({ bounds }) => [
          { x: bounds.minX, y: bounds.minY },
          { x: bounds.maxX, y: bounds.maxY },
        ]),
        ...wires.flatMap(({ points }) => points),
      ];
      if (allPoints.length === 0) {
        return {
          renderedParts,
          wires,
          viewBox: "-320 -180 640 360",
        };
      }

      const minX = Math.min(...allPoints.map((point) => point.x));
      const minY = Math.min(...allPoints.map((point) => point.y));
      const maxX = Math.max(...allPoints.map((point) => point.x));
      const maxY = Math.max(...allPoints.map((point) => point.y));
      const padding = Math.max(18, Math.max(maxX - minX, maxY - minY) * 0.07);
      const width = Math.max(1, maxX - minX + padding * 2);
      const height = Math.max(1, maxY - minY + padding * 2);

      return {
        renderedParts,
        wires,
        viewBox: `${minX - padding} ${minY - padding} ${width} ${height}`,
      };
    }, [devices, project.parts, project.wires]);

    return (
      <div
        className={`cb-dash-preview ${compact ? "compact" : ""} ${
          project.parts.length === 0 ? "empty" : ""
        }`}
      >
        <svg
          viewBox={scene.viewBox}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${project.name} circuit diagram`}
        >
          <g className="cb-dash-preview-wires" aria-hidden="true">
            {scene.wires.map(({ wire, d }) => (
              <path
                key={wire.id}
                d={d}
                fill="none"
                stroke={wire.color}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
          <g className="cb-dash-preview-parts" aria-hidden="true">
            {scene.renderedParts.map(({ part, art }) => (
              <g
                key={part.id}
                transform={getPartSvgTransform(part)}
                pointerEvents="none"
              >
                {art.element}
              </g>
            ))}
          </g>
        </svg>
        {project.parts.length === 0 && (
          <div className={`cb-dash-preview-prompt ${compact ? "compact" : ""}`}>
            <span className="cb-dash-preview-prompt-icon" aria-hidden="true">
              <CircuitBoard size={20} />
            </span>
            <div className="cb-dash-preview-prompt-copy">
              <strong>Nothing to preview yet</strong>
              <span>Add components to see your circuit here.</span>
            </div>
          </div>
        )}
      </div>
    );
  },
);

CircuitPreview.displayName = "CircuitPreview";
