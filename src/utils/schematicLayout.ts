import { buildPartLabels, compileNetlist } from '../simulation/netlist';
import {
  DeviceDefinition,
  PlacedPart,
  Point,
  SimulationResult,
  Wire,
} from '../types/circuit';
import {
  buildWirePath,
  getPartWorldBounds,
  getPinWorldPos,
  simplifyOrthogonalPoints,
  snapToGrid,
} from './geometry';
import { getBreadboardSupplyAnchors, parseBreadboardSize } from './breadboard';
import { getSchematicSymbol, RenderedSchematicSymbol, SchematicBounds } from './schematicSymbols';

const GRID = 10;

export interface PlacedSchematicNode {
  part: PlacedPart;
  device: DeviceDefinition;
  label: string;
  x: number;
  y: number;
  symbol: RenderedSchematicSymbol;
  bounds: SchematicBounds;
  bodyBounds: SchematicBounds;
  worldPins: Record<string, Point>;
}

export interface RoutedSchematicWire {
  wire: Wire;
  netId: string;
  points: Point[];
  d: string;
}

export interface SchematicPowerFlag {
  x: number;
  y: number;
  direction: 'up' | 'down';
  label: string;
}

export interface RoutedSchematicScene {
  nodes: PlacedSchematicNode[];
  wires: RoutedSchematicWire[];
  junctions: Point[];
  powerFlags: SchematicPowerFlag[];
}

class MinHeap<T> {
  private data: { item: T; score: number }[] = [];

  get size() {
    return this.data.length;
  }

  push(item: T, score: number) {
    this.data.push({ item, score });
    let i = this.data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent].score <= this.data[i].score) break;
      const tmp = this.data[parent];
      this.data[parent] = this.data[i];
      this.data[i] = tmp;
      i = parent;
    }
  }

  pop(): T | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last) {
      this.data[0] = last;
      let i = 0;
      const len = this.data.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < len && this.data[l].score < this.data[best].score) best = l;
        if (r < len && this.data[r].score < this.data[best].score) best = r;
        if (best === i) break;
        const tmp = this.data[i];
        this.data[i] = this.data[best];
        this.data[best] = tmp;
        i = best;
      }
    }
    return top?.item;
  }
}

function ptKey(x: number, y: number): string {
  return `${x},${y}`;
}

function edgeKey(ax: number, ay: number, bx: number, by: number): string {
  return ax < bx || (ax === bx && ay <= by)
    ? `${ax},${ay}:${bx},${by}`
    : `${bx},${by}:${ax},${ay}`;
}

function pointInBox(x: number, y: number, b: SchematicBounds, pad = 0): boolean {
  return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
}

const DIRS: readonly [number, number][] = [
  [GRID, 0],
  [0, GRID],
  [-GRID, 0],
  [0, -GRID],
];

/**
 * Compute clean, overlap-free schematic coordinates, IEEE/IEC symbol geometry,
 * obstacle-avoiding orthogonal wire paths, T-junction dots, and power flags.
 */
