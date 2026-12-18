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

const MAX_PROJECT_PARTS = 500;
const MAX_PROJECT_WIRES = 1000;
const MAX_PROJECT_NOTES = 200;
const MAX_WIRE_POINTS = 100;
const MAX_COORDINATE = 1_000_000;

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
  if (typeof raw.id !== "string" || !raw.id.trim() || raw.id.length > 100) return null;
  if (typeof raw.deviceId !== "string" || !raw.deviceId.trim() || raw.deviceId.length > 100) return null;
  if (typeof raw.x !== "number" || !Number.isFinite(raw.x)) return null;
  if (typeof raw.y !== "number" || !Number.isFinite(raw.y)) return null;
  if (Math.abs(raw.x) > MAX_COORDINATE || Math.abs(raw.y) > MAX_COORDINATE) return null;
  if (typeof raw.rotation !== "number" || !Number.isFinite(raw.rotation))
    return null;
  if (raw.properties !== undefined && !isPlainObject(raw.properties)) return null;
  if (raw.properties && Object.keys(raw.properties).length > 100) return null;
  if (typeof raw.name === "string" && raw.name.length > 120) return null;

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
  if (typeof raw.partId !== "string" || !raw.partId.trim() || raw.partId.length > 100) return null;
  if (typeof raw.pinId !== "string" || !raw.pinId.trim() || raw.pinId.length > 100) return null;
  return { partId: raw.partId, pinId: raw.pinId };
}

function validatePoint(raw: unknown): Point | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.x !== "number" || !Number.isFinite(raw.x)) return null;
  if (typeof raw.y !== "number" || !Number.isFinite(raw.y)) return null;
  if (Math.abs(raw.x) > MAX_COORDINATE || Math.abs(raw.y) > MAX_COORDINATE) return null;
  return { x: raw.x, y: raw.y };
}

function validateWire(raw: unknown): Wire | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id.trim() || raw.id.length > 100) return null;
  const from = validateWireEndpoint(raw.from);
  const to = validateWireEndpoint(raw.to);
  if (!from || !to) return null;

  const points: Point[] = [];
  if (raw.points !== undefined) {
    if (!Array.isArray(raw.points) || raw.points.length > MAX_WIRE_POINTS) return null;
    for (const pt of raw.points) {
      const validPt = validatePoint(pt);
      if (!validPt) return null;
      points.push(validPt);
    }
  }

  const color =
    typeof raw.color === "string" && raw.color.trim() && raw.color.length <= 32
      ? raw.color
      : "#16a34a";
  const style: WireStyle =
    typeof raw.style === "string" &&
    VALID_WIRE_STYLES.has(raw.style as WireStyle)
      ? (raw.style as WireStyle)
      : "orthogonal";

  return { id: raw.id, from, to, points, color, style };
}

function validateStickyNote(raw: unknown): StickyNote | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== "string" || !raw.id.trim() || raw.id.length > 100) return null;
  if (typeof raw.text !== "string" || raw.text.length > 2000) return null;
  if (typeof raw.color !== "string" || raw.color.length > 32) return null;
  for (const key of ["x", "y", "width", "height"] as const) {
    if (typeof raw[key] !== "number" || !Number.isFinite(raw[key])) return null;
  }
  if (
    Math.abs(raw.x as number) > MAX_COORDINATE ||
    Math.abs(raw.y as number) > MAX_COORDINATE ||
    (raw.width as number) <= 0 || (raw.width as number) > 4000 ||
    (raw.height as number) <= 0 || (raw.height as number) > 4000
  ) return null;
  return raw as unknown as StickyNote;
}

function validateViewport(raw: unknown): ViewportState | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (!isPlainObject(raw)) return null;
  const { panX, panY, zoom } = raw;
  if (
    typeof panX !== "number" || !Number.isFinite(panX) || Math.abs(panX) > 10_000_000 ||
    typeof panY !== "number" || !Number.isFinite(panY) || Math.abs(panY) > 10_000_000 ||
    typeof zoom !== "number" || !Number.isFinite(zoom) || zoom < 0.01 || zoom > 10
  ) return null;
  return { panX, panY, zoom };
}

