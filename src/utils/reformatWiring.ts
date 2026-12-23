import { renderDeviceArt } from '../art/artRegistry';
import { SIMULATION_MODELS } from '../simulation/models';
import type {
  DeviceDefinition,
  PlacedPart,
  Wire as CircuitWire,
} from '../types/circuit';
import { getPartWorldBounds, getPositionedPins } from './geometry';
import { isWireJunction } from './wireJunction';

export type Point = { x: number; y: number };
export type Dir = "up" | "down" | "left" | "right";
export type Pin = Point & { id: string; dir: Dir };
export type Rect = { x: number; y: number; w: number; h: number };
export type Wire = { id: string; from: string; to: string };
export type Routed = Wire & { color: string; points: Point[] };

const GRID = 10; // matches Electro's canvas GRID_SIZE
const STUB = 1;  // grid cells a wire exits straight out of a pin
const MARGIN = 6; // spare grid cells around the circuit
const DEFAULT_COST = { step: 1, bend: 12, crossing: 10 };
const COLOR = { plus: "#e53030", minus: "#3d3d3d", other: "#16a34a" };
const STEPS: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // up, down, left, right
const DIR: Record<Dir, number> = { up: 0, down: 1, left: 2, right: 3 };

type Node = { x: number; y: number; d: number; g: number; f: number; prev?: Node };
type UsedEntry = { d: number; from: string; to: string };
type Used = Map<string, UsedEntry[]>; // grid cell -> segments taken by earlier wires

const isVertical = (d: number) => d < 2;
const same = (p: Point, q: Point) => Math.abs(p.x - q.x) < 1e-3 && Math.abs(p.y - q.y) < 1e-3;

/** Tiny binary min-heap keyed by `f` for fast, deterministic A*. */
class MinHeap {
  private items: Node[] = [];

  get size() {
    return this.items.length;
  }

  push(node: Node) {
    this.items.push(node);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].f <= this.items[i].f) break;
      [this.items[p], this.items[i]] = [this.items[i], this.items[p]];
      i = p;
    }
  }

  pop(): Node | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < n && this.items[l].f < this.items[smallest].f) smallest = l;
        if (r < n && this.items[r].f < this.items[smallest].f) smallest = r;
        if (smallest === i) break;
        [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
        i = smallest;
      }
    }
    return top;
  }
}

export interface WiringScore {
  totalLength: number;
  bends: number;
  crossings: number;
  score: number;
}

/** Measures routing cleanliness (lower score is better). */
export function scoreWiring(routed: Routed[]): WiringScore {
  let totalLength = 0;
  let bends = 0;
  for (const w of routed) {
    bends += Math.max(0, w.points.length - 2);
    for (const [a, b] of segments(w)) {
      totalLength += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    }
  }
  const crossings = countCrossings(routed);
  return {
    totalLength,
    bends,
    crossings,
    score: totalLength + bends * 15 + crossings * 40,
  };
}

function countCrossings(routed: Routed[]): number {
  let count = 0;
  for (let i = 0; i < routed.length; i++) {
    const wA = routed[i];
    const segsA = segments(wA);
    for (let j = i + 1; j < routed.length; j++) {
      const wB = routed[j];
      const sharesPin =
        wA.from === wB.from ||
        wA.from === wB.to ||
        wA.to === wB.from ||
        wA.to === wB.to;
      if (sharesPin) continue;
      for (const sA of segsA) {
        for (const sB of segments(wB)) {
          if (properlyCrosses(sA, sB)) count++;
        }
      }
    }
  }
  return count;
}