export function routeSchematicCircuit(
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>,
  simulationResult?: SimulationResult | null,
  isSimulating?: boolean
): RoutedSchematicScene {
  if (parts.length === 0) {
    return { nodes: [], wires: [], junctions: [], powerFlags: [] };
  }

  const partLabels = buildPartLabels(parts, deviceMap);
  const netlist = compileNetlist('Schematic', parts, wires, deviceMap);

  const connectedPinsByPart = new Map<string, Set<string>>();
  for (const w of wires) {
    if (!connectedPinsByPart.has(w.from.partId)) {
      connectedPinsByPart.set(w.from.partId, new Set());
    }
    connectedPinsByPart.get(w.from.partId)!.add(w.from.pinId);
    if (!connectedPinsByPart.has(w.to.partId)) {
      connectedPinsByPart.set(w.to.partId, new Set());
    }
    connectedPinsByPart.get(w.to.partId)!.add(w.to.pinId);
  }

  // 1) Initial schematic node positions snapped to 10px grid with clean minimum spacing
  const rawNodes = parts
    .map((part) => {
      const device = deviceMap[part.deviceId];
      if (!device) return null;
      const simOutput = simulationResult?.componentOutputs[part.id];
      const symbol = getSchematicSymbol(
        device,
        part,
        simOutput,
        isSimulating,
        connectedPinsByPart.get(part.id)
      );
      return {
        part,
        device,
        label: partLabels[part.id] ?? device.refPrefix,
        x: snapToGrid(part.x, GRID),
        y: snapToGrid(part.y, GRID),
        symbol,
      };
    })
    .filter((n): n is NonNullable<typeof n> => n !== null);

  // Relax any tight/overlapping schematic symbols so routing corridors remain open
  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    for (let i = 0; i < rawNodes.length; i++) {
      for (let j = i + 1; j < rawNodes.length; j++) {
        const a = rawNodes[i];
        const b = rawNodes[j];
        const ab = getPartWorldBounds({ x: a.x, y: a.y, rotation: a.part.rotation }, a.symbol.bounds);
        const bb = getPartWorldBounds({ x: b.x, y: b.y, rotation: b.part.rotation }, b.symbol.bounds);
        const pad = 24;
        const overlapX = Math.min(ab.maxX + pad, bb.maxX + pad) - Math.max(ab.minX - pad, bb.minX - pad);
        const overlapY = Math.min(ab.maxY + pad, bb.maxY + pad) - Math.max(ab.minY - pad, bb.minY - pad);
        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          if (overlapX <= overlapY) {
            const shift = snapToGrid(overlapX / 2 + GRID, GRID);
            if (a.x <= b.x) {
              a.x -= shift;
              b.x += shift;
            } else {
              a.x += shift;
              b.x -= shift;
            }
          } else {
            const shift = snapToGrid(overlapY / 2 + GRID, GRID);
            if (a.y <= b.y) {
              a.y -= shift;
              b.y += shift;
            } else {
              a.y += shift;
              b.y -= shift;
            }
          }
        }
      }
    }
    if (!moved) break;
  }

  // Finalize world bounds & schematic pin positions on 10px grid
  const nodes: PlacedSchematicNode[] = rawNodes.map((n) => {
    const pose = { x: n.x, y: n.y, rotation: n.part.rotation };
    const bounds = getPartWorldBounds(pose, n.symbol.bounds);
    const bodyBounds = getPartWorldBounds(pose, n.symbol.bodyBounds);
    const worldPins: Record<string, Point> = {};
    for (const [pid, lp] of Object.entries(n.symbol.pins)) {
      const wp = getPinWorldPos(pose, lp);
      worldPins[pid] = { x: snapToGrid(wp.x, GRID), y: snapToGrid(wp.y, GRID) };
    }
    return { ...n, bounds, bodyBounds, worldPins };
  });

  const nodeMap = new Map(nodes.map((n) => [n.part.id, n]));
  const bodyBoxes = nodes.map((n) => n.bodyBounds);

  // Global search bounding box
  let gMinX = Infinity;
  let gMinY = Infinity;
  let gMaxX = -Infinity;
  let gMaxY = -Infinity;
  for (const n of nodes) {
    gMinX = Math.min(gMinX, n.bounds.minX);
    gMinY = Math.min(gMinY, n.bounds.minY);
    gMaxX = Math.max(gMaxX, n.bounds.maxX);
    gMaxY = Math.max(gMaxY, n.bounds.maxY);
  }
  const margin = 120;
  const minX = snapToGrid(gMinX - margin, GRID);
  const minY = snapToGrid(gMinY - margin, GRID);
  const maxX = snapToGrid(gMaxX + margin, GRID);
  const maxY = snapToGrid(gMaxY + margin, GRID);

  // Track occupied wire edges and vertices by netId to avoid overlapping distinct wires
  const edgeNets = new Map<string, Set<string>>();
  const pointNets = new Map<string, Set<string>>();
  const routedWires: RoutedSchematicWire[] = [];

  // Identify positive supply nets vs ground/negative return nets for clean top/bottom rail bias
  const posSupplyNets = new Set<string>();
  const negSupplyNets = new Set<string>();
  for (const n of nodes) {
    if (!n.device.model.toLowerCase().includes('supply')) continue;
    if (n.device.model === 'breadboardSupply') {
      const anchors = getBreadboardSupplyAnchors(
        parseBreadboardSize(n.part.properties.size)
      );
      const pn = netlist.pinNetMap[`${n.part.id}:${anchors.topPosPinId}`];
      const bn = anchors.botPosPinId
        ? netlist.pinNetMap[`${n.part.id}:${anchors.botPosPinId}`]
        : undefined;
      const nn = netlist.pinNetMap[`${n.part.id}:${anchors.gndPinId}`];
      if (pn) posSupplyNets.add(pn);
      if (bn) posSupplyNets.add(bn);
      if (nn) negSupplyNets.add(nn);
      continue;
    }
    const pn = netlist.pinNetMap[`${n.part.id}:pos`];
    const nn = netlist.pinNetMap[`${n.part.id}:neg`];
    if (pn) posSupplyNets.add(pn);
    if (nn) negSupplyNets.add(nn);
  }

  const isBlocked = (x: number, y: number, start: Point, end: Point): boolean => {
    if (x < minX || x > maxX || y < minY || y > maxY) return true;
    if ((x === start.x && y === start.y) || (x === end.x && y === end.y)) {
      return false;
    }
    for (const box of bodyBoxes) {
      if (pointInBox(x, y, box, 7)) return true;
    }
    return false;
  };

  for (const wire of wires) {
    const fn = nodeMap.get(wire.from.partId);
    const tn = nodeMap.get(wire.to.partId);
    const p1 = fn?.worldPins[wire.from.pinId];
    const p2 = tn?.worldPins[wire.to.pinId];
    if (!p1 || !p2) continue;

    const netId =
      netlist.pinNetMap[`${wire.from.partId}:${wire.from.pinId}`] ?? wire.id;

    let poly: Point[] | null = null;

    // A* Manhattan shortest path avoiding component bodies & overlapping unrelated wires
    const heap = new MinHeap<{ x: number; y: number; dir: number }>();
    const bestCost = new Map<string, number>();
    const parent = new Map<string, string>();
    const startKey = `${p1.x},${p1.y},4`;
    bestCost.set(startKey, 0);
    heap.push({ x: p1.x, y: p1.y, dir: 4 }, (Math.abs(p2.x - p1.x) + Math.abs(p2.y - p1.y)) / GRID);

    let goalKey: string | null = null;
    let pops = 0;

    while (heap.size > 0 && pops < 4000) {
      const curr = heap.pop()!;
      pops++;
      const cKey = `${curr.x},${curr.y},${curr.dir}`;
      if (curr.x === p2.x && curr.y === p2.y) {
        goalKey = cKey;
        break;
      }
      const gCurr = bestCost.get(cKey) ?? Infinity;

      for (let d = 0; d < 4; d++) {
        // Avoid immediate 180-degree reversal
        if (curr.dir < 4 && (curr.dir + 2) % 4 === d) continue;
        const nx = curr.x + DIRS[d][0];
        const ny = curr.y + DIRS[d][1];
        if (isBlocked(nx, ny, p1, p2)) continue;

        let stepCost = 1;
        if (curr.dir < 4 && curr.dir !== d) stepCost += 3.5;
        // Standard IEEE schematic convention: positive rails favor top corridors, negative/GND favor bottom
        if (posSupplyNets.has(netId) && !negSupplyNets.has(netId)) {
          stepCost += DIRS[d][1] < 0 ? -0.05 : DIRS[d][1] > 0 ? 0.08 : 0;
        } else if (negSupplyNets.has(netId)) {
          stepCost += DIRS[d][1] > 0 ? -0.05 : DIRS[d][1] < 0 ? 0.08 : 0;
        }

        const ek = edgeKey(curr.x, curr.y, nx, ny);
        const existingEdges = edgeNets.get(ek);
        if (existingEdges) {
          stepCost += existingEdges.has(netId) && existingEdges.size === 1 ? 0.15 : 8;
        }

        const pk = ptKey(nx, ny);
        const existingPts = pointNets.get(pk);
        if (existingPts && !existingPts.has(netId)) {
          stepCost += 2.5;
        }

        const nKey = `${nx},${ny},${d}`;
        const ng = gCurr + stepCost;
        if (ng < (bestCost.get(nKey) ?? Infinity)) {
          bestCost.set(nKey, ng);
          parent.set(nKey, cKey);
          const h = (Math.abs(p2.x - nx) + Math.abs(p2.y - ny)) / GRID;
          heap.push({ x: nx, y: ny, dir: d }, ng + h * 1.05);
        }
      }
    }

    if (goalKey) {
      const rev: Point[] = [];
      let trace: string | undefined = goalKey;
      while (trace) {
        const [sx, sy] = trace.split(',');
        rev.push({ x: Number(sx), y: Number(sy) });
        trace = parent.get(trace);
      }
      rev.reverse();
      // Record occupied edges/points
      for (let i = 0; i < rev.length; i++) {
        const pk = ptKey(rev[i].x, rev[i].y);
        if (!pointNets.has(pk)) pointNets.set(pk, new Set());
        pointNets.get(pk)!.add(netId);
        if (i < rev.length - 1) {
          const ek = edgeKey(rev[i].x, rev[i].y, rev[i + 1].x, rev[i + 1].y);
          if (!edgeNets.has(ek)) edgeNets.set(ek, new Set());
          edgeNets.get(ek)!.add(netId);
        }
      }
      const simplifiedInner = simplifyOrthogonalPoints(rev.slice(1, -1), p1, p2);
      poly = [p1, ...simplifiedInner, p2];
    } else {
      const fallback = buildWirePath(p1, p2, wire.points, 'orthogonal').allPoints;
      poly = fallback;
    }

    const d = poly.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    routedWires.push({ wire, netId, points: poly, d });
  }

  // Detect T-junctions & multi-wire connection pins on same net
  const pinWireCounts = new Map<string, number>();
  for (const rw of routedWires) {
    const fk = ptKey(rw.points[0].x, rw.points[0].y);
    const lk = ptKey(rw.points[rw.points.length - 1].x, rw.points[rw.points.length - 1].y);
    pinWireCounts.set(fk, (pinWireCounts.get(fk) ?? 0) + 1);
    pinWireCounts.set(lk, (pinWireCounts.get(lk) ?? 0) + 1);
  }
  const junctionSet = new Map<string, Point>();
  for (const [k, cnt] of pinWireCounts.entries()) {
    if (cnt > 1) {
      const [x, y] = k.split(',').map(Number);
      junctionSet.set(k, { x, y });
    }
  }

  // Generate clean power/ground net flags (e.g., PS1+, PS1-) on horizontal segments
  const powerFlags: SchematicPowerFlag[] = [];
  for (const node of nodes) {
    if (!node.device.model.toLowerCase().includes('supply')) continue;
    if (node.device.model === 'breadboardSupply') continue;
    const posNet = netlist.pinNetMap[`${node.part.id}:pos`];
    const negNet = netlist.pinNetMap[`${node.part.id}:neg`];

    const pickFlagSpot = (
      netId: string | undefined,
      preferTop: boolean
    ): { x: number; y: number } | null => {
      if (!netId) return null;
      let best: { x: number; y: number; score: number } | null = null;
      for (const rw of routedWires) {
        if (rw.netId !== netId) continue;
        for (let i = 0; i < rw.points.length - 1; i++) {
          const a = rw.points[i];
          const b = rw.points[i + 1];
          if (Math.abs(a.y - b.y) < 1e-3 && Math.abs(b.x - a.x) >= 30) {
            const mx = snapToGrid((a.x + b.x) / 2, GRID / 2);
            const my = a.y;
            const flagTipY = preferTop ? my - 22 : my + 22;
            const hitsBody = bodyBoxes.some(
              (box) => pointInBox(mx, my, box, 6) || pointInBox(mx, flagTipY, box, 6)
            );
            if (hitsBody) continue;
            const score = preferTop ? -my : my;
            if (!best || score > best.score) {
              best = { x: mx, y: my, score };
            }
          }
        }
      }
      if (best) return { x: best.x, y: best.y };
      const pinPt = preferTop ? node.worldPins.pos : node.worldPins.neg;
      return pinPt ? { x: pinPt.x, y: pinPt.y } : null;
    };

    const posSpot = pickFlagSpot(posNet, true);
    if (posSpot) {
      powerFlags.push({
        x: posSpot.x,
        y: posSpot.y,
        direction: 'up',
        label: `${node.label}+`,
      });
      junctionSet.set(ptKey(posSpot.x, posSpot.y), posSpot);
    }

    const negSpot = pickFlagSpot(negNet, false);
    if (negSpot) {
      powerFlags.push({
        x: negSpot.x,
        y: negSpot.y,
        direction: 'down',
        label: `${node.label}-`,
      });
      junctionSet.set(ptKey(negSpot.x, negSpot.y), negSpot);
    }
  }

  return {
    nodes,
    wires: routedWires,
    junctions: Array.from(junctionSet.values()),
    powerFlags,
  };
}
