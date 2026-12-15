import { triggerBlobDownload } from "./dom";
import {
  PlacedPart,
  Point,
  PropertyValue,
  SavedProject,
  StickyNote,
  ViewportState,
  Wire,
  WireEndpoint,
  WireStyle,
} from "../types/circuit";

const VALID_WIRE_STYLES = new Set<WireStyle>([
  "orthogonal",
  "straight",
  "curved",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanProperties(raw: unknown): Record<string, PropertyValue> {
  const clean: Record<string, PropertyValue> = {};
  if (!isPlainObject(raw)) return clean;
  for (const [k, v] of Object.entries(raw)) {
    if (
      typeof v === "string" ||
      typeof v === "boolean" ||
      (typeof v === "number" && Number.isFinite(v))
    ) {
      clean[k] = v;
    }
  }
  return clean;
}

export function sanitizePlacedPart(part: PlacedPart): PlacedPart {
  const cleanName =
    typeof part.name === "string" && part.name.trim()
      ? part.name.trim()
      : undefined;
  return {
    id: part.id,
    deviceId: part.deviceId,
    ...(cleanName ? { name: cleanName } : {}),
    x: part.x,
    y: part.y,
    rotation: part.rotation,
    properties: cleanProperties(part.properties),
  };
}

function validatePlacedPart(raw: unknown): PlacedPart | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id.trim()) return null;
  if (typeof raw.deviceId !== "string" || !raw.deviceId.trim()) return null;
  if (typeof raw.x !== "number" || !Number.isFinite(raw.x)) return null;
  if (typeof raw.y !== "number" || !Number.isFinite(raw.y)) return null;
  if (typeof raw.rotation !== "number" || !Number.isFinite(raw.rotation))
    return null;
  if (raw.properties !== undefined && !isPlainObject(raw.properties)) return null;

  return sanitizePlacedPart({
    id: raw.id,
    deviceId: raw.deviceId,
    name: typeof raw.name === "string" ? raw.name : undefined,
    x: raw.x,
    y: raw.y,
    rotation: raw.rotation,
    properties: (raw.properties ?? {}) as Record<string, PropertyValue>,
  });
}

function validateWireEndpoint(raw: unknown): WireEndpoint | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.partId !== "string" || !raw.partId.trim()) return null;
  if (typeof raw.pinId !== "string" || !raw.pinId.trim()) return null;
  return { partId: raw.partId, pinId: raw.pinId };
}

function validatePoint(raw: unknown): Point | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.x !== "number" || !Number.isFinite(raw.x)) return null;
  if (typeof raw.y !== "number" || !Number.isFinite(raw.y)) return null;
  return { x: raw.x, y: raw.y };
}

function validateWire(raw: unknown): Wire | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id.trim()) return null;
  const from = validateWireEndpoint(raw.from);
  const to = validateWireEndpoint(raw.to);
  if (!from || !to) return null;

  const points: Point[] = [];
  if (raw.points !== undefined) {
    if (!Array.isArray(raw.points)) return null;
    for (const pt of raw.points) {
      const validPt = validatePoint(pt);
      if (!validPt) return null;
      points.push(validPt);
    }
  }

  const color =
    typeof raw.color === "string" && raw.color.trim() ? raw.color : "#16a34a";
  const style: WireStyle =
    typeof raw.style === "string" &&
    VALID_WIRE_STYLES.has(raw.style as WireStyle)
      ? (raw.style as WireStyle)
      : "orthogonal";

  return { id: raw.id, from, to, points, color, style };
}

export function serializeProject(params: {
  name: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
  viewport?: ViewportState;
}): SavedProject {
  return {
    version: 1,
    name: params.name,
    updatedAt: new Date().toISOString(),
    parts: params.parts.map(sanitizePlacedPart),
    wires: params.wires,
    notes: params.notes,
    viewport: params.viewport,
  };
}

export function validateProjectJson(raw: unknown): SavedProject | null {
  if (!isPlainObject(raw)) return null;
  if (!Array.isArray(raw.parts) || !Array.isArray(raw.wires)) return null;

  const parts: PlacedPart[] = [];
  for (const item of raw.parts) {
    const valid = validatePlacedPart(item);
    if (!valid) return null;
    parts.push(valid);
  }

  const wires: Wire[] = [];
  for (const item of raw.wires) {
    const valid = validateWire(item);
    if (!valid) return null;
    wires.push(valid);
  }

  return {
    version: 1,
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name
        : "Imported Circuit",
    updatedAt:
      typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : new Date().toISOString(),
    parts,
    wires,
    notes: Array.isArray(raw.notes) ? (raw.notes as StickyNote[]) : [],
    viewport:
      raw.viewport && typeof raw.viewport === "object"
        ? (raw.viewport as ViewportState)
        : undefined,
  };
}

export interface PersistedProject extends SavedProject {
  id: string;
}

export const DEFAULT_PROJECT_NAME = "Untitled Circuit";

export function hasProjectContentOrCustomName(project: {
  name: string;
  parts: readonly unknown[];
  wires: readonly unknown[];
  notes: readonly unknown[];
}): boolean {
  const trimmedName = project.name.trim();
  const hasCustomName =
    trimmedName.length > 0 && trimmedName !== DEFAULT_PROJECT_NAME;
  const hasContent =
    project.parts.length > 0 ||
    project.wires.length > 0 ||
    project.notes.length > 0;
  return hasCustomName || hasContent;
}

export async function saveProjectToDb(
  project: SavedProject,
  projectId?: string,
): Promise<string | null> {
  if (!projectId && !hasProjectContentOrCustomName(project)) {
    return null;
  }
  try {
    const url = projectId
      ? `/api/projects/${encodeURIComponent(projectId)}`
      : "/api/projects";
    const res = await fetch(url, {
      method: projectId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(project),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      console.error(
        "Failed to save project to database:",
        body?.error ?? `${res.status} ${res.statusText}`.trim()
      );
      return null;
    }
    const body: unknown = await res.json().catch(() => null);
    if (
      !isPlainObject(body) ||
      !isPlainObject(body.project) ||
      typeof body.project.id !== "string"
    ) {
      console.error("Project save succeeded without returning a project id.");
      return null;
    }
    return body.project.id;
  } catch (err) {
    console.error("Failed to save project to database:", err);
    return null;
  }
}

export async function loadProjectFromDb(
  projectId?: string,
): Promise<PersistedProject | null> {
  try {
    const url = projectId
      ? `/api/projects?projectId=${encodeURIComponent(projectId)}`
      : "/api/projects";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      console.error(
        "Failed to load project from database:",
        body?.error ?? `${res.status} ${res.statusText}`.trim()
      );
      return null;
    }
    const data: unknown = await res.json();
    if (!isPlainObject(data) || !("project" in data) || data.project === null) {
      return null;
    }
    if (!isPlainObject(data.project) || typeof data.project.id !== "string") {
      console.error("Database returned a project without an id.");
      return null;
    }
    const project = validateProjectJson(data.project);
    if (!project) {
      console.error("Database returned an invalid project payload.");
      return null;
    }
    return { ...project, id: data.project.id };
  } catch (err) {
    console.error("Failed to load project from database:", err);
    return null;
  }
}

export function formatSavedTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function downloadProjectJson(project: SavedProject): void {
  const json = JSON.stringify(project, null, 2);
  const filename = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "circuit"}.json`;
  triggerBlobDownload(new Blob([json], { type: "application/json" }), filename);
}