export const MAX_PROJECT_NAME_LENGTH = 120;

export function limitProjectName(name: string) {
  // Avoid splitting a surrogate pair when a generated prefix pushes the name over the limit.
  return name.trim().slice(0, MAX_PROJECT_NAME_LENGTH).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
}

export class InvalidProjectError extends Error {}

export const MAX_PROJECT_REQUEST_BYTES = 1_000_000;

export function projectPartForStorage(part: PlacedPart): PlacedPart {
  const clean = sanitizePlacedPart(part);
  delete clean.properties.compiledArtifact;
  delete clean.properties.compiledHex;
  delete clean.properties.compiledHash;
  return clean;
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
    parts: params.parts.map(projectPartForStorage),
    wires: params.wires,
    notes: params.notes,
    viewport: params.viewport,
  };
}

export function validateProjectJson(raw: unknown): SavedProject | null {
  if (!isPlainObject(raw)) return null;
  if (!Array.isArray(raw.parts) || !Array.isArray(raw.wires)) return null;
  if (
    raw.parts.length > MAX_PROJECT_PARTS ||
    raw.wires.length > MAX_PROJECT_WIRES ||
    (raw.notes !== undefined && (!Array.isArray(raw.notes) || raw.notes.length > MAX_PROJECT_NOTES))
  ) return null;
  if (typeof raw.name === "string" && raw.name.length > MAX_PROJECT_NAME_LENGTH) return null;
  if (typeof raw.updatedAt === "string" && raw.updatedAt.length > 64) return null;

  const parts: PlacedPart[] = [];
  for (const item of raw.parts) {
    const valid = validatePlacedPart(item);
    if (!valid) return null;
    parts.push(valid);
  }

  const ids = new Set(parts.map(part => part.id));
  if (ids.size !== parts.length) return null;
  const partIds = new Set(ids);
  const wires: Wire[] = [];
  for (const item of raw.wires) {
    const valid = validateWire(item);
    if (!valid || ids.has(valid.id) ||
        !partIds.has(valid.from.partId) || !partIds.has(valid.to.partId)) return null;
    ids.add(valid.id);
    wires.push(valid);
  }

  const notes: StickyNote[] = [];
  for (const item of (raw.notes ?? []) as unknown[]) {
    const valid = validateStickyNote(item);
    if (!valid || ids.has(valid.id)) return null;
    ids.add(valid.id);
    notes.push(valid);
  }
  const viewport = validateViewport(raw.viewport);
  if (viewport === null) return null;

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
    notes,
    viewport,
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
    const json = JSON.stringify(project);
    const res = await fetch(url, {
      method: projectId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      keepalive: new Blob([json]).size <= 60_000,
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
  const url = projectId
    ? `/api/projects?projectId=${encodeURIComponent(projectId)}`
    : "/api/projects?active=1";
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load this project.");
  const data: unknown = await res.json();
  if (isPlainObject(data) && data.project === null && !projectId) return null;
  if (!isPlainObject(data) || !isPlainObject(data.project) ||
      typeof data.project.id !== "string" || !data.project.id ||
      (projectId && data.project.id !== projectId)) {
    throw new Error("Project not found or unavailable.");
  }
  const project = validateProjectJson(data.project);
  if (!project) throw new Error("The saved project is invalid.");
  return { ...project, id: data.project.id };
}

// Each editor session owns its queue, so late responses cannot change another project's ID.
export function createProjectSaver(initialId: string | null) {
  let id = initialId;
  let pending: SavedProject | undefined;
  let running: Promise<string | null> | undefined;

  async function drain(): Promise<string | null> {
    try {
      while (pending) {
        const snapshot = pending;
        pending = undefined;
        const saved = await saveProjectToDb(snapshot, id ?? undefined);
        if (!saved) return null;
        id = saved;
      }
      return id;
    } finally {
      running = undefined;
    }
  }

  return (project: SavedProject) => {
    pending = project;
    return running ??= drain();
  };
}

export function formatSavedTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function downloadProjectJson(project: SavedProject): void {
  const json = JSON.stringify(project, null, 2);
  const filename = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "circuit"}.json`;
  triggerBlobDownload(new Blob([json], { type: "application/json" }), filename);
}
