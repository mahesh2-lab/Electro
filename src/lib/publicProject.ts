import registry from "../../devices.json";
import type { DevicesRegistryFile, PlacedPart, PropertyValue, SavedProject } from "../types/circuit";

const devices = new Map((registry as unknown as DevicesRegistryFile).devices.map((device) => [device.id, device]));

/** Public circuits expose only known electrical settings, never arbitrary strings,
 * source code, firmware, labels, notes, network configuration or credentials. */
export function publicProjectParts(parts: PlacedPart[]): PlacedPart[] {
  return parts.map(({ id, deviceId, x, y, rotation, properties }) => {
    const safe: Record<string, PropertyValue> = {};
    for (const definition of devices.get(deviceId)?.properties ?? []) {
      const key = definition.id;
      if (definition.inputType === "password" || /^(wifi|network)/i.test(key)) continue;
      const value = properties[key];
      if (
        (definition.type === "number" && typeof value === "number" && Number.isFinite(value)) ||
        (definition.type === "boolean" && typeof value === "boolean") ||
        (definition.type === "select" && typeof value === "string" &&
          definition.options?.some((option) => option.value === value)) ||
        (key === "address" && typeof value === "string" && /^(?:0x[0-9a-f]{1,2}|[0-9]{1,3})$/i.test(value))
      ) safe[key] = value;
    }
    return { id, deviceId, x, y, rotation, properties: safe };
  });
}

export function publicProjectScene(project: Pick<SavedProject, "parts" | "wires" | "viewport">) {
  return {
    parts: publicProjectParts(project.parts),
    wires: project.wires.map((wire) => ({ ...wire, color: /^#[0-9a-f]{3,8}$/i.test(wire.color) ? wire.color : "#16a34a" })),
    notes: [] as SavedProject["notes"],
    viewport: project.viewport ?? { panX: 0, panY: 0, zoom: 1 },
  };
}