function properlyCrosses([a, b]: Segment, [c, d]: Segment): boolean {
  const aVert = Math.abs(a.x - b.x) < 1e-3;
  const cVert = Math.abs(c.x - d.x) < 1e-3;
  if (aVert === cVert) return false;
  const [v1, v2] = aVert ? [a, b] : [c, d];
  const [h1, h2] = aVert ? [c, d] : [a, b];
  const vx = v1.x;
  const hy = h1.y;
  const minHy = Math.min(v1.y, v2.y);
  const maxHy = Math.max(v1.y, v2.y);
  const minHx = Math.min(h1.x, h2.x);
  const maxHx = Math.max(h1.x, h2.x);
  return vx > minHx + 1e-3 && vx < maxHx - 1e-3 && hy > minHy + 1e-3 && hy < maxHy - 1e-3;
}

class RouteAttemptError extends Error {
  constructor(message: string, public failedWireId?: string) {
    super(message);
  }
}

/**
 * Redraws every wire from its pin-to-pin connection; old bend points are ignored.
 * Runs multiple ordering strategies with rip-up-and-retry feedback on failure,
 * verifies every candidate with `verifyWiring`, and returns the lowest-score layout.
 * Throws instead of returning unsafe wiring.
 */
export function reformatWiring(
  pins: Pin[],
  wires: Wire[],
  obstacles: Rect[],
  plus: string,
  minus: string,
  passThrough: [string, string][] = [],
  options?: { junctionPinIds?: Set<string> },
): Routed[] {
  const byId = new Map(pins.map(p => [p.id, p]));
  if (byId.size !== pins.length) throw new Error("Duplicate pin id");
  if (wires.length === 0) return [];

  const links = [...wires.map(w => [w.from, w.to]), ...passThrough];
  const positive = plus ? connectedTo(plus, links) : new Set<string>();
  const negative = minus ? connectedTo(minus, links) : new Set<string>();
  const hasPowerRefs = Boolean(plus || minus);
  const grid = createGrid(pins, obstacles);
  const junctionPinIds = options?.junctionPinIds;

  const indexed = wires.map((w, index) => {
    const a = byId.get(w.from);
    const b = byId.get(w.to);
    if (!a || !b) throw new Error(`Wire ${w.id}: unknown pin`);
    const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const isPower = positive.has(w.from) || negative.has(w.from);
    return { w, a, b, index, dist, isPower };
  });

  // Seed diverse ordering strategies.
  const shortestFirst = [...indexed].sort((m, n) => m.dist - n.dist || m.index - n.index).map(x => x.index);
  const longestFirst = [...indexed].sort((m, n) => n.dist - m.dist || m.index - n.index).map(x => x.index);
  const powerFirst = [...indexed]
    .sort((m, n) => Number(n.isPower) - Number(m.isPower) || m.dist - n.dist || m.index - n.index)
    .map(x => x.index);
  const originalOrder = indexed.map(x => x.index);
  const reverseOrder = [...originalOrder].reverse();

  const queue: { order: number[]; cost: typeof DEFAULT_COST }[] = [
    { order: shortestFirst, cost: DEFAULT_COST },
    { order: powerFirst, cost: DEFAULT_COST },
    { order: longestFirst, cost: DEFAULT_COST },
    { order: originalOrder, cost: DEFAULT_COST },
    { order: reverseOrder, cost: { step: 1, bend: 8, crossing: 24 } },
  ];

  const seenOrders = new Set<string>();
  const maxAttempts = 10;
  let attempts = 0;
  let bestRouted: Routed[] | null = null;
  let bestScore = Infinity;
  let lastError: Error | null = null;

  while (queue.length > 0 && attempts < maxAttempts) {
    const candidate = queue.shift()!;
    const signature = `${candidate.order.join(',')}|${candidate.cost.bend}|${candidate.cost.crossing}`;
    if (seenOrders.has(signature)) continue;
    seenOrders.add(signature);
    attempts++;

    try {
      const routed = runRoutingAttempt(
        pins,
        wires,
        indexed,
        candidate.order,
        candidate.cost,
        obstacles,
        grid,
        positive,
        negative,
        hasPowerRefs,
        junctionPinIds,
      );
      verifyWiring(pins, wires, routed);
      const { score, crossings, bends } = scoreWiring(routed);
      if (score < bestScore) {
        bestScore = score;
        bestRouted = routed;
      }
      // Early exit if we already found a super clean layout (no crossings, minimal bends).
      if (crossings === 0 && bends <= wires.length) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Rip-up & retry: move the failing wire to the front so it claims a clean route first.
      const failedId =
        err instanceof RouteAttemptError
          ? err.failedWireId
          : extractFailedWireId(lastError.message, wires);
      if (failedId) {
        const failIdx = indexed.find(x => x.w.id === failedId)?.index;
        if (failIdx !== undefined) {
          const promoted = [failIdx, ...candidate.order.filter(i => i !== failIdx)];
          queue.push({ order: promoted, cost: { step: 1, bend: 6, crossing: 4 } });
        }
      }
    }
  }

  if (bestRouted) return bestRouted;
  throw lastError ?? new Error("Unable to find a safe wire layout");
}

