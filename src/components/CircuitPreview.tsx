"use client";

import React, { useMemo } from "react";
import { CircuitBoard } from "lucide-react";
import { getPreviewArtCost, renderDeviceArt } from "../art/artRegistry";
import { getDevicePins } from "../registry/deviceLoader";
import type { DeviceDefinition, SavedProject } from "../types/circuit";
import {
  buildWirePath,
  getPartSvgTransform,
  getPartWorldBounds,
  getPinWorldPos,
} from "../utils/geometry";

type PreviewProject = Pick<SavedProject, "name" | "parts" | "wires">;

export const PUBLIC_PREVIEW_BUDGET = 8192;
const GALLERY_PREVIEW_BUDGET = 32768;
const PREVIEW_BASE_COST = 16;

function previewCost(
  project: PreviewProject,
  devicesById: ReadonlyMap<string, DeviceDefinition>,
  budget: number,
): number {
  // Charge for SVG containers and wire paths, including work proportional to their waypoints.
  let cost = PREVIEW_BASE_COST + project.wires.length * 8;
  if (cost > budget) return cost;
  for (const part of project.parts) {
    cost += getPreviewArtCost(devicesById.get(part.deviceId));
    if (cost > budget) return cost;
  }
  for (const wire of project.wires) {
    cost += 2 * wire.points.length;
    if (cost > budget) return cost;
  }
  return cost;
}

export function galleryPreviewIds(
  projects: readonly (PreviewProject & { id: string })[],
  devicesById: ReadonlyMap<string, DeviceDefinition>,
): Set<string> {
  const admitted = new Set<string>();
  let remaining = GALLERY_PREVIEW_BUDGET;
  for (const project of projects) {
    if (remaining < PREVIEW_BASE_COST) break;
    const cost = previewCost(project, devicesById, Math.min(remaining, PUBLIC_PREVIEW_BUDGET));
    if (cost > remaining || cost > PUBLIC_PREVIEW_BUDGET) continue;
    admitted.add(project.id);
    remaining -= cost;
  }
  return admitted;
}

interface CircuitPreviewProps {
  project: PreviewProject;
  devices: DeviceDefinition[];
  compact?: boolean;
  complexityBudget?: number;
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
  ({ project, devices, compact = false, complexityBudget }) => {
    const scene = useMemo(() => {
      if (complexityBudget === 0) return null;
      const devicesById = new Map(devices.map((device) => [device.id, device]));
      if (complexityBudget !== undefined && previewCost(project, devicesById, complexityBudget) > complexityBudget) {
        return null;
      }
      const renderedParts = project.parts.map((part) => {
        const source = devicesById.get(part.deviceId) ?? fallbackDevice(part.deviceId);
        const art = renderDeviceArt(source.art, {
          device: source,
          part,
          preview: complexityBudget !== undefined,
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

      if (renderedParts.length === 0 && wires.length === 0) {
        return {
          renderedParts,
          wires,
          viewBox: "-320 -180 640 360",
        };
      }

      // Fold the expanded paths into the bounds without passing scene-sized argument lists.
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const { bounds } of renderedParts) {
        minX = Math.min(minX, bounds.minX);
        minY = Math.min(minY, bounds.minY);
        maxX = Math.max(maxX, bounds.maxX);
        maxY = Math.max(maxY, bounds.maxY);
      }
      for (const { points } of wires) {
        for (const { x, y } of points) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
      const padding = Math.max(18, Math.max(maxX - minX, maxY - minY) * 0.07);
      const width = Math.max(1, maxX - minX + padding * 2);
      const height = Math.max(1, maxY - minY + padding * 2);

      return {
        renderedParts,
        wires,
        viewBox: `${minX - padding} ${minY - padding} ${width} ${height}`,
      };
    }, [devices, project, complexityBudget]);

    if (!scene) {
      return (
        <div className={`cb-dash-preview ${compact ? "compact" : ""}`}>
          <div className="cb-dash-preview-prompt">
            <span className="cb-dash-preview-prompt-copy"><strong>Preview unavailable</strong></span>
          </div>
        </div>
      );
    }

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
