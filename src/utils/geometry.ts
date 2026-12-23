import { getDevicePins } from '../registry/deviceLoader';
import { findById } from './findById';
import type {
  DeviceDefinition,
  DevicePin,
  PlacedPart,
  Point,
  Wire,
  WireEndpoint,
  WireStyle,
} from '../types/circuit';

export const GRID_SIZE = 10;
export const FINE_GRID_SIZE = 5;
export const PIN_SNAP_RADIUS = 14;
export const AXIS_ALIGN_TOLERANCE = 6;

export interface PinTarget {
  partId: string;
  pinId: string;
  name: string;
  pos: Point;
}

export function snapToGrid(value: number, grid = GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

export function localToWorld(
  part: Pick<PlacedPart, 'x' | 'y' | 'rotation'>,
  lx: number,
  ly: number
): Point {
  const rad = (part.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rx = lx * cos - ly * sin;
  const ry = lx * sin + ly * cos;

  return {
    x: Math.round((part.x + rx) * 1e6) / 1e6,
    y: Math.round((part.y + ry) * 1e6) / 1e6,
  };
}

export function getPinWorldPos(
  part: Pick<PlacedPart, 'x' | 'y' | 'rotation'>,
  pin: Pick<DevicePin, 'x' | 'y'>
): Point {
  return localToWorld(part, pin.x, pin.y);
}

// A new immutable part or device definition invalidates the world coordinates.
type PositionedPin = DevicePin & { pos: Point };
const positionedPins = new WeakMap<PlacedPart, { device: DeviceDefinition; pins: PositionedPin[] }>();

export function getPositionedPins(part: PlacedPart, device: DeviceDefinition): PositionedPin[] {
  const cached = positionedPins.get(part);
  if (cached?.device === device) return cached.pins;
  const pins = getDevicePins(device, part).map(pin => ({
    ...pin,
    pos: getPinWorldPos(part, pin),
  }));
  positionedPins.set(part, { device, pins });
  return pins;
}

export function getWirePinPosition(
  parts: readonly PlacedPart[],
  deviceMap: Record<string, DeviceDefinition>,
  endpoint: WireEndpoint
): Point | null {
  const part = findById(parts, endpoint.partId);
  if (!part) return null;
  const device = deviceMap[part.deviceId];
  if (!device) return null;
  return findById(getPositionedPins(part, device), endpoint.pinId)?.pos ?? null;
}

export function getPartSvgTransform(
  part: Pick<PlacedPart, 'x' | 'y' | 'rotation'>
): string {
  return `translate(${part.x}, ${part.y}) rotate(${part.rotation})`;
}

export function getPartWorldBounds(
  part: Pick<PlacedPart, 'x' | 'y' | 'rotation'>,
  localBounds: { minX: number; minY: number; maxX: number; maxY: number }
): { minX: number; minY: number; maxX: number; maxY: number } {
  const corners = [
    localToWorld(part, localBounds.minX, localBounds.minY),
    localToWorld(part, localBounds.maxX, localBounds.minY),
    localToWorld(part, localBounds.maxX, localBounds.maxY),
    localToWorld(part, localBounds.minX, localBounds.maxY),
  ];
  return {
    minX: Math.min(...corners.map((c) => c.x)),
    minY: Math.min(...corners.map((c) => c.y)),
    maxX: Math.max(...corners.map((c) => c.x)),
    maxY: Math.max(...corners.map((c) => c.y)),
  };
}

export function buildWirePath(
  start: Point,
  end: Point,
  bendPoints: Point[],
  style: WireStyle
): { d: string; allPoints: Point[] } {
  if (style === 'straight') {
    const pts = [start, ...bendPoints, end];
    const d = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ');
    return { d, allPoints: pts };
  }

  if (style === 'curved') {
    if (bendPoints.length === 0) {
      const dx = (end.x - start.x) * 0.5;
      const c1 = { x: start.x + dx, y: start.y };
      const c2 = { x: end.x - dx, y: end.y };
      return {
        d: `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`,
        allPoints: [start, end],
      };
    }
    const pts = [start, ...bendPoints, end];
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x} ${pts[i].y}, ${xc} ${yc}`;
    }
    d += ` L ${pts[pts.length - 1].x} ${pts[pts.length - 1].y}`;
    return { d, allPoints: pts };
  }

  // Orthogonal routing
  const raw = [start, ...bendPoints, end];
  const orthoPts: Point[] = [raw[0]];
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i];
    const b = raw[i + 1];
    if (a.x !== b.x && a.y !== b.y) {
      if (i === 0 && raw.length === 2) {
        const midX = snapToGrid((a.x + b.x) / 2, FINE_GRID_SIZE);
        orthoPts.push({ x: midX, y: a.y }, { x: midX, y: b.y });
      } else {
        orthoPts.push({ x: b.x, y: a.y });
      }
    }
    orthoPts.push(b);
  }
  const d = orthoPts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  return { d, allPoints: orthoPts };
}

/** Compute world-space magnetic pin snap radius adjusted for current canvas zoom. */
export function getPinSnapRadius(zoom: number): number {
  return Math.min(20, Math.max(9, PIN_SNAP_RADIUS / Math.max(zoom, 0.25)));
}

/** Find the closest candidate pin within snapRadius, optionally excluding an endpoint. */
export function findNearestPinTarget(
  pt: Point,
  targets: PinTarget[],
  snapRadius: number,
  exclude?: WireEndpoint
): PinTarget | null {
  let best: PinTarget | null = null;
  let bestDistSq = snapRadius * snapRadius;

  for (const target of targets) {
    if (
      exclude &&
      target.partId === exclude.partId &&
      target.pinId === exclude.pinId
    ) {
      continue;
    }
    const dx = pt.x - target.pos.x;
    const dy = pt.y - target.pos.y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = target;
    }
  }

  return best;
}

/** Snap a free wire cursor/bend point to nearby anchor axes or the fine wire grid. */
export function snapWireCursorPoint(
  pt: Point,
  anchors: Point[],
  axisTolerance = AXIS_ALIGN_TOLERANCE
): Point {
  let x: number | null = null;
  let bestDx = axisTolerance;
  let y: number | null = null;
  let bestDy = axisTolerance;

  for (const anchor of anchors) {
    const dx = Math.abs(pt.x - anchor.x);
    if (dx <= bestDx) {
      bestDx = dx;
      x = anchor.x;
    }
    const dy = Math.abs(pt.y - anchor.y);
    if (dy <= bestDy) {
      bestDy = dy;
      y = anchor.y;
    }
  }

  return {
    x: x ?? snapToGrid(pt.x, FINE_GRID_SIZE),
    y: y ?? snapToGrid(pt.y, FINE_GRID_SIZE),
  };
}

function distToSegmentSq(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) {
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  const px = a.x + t * vx;
  const py = a.y + t * vy;
  return (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
}

/** Find the index of the polyline segment closest to pt. */
export function findNearestSegmentIndex(pt: Point, poly: Point[]): number {
  if (poly.length < 2) return 0;
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const dSq = distToSegmentSq(pt, poly[i], poly[i + 1]);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Insert a bend point into the nearest segment along a wire instead of appending to the end. */
export function insertBendPointInNearestSegment(
  pt: Point,
  start: Point,
  end: Point,
  points: Point[],
  style: WireStyle = 'straight'
): Point[] {
  const snapped = snapWireCursorPoint(pt, [start, ...points, end]);
  if (style === 'orthogonal' && points.length === 0) {
    const { allPoints } = buildWirePath(start, end, [], 'orthogonal');
    const baseCorners = allPoints.slice(1, -1);
    const full = [start, ...baseCorners, end];
    const segIdx = findNearestSegmentIndex(snapped, full);
    return [
      ...baseCorners.slice(0, segIdx),
      snapped,
      ...baseCorners.slice(segIdx),
    ];
  }
  const full = [start, ...points, end];
  const segIdx = findNearestSegmentIndex(snapped, full);
  return [...points.slice(0, segIdx), snapped, ...points.slice(segIdx)];
}

/** Remove duplicate or collinear intermediate bend points for an orthogonal wire. */
export function simplifyOrthogonalPoints(
  points: Point[],
  start: Point,
  end: Point
): Point[] {
  const eps = 1e-3;
  const deduped: Point[] = [];
  for (const p of points) {
    const prev = deduped.length > 0 ? deduped[deduped.length - 1] : start;
    if (Math.hypot(p.x - prev.x, p.y - prev.y) > eps) {
      deduped.push(p);
    }
  }
  while (deduped.length > 0) {
    const last = deduped[deduped.length - 1];
    if (Math.hypot(last.x - end.x, last.y - end.y) <= eps) {
      deduped.pop();
    } else {
      break;
    }
  }

  let changed = true;
  let curr = deduped;
  while (changed && curr.length > 0) {
    changed = false;
    const nextList: Point[] = [];
    for (let i = 0; i < curr.length; i++) {
      const prev = nextList.length === 0 ? start : nextList[nextList.length - 1];
      const pt = curr[i];
      const next = i === curr.length - 1 ? end : curr[i + 1];
      const collinearX =
        Math.abs(prev.x - pt.x) < eps && Math.abs(pt.x - next.x) < eps;
      const collinearY =
        Math.abs(prev.y - pt.y) < eps && Math.abs(pt.y - next.y) < eps;
      if (collinearX || collinearY) {
        changed = true;
        continue;
      }
      nextList.push(pt);
    }
    curr = nextList;
  }
  return curr;
}

export type SegmentDragAxis = 'x' | 'y' | 'free';

/** Detect whether segment segIdx in an orthogonal polyline should slide in x, slide in y, or drag freely. */
export function getSegmentDragAxis(
  style: WireStyle,
  fullPoly: Point[],
  segIdx: number
): SegmentDragAxis {
  if (style !== 'orthogonal') return 'free';
  const a = fullPoly[segIdx];
  const b = fullPoly[segIdx + 1];
  if (!a || !b) return 'free';
  if (Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) >= 1e-3) return 'x';
  if (Math.abs(a.y - b.y) < 1e-3 && Math.abs(a.x - b.x) >= 1e-3) return 'y';
  return 'free';
}

/**
 * Compute updated wire bend points while dragging a segment from an initial frozen topology.
 * In orthogonal mode, sliding a vertical/horizontal segment keeps corners rectangular.
 * In straight/curved modes, pulls a bend point out of the dragged segment.
 */
export function computeDraggedWirePoints(params: {
  style: WireStyle;
  p1: Point;
  p2: Point;
  basePoints: Point[];
  segIdx: number;
  axis: SegmentDragAxis;
  cursor: Point;
}): Point[] {
  const { style, p1, p2, basePoints, segIdx, axis, cursor } = params;

  if (style !== 'orthogonal' || axis === 'free') {
    const prevAnchor = segIdx === 0 ? p1 : basePoints[segIdx - 1];
    const nextAnchor =
      segIdx >= basePoints.length ? p2 : basePoints[segIdx];
    const snapped = snapWireCursorPoint(cursor, [prevAnchor, nextAnchor]);
    return [
      ...basePoints.slice(0, segIdx),
      snapped,
      ...basePoints.slice(segIdx),
    ];
  }

  const full = [p1, ...basePoints, p2];
  const a = full[segIdx];
  const b = full[segIdx + 1];
  if (!a || !b) return basePoints;

  const isStartSeg = segIdx === 0;
  const isEndSeg = segIdx === full.length - 2;
  const snapped = snapWireCursorPoint(cursor, [p1, p2, ...basePoints]);
  const coord = axis === 'x' ? snapped.x : snapped.y;
  const withAxis = (pt: Point): Point =>
    axis === 'x' ? { x: coord, y: pt.y } : { x: pt.x, y: coord };

  if (isStartSeg && isEndSeg) {
    return [withAxis(p1), withAxis(p2)];
  }
  if (isStartSeg) {
    return [
      withAxis(p1),
      ...basePoints.map((pt, i) => (i === 0 ? withAxis(pt) : pt)),
    ];
  }
  if (isEndSeg) {
    const lastIdx = basePoints.length - 1;
    return [
      ...basePoints.map((pt, i) => (i === lastIdx ? withAxis(pt) : pt)),
      withAxis(p2),
    ];
  }
  return basePoints.map((pt, i) =>
    i === segIdx - 1 || i === segIdx ? withAxis(pt) : pt
  );
}

/** Position an endpoint reconnect grip slightly back along a wire so the pin itself stays clickable for branching. */
export function getWireEndpointGripPos(pinPos: Point, neighborPos: Point): Point {
  const dx = neighborPos.x - pinPos.x;
  const dy = neighborPos.y - pinPos.y;
  const len = Math.hypot(dx, dy);
  if (len < 10) return pinPos;
  const offset = Math.min(13, len * 0.28);
  return {
    x: pinPos.x + (dx / len) * offset,
    y: pinPos.y + (dy / len) * offset,
  };
}

export interface WireSnapTarget {
  wireId: string;
  pos: Point;
  color: string;
  beforePoints: Point[];
  afterPoints: Point[];
}

function projectPointOnSegment(
  p: Point,
  a: Point,
  b: Point
): { point: Point; t: number; distSq: number } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) {
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    return { point: { x: a.x, y: a.y }, t: 0, distSq: dx * dx + dy * dy };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  const px = a.x + t * vx;
  const py = a.y + t * vy;
  return {
    point: { x: px, y: py },
    t,
    distSq: (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py),
  };
}

function snapProjectedPointOnSegment(pt: Point, a: Point, b: Point): Point {
  const eps = 1e-3;
  if (Math.abs(a.y - b.y) < eps) {
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    return {
      x: Math.max(minX, Math.min(maxX, snapToGrid(pt.x, FINE_GRID_SIZE))),
      y: a.y,
    };
  }
  if (Math.abs(a.x - b.x) < eps) {
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    return {
      x: a.x,
      y: Math.max(minY, Math.min(maxY, snapToGrid(pt.y, FINE_GRID_SIZE))),
    };
  }
  return {
    x: Math.round(pt.x * 10) / 10,
    y: Math.round(pt.y * 10) / 10,
  };
}

function sampleCubicBezier(p0: Point, p1: Point, p2: Point, p3: Point, steps = 20): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return pts;
}

/** Find the closest point along an existing wire segment for creating a T-joint. */
export function findNearestWireTarget(
  pt: Point,
  wires: readonly Wire[],
  parts: readonly PlacedPart[],
  deviceMap: Record<string, DeviceDefinition>,
  snapRadius: number,
  options?: { excludeWireId?: string; endpointMargin?: number }
): WireSnapTarget | null {
  const excludeWireId = options?.excludeWireId;
  const endpointMargin = options?.endpointMargin ?? 6;
  const endpointMarginSq = endpointMargin * endpointMargin;

  let best: WireSnapTarget | null = null;
  let bestDistSq = snapRadius * snapRadius;

  for (const wire of wires) {
    if (excludeWireId && wire.id === excludeWireId) continue;
    const p1 = getWirePinPosition(parts, deviceMap, wire.from);
    const p2 = getWirePinPosition(parts, deviceMap, wire.to);
    if (!p1 || !p2) continue;

    if (wire.style === 'curved' && wire.points.length === 0) {
      const dx = (p2.x - p1.x) * 0.5;
      const samples = sampleCubicBezier(
        p1,
        { x: p1.x + dx, y: p1.y },
        { x: p2.x - dx, y: p2.y },
        p2
      );
      for (let i = 0; i < samples.length - 1; i++) {
        const proj = projectPointOnSegment(pt, samples[i], samples[i + 1]);
        if (proj.distSq > bestDistSq) continue;
        const dStartSq = (proj.point.x - p1.x) ** 2 + (proj.point.y - p1.y) ** 2;
        const dEndSq = (proj.point.x - p2.x) ** 2 + (proj.point.y - p2.y) ** 2;
        if (dStartSq < endpointMarginSq || dEndSq < endpointMarginSq) continue;
        bestDistSq = proj.distSq;
        best = {
          wireId: wire.id,
          pos: {
            x: Math.round(proj.point.x * 10) / 10,
            y: Math.round(proj.point.y * 10) / 10,
          },
          color: wire.color,
          beforePoints: [],
          afterPoints: [],
        };
      }
      continue;
    }

    const { allPoints } = buildWirePath(p1, p2, wire.points, wire.style);
    const basePoints =
      wire.style === 'orthogonal' ? allPoints.slice(1, -1) : wire.points;
    const fullPoly = [p1, ...basePoints, p2];

    for (let i = 0; i < fullPoly.length - 1; i++) {
      const a = fullPoly[i];
      const b = fullPoly[i + 1];
      const proj = projectPointOnSegment(pt, a, b);
      if (proj.distSq > bestDistSq) continue;

      const snapped = snapProjectedPointOnSegment(proj.point, a, b);
      const dStartSq = (snapped.x - p1.x) ** 2 + (snapped.y - p1.y) ** 2;
      const dEndSq = (snapped.x - p2.x) ** 2 + (snapped.y - p2.y) ** 2;
      if (dStartSq < endpointMarginSq || dEndSq < endpointMarginSq) continue;

      bestDistSq = proj.distSq;
      best = {
        wireId: wire.id,
        pos: snapped,
        color: wire.color,
        beforePoints: basePoints.slice(0, i),
        afterPoints: basePoints.slice(i),
      };
    }
  }

  return best;
}