function extractFailedWireId(message: string, wires: Wire[]): string | undefined {
  for (const w of wires) {
    if (message.includes(w.id)) return w.id;
  }
  return undefined;
}

function runRoutingAttempt(
  pins: Pin[],
  wires: Wire[],
  indexed: { w: Wire; a: Pin; b: Pin; index: number; dist: number; isPower: boolean }[],
  order: number[],
  cost: typeof DEFAULT_COST,
  obstacles: Rect[],
  isFree: (x: number, y: number) => boolean,
  positive: Set<string>,
  negative: Set<string>,
  hasPowerRefs: boolean,
  junctionPinIds?: Set<string>,
): Routed[] {
  const used: Used = new Map();
  const routedByIndex: Routed[] = new Array(wires.length);
  const routedSoFar: Routed[] = [];

  for (const idx of order) {
    const { w, a, b } = indexed[idx];
    const others = pins.filter(p => !same(p, a) && !same(p, b));
    const color = hasPowerRefs
      ? (positive.has(w.from) ? COLOR.plus : negative.has(w.from) ? COLOR.minus : COLOR.other)
      : COLOR.other;

    const effectiveA: Pin = junctionPinIds?.has(a.id)
      ? { ...a, dir: directionToward(a, b) }
      : a;
    const effectiveB: Pin = junctionPinIds?.has(b.id)
      ? { ...b, dir: directionToward(b, a) }
      : b;

    const direct = tryDirectOrthogonal(effectiveA, effectiveB, others, obstacles, w, routedSoFar);
    let points: Point[];
    if (direct) {
      points = direct;
      recordPolyline(direct, w, used);
    } else {
      const startStub = junctionPinIds?.has(a.id) ? 0 : STUB;
      const endStub = junctionPinIds?.has(b.id) ? 0 : STUB;
      const end = findPath(effectiveA, effectiveB, w, startStub, endStub, others, isFree, used, cost);
      if (!end) throw new RouteAttemptError(`Wire ${w.id}: no safe route`, w.id);
      points = toPoints(effectiveA, effectiveB, recordPath(end, w, used));
      // Verify exact aligned coordinates against existing routed wires before accepting.
      if (!isCleanPolyline(points, others, obstacles, w, routedSoFar)) {
        throw new RouteAttemptError(`Wire ${w.id}: conflict after pin alignment`, w.id);
      }
    }

    const result: Routed = { ...w, color, points };
    routedByIndex[idx] = result;
    routedSoFar.push(result);
  }

  return routedByIndex;
}

function directionToward(from: Point, to: Point): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "down" : "up";
}

/** Every pin electrically reachable from `start`. */
function connectedTo(start: string, links: string[][]) {
  const seen = new Set([start]);
  for (const id of seen) {
    for (const [a, b] of links) {
      if (a === id) seen.add(b);
      if (b === id) seen.add(a);
    }
  }
  return seen;
}

