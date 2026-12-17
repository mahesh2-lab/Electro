import type { DeviceDefinition, PlacedPart, Wire } from '../types/circuit';
import { getDevicePins } from '../registry/deviceLoader';
import { SIMULATION_MODELS } from './models';
import { getPinWorldPos } from '../utils/geometry';
import { BRAND_NAME } from '../lib/brand';

export interface CompiledNetlist {
  /** Map from `${partId}:${pinId}` to canonical net name ('0', 'N1', ...) */
  pinNetMap: Record<string, string>;
  /** All unique non-ground net IDs in deterministic order */
  nonGroundNets: string[];
  /** Human-readable SPICE-style netlist */
  netlistText: string;
}

class UnionFind {
  private parent = new Map<string, string>();

  add(x: string) {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

export function pinKey(partId: string, pinId: string): string {
  return `${partId}:${pinId}`;
}

export function buildPartLabels(
  parts: PlacedPart[],
  deviceMap: Record<string, DeviceDefinition>
): Record<string, string> {
  const counters: Record<string, number> = {};
  const labels: Record<string, string> = {};
  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) {
      labels[part.id] = part.id;
      continue;
    }
    const next = (counters[def.refPrefix] ?? 0) + 1;
    counters[def.refPrefix] = next;
    labels[part.id] = part.name?.trim() || `${def.refPrefix}${next}`;
  }
  return labels;
}

interface Terminal {
  part: PlacedPart;
  key: string;
}

function visitContacts(
  parts: PlacedPart[],
  deviceMap: Record<string, DeviceDefinition>,
  join: (a: Terminal, b: Terminal) => void
) {
  const positions = new Map<string, Terminal[]>();
  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    for (const pin of getDevicePins(def, part)) {
      const { x, y } = getPinWorldPos(part, pin);
      const position = `${x},${y}`;
      const terminal = { part, key: pinKey(part.id, pin.id) };
      const group = positions.get(position);
      if (group) group.push(terminal);
      else positions.set(position, [terminal]);
    }
  }
  for (const group of positions.values()) {
    if (group.length < 2) continue;
    const first = group[0];
    // Stacked bodies alone aren't a joint. A distinct body touching the
    // terminal connects every lead there, regardless of insertion order.
    if (!group.some(({ part }) => part.x !== first.part.x || part.y !== first.part.y)) continue;
    for (let i = 1; i < group.length; i++) join(first, group[i]);
  }
}

export function directContactGroups(parts: PlacedPart[], deviceMap: Record<string, DeviceDefinition>) {
  const groups = new UnionFind();
  visitContacts(parts, deviceMap, (a, b) => groups.union(a.part.id, b.part.id));
  return new Map(parts.map(part => [part.id, groups.find(part.id)]));
}

export function compileNetlist(
  projectName: string,
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>
): CompiledNetlist {
  const uf = new UnionFind();
  visitContacts(parts, deviceMap, (a, b) => uf.union(a.key, b.key));

  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    const model = SIMULATION_MODELS[def.model];
    const shorts = model?.getInternalShorts?.(part);
    if (shorts) {
      for (const [pA, pB] of shorts) {
        uf.union(pinKey(part.id, pA), pinKey(part.id, pB));
      }
    }
  }

  for (const wire of wires) {
    uf.union(
      pinKey(wire.from.partId, wire.from.pinId),
      pinKey(wire.to.partId, wire.to.pinId)
    );
  }

  // Choose ground reference from SIMULATION_MODELS[device.model].groundPriority
  let bestPriority = Infinity;
  let groundRoot: string | null = null;
  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    const model = SIMULATION_MODELS[def.model];
    if (!model) continue;
    const priority = model.groundPriority;
    const gndPinId = model.getGroundPinId?.(part);
    if (priority !== undefined && gndPinId && priority < bestPriority) {
      bestPriority = priority;
      groundRoot = uf.find(pinKey(part.id, gndPinId));
    }
  }

  const rootToNet = new Map<string, string>();
  if (groundRoot) {
    rootToNet.set(groundRoot, '0');
  }

  const nonGroundNets: string[] = [];
  let netCounter = 1;
  const pinNetMap: Record<string, string> = {};

  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    for (const pin of getDevicePins(def, part)) {
      const k = pinKey(part.id, pin.id);
      const root = uf.find(k);
      let net = rootToNet.get(root);
      if (!net) {
        net = `N${netCounter++}`;
        rootToNet.set(root, net);
        nonGroundNets.push(net);
      }
      pinNetMap[k] = net;
    }
  }

  const labels = buildPartLabels(parts, deviceMap);
  const lines: string[] = [
    `* ${BRAND_NAME} Netlist: ${projectName}`,
    `* Parts: ${parts.length}, Wires: ${wires.length}, Nodes: ${nonGroundNets.length + (groundRoot ? 1 : 0)}`,
    '',
  ];

  for (const part of parts) {
    const def = deviceMap[part.deviceId];
    if (!def) continue;
    const partPins = getDevicePins(def, part);
    if (partPins.length > 20) continue;
    const pinNets = partPins.map((p) => `${p.name}=${pinNetMap[pinKey(part.id, p.id)]}`);
    const propStr = Object.entries(part.properties)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ');
    lines.push(`${labels[part.id]} (${def.name}) ${pinNets.join(' ')}${propStr ? ' ; ' + propStr : ''}`);
  }

  return {
    pinNetMap,
    nonGroundNets,
    netlistText: lines.join('\n'),
  };
}
