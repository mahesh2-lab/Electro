import type { DeviceDefinition, PlacedPart, Point, WireEndpoint } from "../../types/circuit";
import { getDevicePins } from "../../registry/deviceLoader";
import { findById } from "../../utils/findById";
import {
  findNearestPinTarget, getPinSnapRadius, getPinWorldPos, getPositionedPins, type PinTarget,
} from "../../utils/geometry";

interface Layout {
  parts: PlacedPart[];
  deviceMap: Record<string, DeviceDefinition>;
  viewport: { zoom: number };
}

// Wire drawing and reconnection query the same pins across many pointer events.
export function createWireSnapper() {
  let previousParts: PlacedPart[] | undefined;
  let previousDevices: Layout["deviceMap"] | undefined;
  let targets: PinTarget[] = [];

  return ({ parts, deviceMap, viewport }: Layout, point: Point, exclude: WireEndpoint) => {
    if (previousParts !== parts || previousDevices !== deviceMap) {
      targets = [];
      for (const part of parts) {
        const device = deviceMap[part.deviceId];
        if (!device) continue;
        for (const pin of getPositionedPins(part, device)) {
          targets.push({ partId: part.id, pinId: pin.id, name: pin.name, pos: pin.pos });
        }
      }
      previousParts = parts;
      previousDevices = deviceMap;
    }
    return findNearestPinTarget(point, targets, getPinSnapRadius(viewport.zoom), exclude);
  };
}

type Origin = Point & { id: string };
type Target = Point & { order: number };
const cellSize = 20;

function indexPins(parts: PlacedPart[], deviceMap: Layout["deviceMap"]) {
  const cells = new Map<string, Target[]>();
  let order = 0;
  for (const part of parts) {
    const device = deviceMap[part.deviceId];
    if (!device) continue;
    for (const { pos } of getPositionedPins(part, device)) {
      const key = Math.floor(pos.x / cellSize) + ":" + Math.floor(pos.y / cellSize);
      const cell = cells.get(key) ?? [];
      cell.push({ ...pos, order: order++ });
      cells.set(key, cell);
    }
  }
  return cells;
}

// One index per drag. Changes to stationary parts or the catalog invalidate it.
export function createPartSnapper(origins: Origin[]) {
  const moving = new Set(origins.map(origin => origin.id));
  let stationary: PlacedPart[] = [];
  let devices: Layout["deviceMap"] | undefined;
  let cells = new Map<string, Target[]>();

  return ({ parts, deviceMap, viewport }: Layout, delta: Point) => {
    const fixed = parts.filter(part => !moving.has(part.id));
    if (deviceMap !== devices || fixed.length !== stationary.length ||
        fixed.some((part, i) => part !== stationary[i])) {
      stationary = fixed;
      devices = deviceMap;
      cells = indexPins(fixed, deviceMap);
    }

    const radius = getPinSnapRadius(viewport.zoom);
    const range = Math.ceil(radius / cellSize);
    let best = Infinity;
    let dx = 0;
    let dy = 0;
    for (const origin of origins) {
      const part = findById(parts, origin.id);
      const device = part && deviceMap[part.deviceId];
      if (!part || !device || !cells.size) continue;
      const moved = { ...part, x: origin.x + delta.x, y: origin.y + delta.y };
      for (const pin of getDevicePins(device, part)) {
        const pos = getPinWorldPos(moved, pin);
        const col = Math.floor(pos.x / cellSize);
        const row = Math.floor(pos.y / cellSize);
        // Preserve the original part/pin order for ties across different cells.
        let order = Infinity;
        let distance = Infinity;
        let nearest: Target | undefined;
        for (let x = -range; x <= range; x++) {
          for (let y = -range; y <= range; y++) {
            const cell = cells.get((col + x) + ":" + (row + y));
            if (!cell) continue;
            for (const target of cell) {
              const d = (target.x - pos.x) ** 2 + (target.y - pos.y) ** 2;
              if (d <= radius * radius && (d < distance || (d === distance && target.order < order))) {
                distance = d;
                order = target.order;
                nearest = target;
              }
            }
          }
        }
        if (nearest && distance < best) {
          best = distance;
          dx = nearest.x - pos.x;
          dy = nearest.y - pos.y;
        }
      }
    }
    return origins.map(origin => ({
      id: origin.id, x: origin.x + delta.x + dx, y: origin.y + delta.y + dy,
    }));
  };
}