/** Returns a test for whether a wire may enter a grid cell. */
function createGrid(pins: Pin[], obstacles: Rect[]) {
  const xs = [...pins.map(p => p.x), ...obstacles.flatMap(r => [r.x, r.x + r.w])];
  const ys = [...pins.map(p => p.y), ...obstacles.flatMap(r => [r.y, r.y + r.h])];
  const minX = Math.floor(Math.min(...xs) / GRID) - MARGIN;
  const maxX = Math.ceil(Math.max(...xs) / GRID) + MARGIN;
  const minY = Math.floor(Math.min(...ys) / GRID) - MARGIN;
  const maxY = Math.ceil(Math.max(...ys) / GRID) + MARGIN;
  const pad = GRID * 0.5;

  return (x: number, y: number) =>
    x >= minX && x <= maxX && y >= minY && y <= maxY &&
    !obstacles.some(r =>
      x * GRID > r.x - pad && x * GRID < r.x + r.w + pad &&
      y * GRID > r.y - pad && y * GRID < r.y + r.h + pad);
}

/** The grid cell where a pin's straight stub ends. */
const stubEnd = (p: Pin, stubCells: number) => {
  const [dx, dy] = STEPS[DIR[p.dir]];
  return {
    x: Math.round(p.x / GRID) + dx * stubCells,
    y: Math.round(p.y / GRID) + dy * stubCells,
  };
};

/** Checks whether a simple 1-segment or 2-segment (L-bend) orthogonal route is completely clean. */
function tryDirectOrthogonal(
  a: Pin,
  b: Pin,
  otherPins: Pin[],
  obstacles: Rect[],
  wire: Wire,
  existing: Routed[],
): Point[] | null {
  const candidates: Point[][] = [];
  if (Math.abs(a.x - b.x) < 1e-3 || Math.abs(a.y - b.y) < 1e-3) {
    candidates.push([
      { x: a.x, y: a.y },
      { x: b.x, y: b.y },
    ]);
  } else {
    const hFirst: Point[] = [
      { x: a.x, y: a.y },
      { x: b.x, y: a.y },
      { x: b.x, y: b.y },
    ];
    const vFirst: Point[] = [
      { x: a.x, y: a.y },
      { x: a.x, y: b.y },
      { x: b.x, y: b.y },
    ];
    if (isVertical(DIR[a.dir])) {
      candidates.push(vFirst, hFirst);
    } else {
      candidates.push(hFirst, vFirst);
    }
  }

  for (const pts of candidates) {
    if (isCleanPolyline(pts, otherPins, obstacles, wire, existing)) {
      return pts;
    }
  }
  return null;
}

function segmentHitsRect(s: Segment, r: Rect): boolean {
  const [a, b] = s;
  const pad = 2;
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return (
    maxX > r.x + pad &&
    minX < r.x + r.w - pad &&
    maxY > r.y + pad &&
    minY < r.y + r.h - pad
  );
}

function isCleanPolyline(
  pts: Point[],
  otherPins: Pin[],
  obstacles: Rect[],
  wire: Wire,
  existing: Routed[],
): boolean {
  const segs: Segment[] = [];
  for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);

  for (const seg of segs) {
    if (Math.abs(seg[0].x - seg[1].x) >= 1e-3 && Math.abs(seg[0].y - seg[1].y) >= 1e-3) {
      return false;
    }
    if (otherPins.some(p => isOn(p, seg))) return false;
    if (obstacles.some(r => segmentHitsRect(seg, r))) return false;
  }

  for (const other of existing) {
    const sharesPin = [other.from, other.to].some(id => id === wire.from || id === wire.to);
    if (sharesPin) continue;
    for (const theirs of segments(other)) {
      if (pts.some(c => isOn(c, theirs))) return false;
      if (segs.some(mine => overlaps(mine, theirs))) return false;
    }
  }
  return true;
}

