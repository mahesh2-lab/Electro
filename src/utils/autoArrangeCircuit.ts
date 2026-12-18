import { directContactGroups } from '../simulation/netlist';
import { renderDeviceArt } from '../art/artRegistry';
import type { DeviceDefinition, PlacedPart, Wire } from '../types/circuit';
import { getPartWorldBounds, snapToGrid } from './geometry';

const COLUMN_GAP = 180;
const ROW_GAP = 140;
const CATEGORY_ORDER = [
  'Power',
  'Microcontrollers',
  'Prototyping',
  'Input',
  'Analog Sensors',
  'Digital Sensors',
  'Output',
  'Basic',
  'Logic',
  'Instruments',
];

interface PartLayout {
  part: PlacedPart;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  category: string;
  name: string;
}

/** Arrange connected parts in left-to-right layers and reset wires to clean orthogonal routes. */
export function autoArrangeCircuit(
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>,
): { parts: PlacedPart[]; wires: Wire[] } {
  if (parts.length < 2) {
    return { parts, wires: wires.map((wire) => ({ ...wire, points: [], style: 'orthogonal' })) };
  }

  // Move touching components as one rigid assembly, without adding wires.
  const groupId = directContactGroups(parts, deviceMap);
  const groups = new Map<string, PlacedPart[]>();
  for (const part of parts) {
    if (!deviceMap[part.deviceId]) continue;
    const id = groupId.get(part.id)!;
    const group = groups.get(id);
    if (group) group.push(part);
    else groups.set(id, [part]);
  }
  const partLayouts = Array.from(groups, ([id, members]) => {
    const part = members.find(member => member.id === id)!;
    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const member of members) {
      const device = deviceMap[member.deviceId];
      const local = renderDeviceArt(device.art, { device, part: member }).bounds;
      const box = getPartWorldBounds(member, local);
      bounds.minX = Math.min(bounds.minX, box.minX - part.x);
      bounds.minY = Math.min(bounds.minY, box.minY - part.y);
      bounds.maxX = Math.max(bounds.maxX, box.maxX - part.x);
      bounds.maxY = Math.max(bounds.maxY, box.maxY - part.y);
    }
    const device = deviceMap[part.deviceId];
    return {
      part, bounds,
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY,
      centerX: (bounds.minX + bounds.maxX) / 2,
      centerY: (bounds.minY + bounds.maxY) / 2,
      category: device.category, name: device.name,
    };
  });
  const links = new Map(partLayouts.map(({ part }) => [part.id, new Set<string>()]));
  for (const wire of wires) {
    const from = groupId.get(wire.from.partId);
    const to = groupId.get(wire.to.partId);
    if (!from || !to || from === to) continue;
    links.get(from)?.add(to);
    links.get(to)?.add(from);
  }

  const roots = partLayouts
    .filter(({ part, category, name }) =>
      category === 'Microcontrollers' || /microcontroller|arduino|raspberry|pico/i.test(`${part.deviceId} ${name}`),
    )
    .sort((a, b) => a.part.x - b.part.x || a.part.y - b.part.y);
  const distance = new Map<string, number>();
  const queue: string[] = [];
  for (const root of roots) {
    if (distance.has(root.part.id)) continue;
    distance.set(root.part.id, 0);
    queue.push(root.part.id);
  }
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const nextDistance = (distance.get(id) ?? 0) + 1;
    for (const neighbor of links.get(id) ?? []) {
      if (distance.has(neighbor)) continue;
      distance.set(neighbor, nextDistance);
      queue.push(neighbor);
    }
  }

  const connectedDepth = Math.max(0, ...distance.values());
  const layers = new Map<number, PartLayout[]>();
  for (const layout of partLayouts) {
    const layer = distance.get(layout.part.id) ?? (roots.length ? Math.max(1, connectedDepth) : 0);
    if (!layers.has(layer)) layers.set(layer, []);
    layers.get(layer)!.push(layout);
  }

  const orderedLayers = [...layers.entries()].sort(([a], [b]) => a - b);
  for (const [, items] of orderedLayers) {
    items.sort((a, b) => {
      const categoryDelta = (CATEGORY_ORDER.indexOf(a.category) < 0 ? 99 : CATEGORY_ORDER.indexOf(a.category)) -
        (CATEGORY_ORDER.indexOf(b.category) < 0 ? 99 : CATEGORY_ORDER.indexOf(b.category));
      return categoryDelta || a.name.localeCompare(b.name) || a.part.id.localeCompare(b.part.id);
    });
  }

  const columnWidths = orderedLayers.map(([, items]) => Math.max(...items.map((item) => item.width)));
  const totalWidth = columnWidths.reduce((sum, width) => sum + width, 0) + COLUMN_GAP * (columnWidths.length - 1);
  const originalCenterX = partLayouts.reduce((sum, item) => sum + item.part.x + item.centerX, 0) / partLayouts.length;
  const originalCenterY = partLayouts.reduce((sum, item) => sum + item.part.y + item.centerY, 0) / partLayouts.length;
  let cursorX = originalCenterX - totalWidth / 2;
  const moves = new Map<string, { x: number; y: number }>();

  orderedLayers.forEach(([, items], columnIndex) => {
    const columnWidth = columnWidths[columnIndex];
    const totalHeight = items.reduce((sum, item) => sum + item.height, 0) + ROW_GAP * (items.length - 1);
    let cursorY = originalCenterY - totalHeight / 2;
    for (const item of items) {
      const targetCenterX = cursorX + columnWidth / 2;
      const targetCenterY = cursorY + item.height / 2;
      moves.set(item.part.id, {
        x: snapToGrid(targetCenterX - item.centerX) - item.part.x,
        y: snapToGrid(targetCenterY - item.centerY) - item.part.y,
      });
      cursorY += item.height + ROW_GAP;
    }
    cursorX += columnWidth + COLUMN_GAP;
  });

  return {
    parts: parts.map((part) => {
      const move = moves.get(groupId.get(part.id)!);
      return move ? { ...part, x: part.x + move.x, y: part.y + move.y } : part;
    }),
    wires: wires.map((wire) => ({ ...wire, points: [], style: 'orthogonal' })),
  };
}