/** A* search with min-heap; returns the last node of the cheapest path. */
function findPath(
  a: Pin,
  b: Pin,
  wire: Wire,
  startStub: number,
  endStub: number,
  otherPins: Pin[],
  isFree: (x: number, y: number) => boolean,
  used: Used,
  cost: typeof DEFAULT_COST,
): Node | undefined {
  const target = stubEnd(b, endStub);
  const start = stubEnd(a, startStub);
  const open = new MinHeap();
  open.push({ ...start, d: DIR[a.dir], g: 0, f: Math.abs(start.x - target.x) + Math.abs(start.y - target.y) });
  const best = new Map<string, number>();
  const pinClearance = GRID * 0.65;

  const sharesPinWith = (u: UsedEntry) =>
    u.from === wire.from || u.from === wire.to || u.to === wire.from || u.to === wire.to;

  while (open.size > 0) {
    const node = open.pop()!;
    if (same(node, target)) return node;

    const currTaken = used.get(`${node.x},${node.y}`);

    for (let d = 0; d < 4; d++) {
      if ((d ^ 1) === node.d && !same(node, start)) continue; // no U-turns mid-path
      const isTurn = d !== node.d && !same(node, start);

      // Don't place a corner on top of an unrelated wire segment.
      if (isTurn && currTaken?.some(u => !sharesPinWith(u))) continue;

      const [dx, dy] = STEPS[d];
      const x = node.x + dx;
      const y = node.y + dy;
      const wx = x * GRID;
      const wy = y * GRID;
      const onPin = otherPins.some(p =>
        Math.abs(wx - p.x) < pinClearance && Math.abs(wy - p.y) < pinClearance);
      if (onPin || !isFree(x, y)) continue;

      let g = node.g + cost.step + (d !== node.d ? cost.bend : 0);
      const taken = used.get(`${x},${y}`);
      if (taken) {
        const hasParallelConflict = taken.some(
          u => !sharesPinWith(u) && isVertical(u.d) === isVertical(d)
        );
        if (hasParallelConflict) continue;
        const hasCrossing = taken.some(u => !sharesPinWith(u));
        if (hasCrossing) g += cost.crossing;
      }

      const key = `${x},${y},${d}`;
      if (g >= (best.get(key) ?? Infinity)) continue;
      best.set(key, g);
      const f = g + Math.abs(x - target.x) + Math.abs(y - target.y);
      open.push({ x, y, d, g, f, prev: node });
    }
  }
}

function addUsed(used: Used, key: string, entry: UsedEntry) {
  const list = used.get(key);
  if (list) list.push(entry);
  else used.set(key, [entry]);
}

/** Walks back from the end node, marks the cells as used and returns canvas points. */
function recordPath(end: Node, wire: Wire, used: Used): Point[] {
  const points: Point[] = [];
  for (let n: Node | undefined = end; n; n = n.prev) {
    points.unshift({ x: n.x * GRID, y: n.y * GRID });
    const entry: UsedEntry = { d: n.d, from: wire.from, to: wire.to };
    for (const cell of [n, n.prev]) {
      if (!cell) continue;
      addUsed(used, `${cell.x},${cell.y}`, entry);
    }
  }
  return points;
}

/** Marks all grid cells covered by a direct orthogonal polyline as used. */
function recordPolyline(points: Point[], wire: Wire, used: Used) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const gx1 = Math.round(a.x / GRID);
    const gy1 = Math.round(a.y / GRID);
    const gx2 = Math.round(b.x / GRID);
    const gy2 = Math.round(b.y / GRID);
    const d = gx1 === gx2 ? (gy2 >= gy1 ? 1 : 0) : (gx2 >= gx1 ? 3 : 2);
    const entry: UsedEntry = { d, from: wire.from, to: wire.to };
    const stepX = Math.sign(gx2 - gx1);
    const stepY = Math.sign(gy2 - gy1);
    let cx = gx1;
    let cy = gy1;
    while (true) {
      addUsed(used, `${cx},${cy}`, entry);
      if (cx === gx2 && cy === gy2) break;
      cx += stepX;
      cy += stepY;
    }
  }
}

/** Joins both pins to the path and removes redundant collinear points. */
function toPoints(a: Pin, b: Pin, path: Point[]): Point[] {
  if (path.length === 0) return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  alignStub(a, path);
  alignStub(b, [...path].reverse());
  const all = [{ x: a.x, y: a.y }, ...path, { x: b.x, y: b.y }];

  const deduped: Point[] = [];
  for (const p of all) {
    if (deduped.length === 0 || !same(deduped[deduped.length - 1], p)) {
      deduped.push(p);
    }
  }

  return deduped.filter((p, i) => {
    const prev = deduped[i - 1];
    const next = deduped[i + 1];
    if (!prev || !next) return true;
    const straight =
      (Math.abs(prev.x - p.x) < 1e-3 && Math.abs(p.x - next.x) < 1e-3) ||
      (Math.abs(prev.y - p.y) < 1e-3 && Math.abs(p.y - next.y) < 1e-3);
    return !straight;
  });
}

/** Shifts a path's first straight run off the grid so it lines up with its pin. */
function alignStub(pin: Pin, path: Point[]) {
  const axis = isVertical(DIR[pin.dir]) ? "x" : "y";
  const start = path[0][axis];
  for (const point of path) {
    if (point[axis] !== start) break;
    point[axis] = pin[axis];
  }
}

type Segment = [Point, Point];
const segments = (w: Routed) =>
  w.points.slice(1).map((q, i): Segment => [w.points[i], q]);

const between = (v: number, a: number, b: number) => (v - a) * (v - b) <= 0;
const isOn = (p: Point, [a, b]: Segment) =>
  (Math.abs(a.x - b.x) < 1e-3 && Math.abs(p.x - a.x) < 1e-3 && between(p.y, a.y, b.y)) ||
  (Math.abs(a.y - b.y) < 1e-3 && Math.abs(p.y - a.y) < 1e-3 && between(p.x, a.x, b.x));

const shared = (a: number, b: number, c: number, d: number) =>
  Math.min(Math.max(a, b), Math.max(c, d)) > Math.max(Math.min(a, b), Math.min(c, d));
const overlaps = ([p, q]: Segment, [r, t]: Segment) =>
  (Math.abs(p.x - q.x) < 1e-3 && Math.abs(r.x - t.x) < 1e-3 && Math.abs(p.x - r.x) < 1e-3 && shared(p.y, q.y, r.y, t.y)) ||
  (Math.abs(p.y - q.y) < 1e-3 && Math.abs(r.y - t.y) < 1e-3 && Math.abs(p.y - r.y) < 1e-3 && shared(p.x, q.x, r.x, t.x));

export function verifyWiring(pins: Pin[], original: Wire[], routed: Routed[]) {
  const fail = (reason: string) => { throw new Error(`Unsafe wiring: ${reason}`); };
  if (routed.length !== original.length) fail("wire count changed");

  routed.forEach((w, i) => {
    const o = original[i];
    if (w.id !== o.id || w.from !== o.from || w.to !== o.to) fail(`${o.id} reconnected`);

    const a = pins.find(p => p.id === o.from)!, b = pins.find(p => p.id === o.to)!;
    if (!same(w.points[0], a) || !same(w.points[w.points.length - 1], b))
      fail(`${o.id} misses its terminal`);

    const otherPins = pins.filter(p => !same(p, a) && !same(p, b));
    for (const segment of segments(w)) {
      if (Math.abs(segment[0].x - segment[1].x) >= 1e-3 && Math.abs(segment[0].y - segment[1].y) >= 1e-3)
        fail(`${o.id} is diagonal`);
      for (const pin of otherPins)
        if (isOn(pin, segment)) fail(`${o.id} touches ${pin.id}`);
    }

    for (const other of routed) {
      const sharesPin = [other.from, other.to].some(id => id === w.from || id === w.to);
      if (other === w || sharesPin) continue;
      for (const theirs of segments(other)) {
        // a corner resting on another wire looks like a joint
        if (w.points.some(c => isOn(c, theirs))) fail(`${w.id} joins ${other.id}`);
        if (segments(w).some(mine => overlaps(mine, theirs))) fail(`${w.id} overlaps ${other.id}`);
      }
    }
  });
}

function pinDirection(
  pos: Point,
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
): Dir {
  const distances: { dir: Dir; dist: number }[] = [
    { dir: "left", dist: Math.abs(pos.x - bounds.minX) },
    { dir: "right", dist: Math.abs(pos.x - bounds.maxX) },
    { dir: "up", dist: Math.abs(pos.y - bounds.minY) },
    { dir: "down", dist: Math.abs(pos.y - bounds.maxY) },
  ];
  distances.sort((a, b) => a.dist - b.dist);
  return distances[0].dir;
}

/**
 * Adapts the circuit store's parts and wires to `reformatWiring`.
 * Returns safely re-routed wires (with intermediate bend points) or an error message.
 */
export function reformatCircuitWires(
  parts: PlacedPart[],
  wires: CircuitWire[],
  deviceMap: Record<string, DeviceDefinition>
): { ok: true; wires: CircuitWire[] } | { ok: false; error: string } {
  if (wires.length === 0) return { ok: true, wires };

  const pins: Pin[] = [];
  const obstacles: Rect[] = [];
  const passThrough: [string, string][] = [];
  const junctionPinIds = new Set<string>();
  let plus = "";
  let minus = "";

  const endpointKey = (partId: string, pinId: string) => `${partId}:${pinId}`;

  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    const localBounds = renderDeviceArt(def.art, { device: def, part }).bounds;
    const wb = getPartWorldBounds(part, localBounds);
    const isJct = isWireJunction(part);
    if (!isJct) {
      obstacles.push({
        x: wb.minX,
        y: wb.minY,
        w: Math.max(0, wb.maxX - wb.minX),
        h: Math.max(0, wb.maxY - wb.minY),
      });
    }
    const positioned = getPositionedPins(part, def);
    for (const pin of positioned) {
      const id = endpointKey(part.id, pin.id);
      if (isJct) junctionPinIds.add(id);
      pins.push({
        id,
        x: pin.pos.x,
        y: pin.pos.y,
        dir: isJct ? "right" : pinDirection(pin.pos, wb),
      });
    }

    const model = SIMULATION_MODELS[def.model];
    if (model?.isPowerSource) {
      if (!minus) {
        const gndPinId = model.getGroundPinId?.(part);
        if (gndPinId) minus = endpointKey(part.id, gndPinId);
      }
      if (!plus) {
        const posPin = positioned.find((p) => {
          const id = p.id.toLowerCase();
          return id === "pos" || id === "vcc" || id === "+" || id === "5v" || id === "3v3";
        });
        if (posPin) plus = endpointKey(part.id, posPin.id);
      }
    }

    if (def.model === "resistor" && positioned.length === 2) {
      passThrough.push([
        endpointKey(part.id, positioned[0].id),
        endpointKey(part.id, positioned[1].id),
      ]);
    }
  }

  const wireInputs: Wire[] = wires.map((w) => ({
    id: w.id,
    from: endpointKey(w.from.partId, w.from.pinId),
    to: endpointKey(w.to.partId, w.to.pinId),
  }));

  try {
    const hasPowerRefs = Boolean(plus || minus);
    const routed = reformatWiring(pins, wireInputs, obstacles, plus, minus, passThrough, {
      junctionPinIds,
    });
    const byId = new Map(routed.map((r) => [r.id, r]));
    return {
      ok: true,
      wires: wires.map((w) => {
        const r = byId.get(w.id);
        if (!r) return w;
        return {
          ...w,
          color: hasPowerRefs ? r.color : w.color,
          style: "orthogonal" as const,
          points: r.points.slice(1, -1),
        };
      }),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not safely reformat wiring.",
    };
  }
}
