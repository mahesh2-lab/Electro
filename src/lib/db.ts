import "server-only";
import { BRAND_NAME } from "./brand";
import { catalogDevices } from "./catalog";
import { publicProjectScene } from "./publicProject";
import { canPublishWithLicense, isProjectLicense, type ProjectLicense } from "./projectLicensing";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { type Device, Prisma, PrismaClient } from "@prisma/client";
import { getDevicePins, validateDevicesRegistry } from "../registry/deviceLoader";
import { InvalidProjectError, limitProjectName, MAX_PROJECT_NAME_LENGTH, projectPartForStorage, validateProjectJson } from "../utils/storage";
import { WIRE_JUNCTION_DEVICE, WIRE_JUNCTION_DEVICE_ID } from "../utils/wireJunction";
import type {
  DeviceDefinition,
  PlacedPart,
  SavedProject,
  StickyNote,
  ViewportState,
  Wire,
} from "../types/circuit";

const globalForDb = globalThis as typeof globalThis & {
  __cirkitPrisma?: PrismaClient;
};

export const prisma =
  globalForDb.__cirkitPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__cirkitPrisma = prisma;
}

function toJsonInput(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

// Keep legacy property arrays readable without changing the database schema.
function deviceProperties(properties: unknown, customSvg?: string) {
  return toJsonInput(customSvg ? { properties, customSvg } : properties);
}

function readDeviceProperties(raw: Prisma.JsonValue) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return { properties: raw.properties, customSvg: raw.customSvg };
  }
  return { properties: raw };
}

let lastSyncedBuiltInIds: string | null = null;

async function syncMissingBuiltInDevices(): Promise<void> {
  const seedPath = path.resolve(process.cwd(), "devices.json");
  const raw = await fs.readFile(seedPath, "utf-8");
  const validated = validateDevicesRegistry(JSON.parse(raw));
  const builtInIds = validated.devices.map((device) => device.id).sort();
  const esp32Seed = validated.devices.find(
    (device) => device.id === "esp32-devkit-v1"
  );
  const esp32PinSignature = esp32Seed?.pins
    .map((pin) => `${pin.id}:${pin.x},${pin.y}`)
    .join(";");
  const esp32PropertySignature = JSON.stringify(esp32Seed?.properties ?? []);
  const signature = `${builtInIds.join("\0")}\0${esp32PinSignature ?? ""}\0${esp32PropertySignature}`;
  if (signature === lastSyncedBuiltInIds) return;

  const existing = await prisma.device.findMany({
    select: { id: true },
  });

  if (existing.length === 0) {
    await replaceDevicesInDb(validated.devices);
    lastSyncedBuiltInIds = signature;
    return;
  }

  const existingIds = new Set(existing.map((d) => d.id));
  const missingBuiltIns = validated.devices
    .map((device, sortOrder) => ({ device, sortOrder }))
    .filter(({ device }) => !existingIds.has(device.id));

  if (missingBuiltIns.length > 0) {
    await prisma.device.createMany({
      data: missingBuiltIns.map(({ device, sortOrder }) => ({
        id: device.id,
        name: device.name,
        category: device.category,
        refPrefix: device.refPrefix,
        model: device.model,
        art: device.art,
        pins: toJsonInput(device.pins),
        properties: deviceProperties(device.properties, device.customSvg),
        sortOrder,
      })),
      skipDuplicates: true,
    });
  }

  // Upgrade the original 30-pin ESP32 catalog row to the SVG-matched 38-pin
  // definition. Keep its existing properties so user preferences survive.
  if (esp32Seed?.pins.length === 38) {
    const storedEsp32 = await prisma.device.findUnique({
      where: { id: "esp32-devkit-v1" },
      select: { name: true, pins: true, properties: true },
    });
    const stored = readDeviceProperties(storedEsp32?.properties ?? []);
    const storedProperties = Array.isArray(stored.properties) ? stored.properties : [];
    const storedPropertyIds = new Set(
      storedProperties.flatMap((property) =>
        property && typeof property === "object" && !Array.isArray(property) &&
        "id" in property && typeof property.id === "string"
          ? [property.id]
          : []
      )
    );
    const addedWifiProperties = esp32Seed.properties.filter(
      (property) => !storedPropertyIds.has(property.id)
    );
    if (addedWifiProperties.length > 0) {
      await prisma.device.update({
        where: { id: "esp32-devkit-v1" },
        data: {
          properties: deviceProperties([...storedProperties, ...addedWifiProperties],
            typeof stored.customSvg === "string" ? stored.customSvg : undefined),
        },
      });
    }
    if (
      storedEsp32 &&
      Array.isArray(storedEsp32.pins) &&
      storedEsp32.pins.length === 30
    ) {
      await prisma.device.update({
        where: { id: "esp32-devkit-v1" },
        data: {
          name: esp32Seed.name,
          pins: toJsonInput(esp32Seed.pins),
        },
      });
    }
  }

  lastSyncedBuiltInIds = signature;
}

export async function listDevicesFromDb(): Promise<DeviceDefinition[]> {
  await syncMissingBuiltInDevices();
  const rows = await prisma.device.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return decodeDevices(rows);
}

function decodeDevices(rows: Device[]) {
  return validateDevicesRegistry({
    version: 1,
    devices: rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      refPrefix: row.refPrefix,
      model: row.model,
      art: row.art,
      pins: row.pins,
      ...readDeviceProperties(row.properties),
    })),
  }).devices;
}

export async function validProjectPins(project: SavedProject) {
  if (!project.wires.length) return true;
  const ids = [...new Set(project.parts.map(part => part.deviceId))];
  const rows = await prisma.device.findMany({ where: { id: { in: ids } } });
  const devices = new Map(catalogDevices(decodeDevices(rows)).map(device => [device.id, device]));
  devices.set(WIRE_JUNCTION_DEVICE_ID, WIRE_JUNCTION_DEVICE);
  const parts = new Map(project.parts.map(part => [part.id, part]));
  const pins = new Map<string, Set<string>>();
  function exists(endpoint: Wire["from"]) {
    const part = parts.get(endpoint.partId);
    const device = part && devices.get(part.deviceId);
    if (!part || !device) return false;
    let ids = pins.get(part.id);
    if (!ids) {
      ids = new Set(getDevicePins(device, part).map(pin => pin.id));
      pins.set(part.id, ids);
    }
    return ids.has(endpoint.pinId);
  }
  return project.wires.every(wire => exists(wire.from) && exists(wire.to));
}

export async function replaceDevicesInDb(
  devices: DeviceDefinition[]
): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    await transaction.device.deleteMany();
    await transaction.device.createMany({
      data: devices.map((device, sortOrder) => ({
        id: device.id,
        name: device.name,
        category: device.category,
        refPrefix: device.refPrefix,
        model: device.model,
        art: device.art,
        pins: toJsonInput(device.pins),
        properties: deviceProperties(device.properties, device.customSvg),
        sortOrder,
      })),
    });
  });
}

export { PROJECT_LICENSES, type ProjectLicense } from "./projectLicensing";

function normalizeProjectLicense(value?: string): ProjectLicense {
  return isProjectLicense(value)
    ? value
    : "ALL_RIGHTS_RESERVED";
}

export interface DbProjectRecord {
  id: string;
  userId: string | null;
  name: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
  viewport: ViewportState;
  visibility: "PRIVATE" | "PUBLIC";
  publishedAt: string | null;
  license: ProjectLicense;
  forkedFromId: string | null;
  forkedFromOwnerName: string | null;
  moderatedAt: string | null;
  updatedAt: string;
}

export interface PublicDbProjectRecord extends Omit<DbProjectRecord, "userId" | "moderatedAt"> {
  ownerName: string;
}

export interface PublicProjectSummary {
  id: string;
  name: string;
  ownerName: string;
  updatedAt: string;
  parts: SavedProject["parts"];
  wires: SavedProject["wires"];
  notes: SavedProject["notes"];
  viewport?: SavedProject["viewport"];
}

function rowToProject(row: {
  id: string;
  userId: string | null;
  name: string;
  parts: Prisma.JsonValue;
  wires: Prisma.JsonValue;
  notes: Prisma.JsonValue;
  viewport: Prisma.JsonValue;
  visibility?: string;
  publishedAt?: Date | null;
  license?: string;
  forkedFromId?: string | null;
  forkedFromOwnerName?: string | null;
  moderatedAt?: Date | null;
  updatedAt: Date;
}): DbProjectRecord {
  const project = validateProjectJson({
    version: 1,
    name: limitProjectName(row.name),
    parts: row.parts,
    wires: row.wires,
    notes: row.notes,
    viewport: row.viewport,
  });
  if (!project) {
    throw new Error(`Project "${row.id}" contains invalid persisted data.`);
  }

  return {
    id: row.id,
    userId: row.userId,
    name: project.name,
    parts: project.parts,
    wires: project.wires,
    notes: project.notes,
    viewport: project.viewport ?? { panX: 0, panY: 0, zoom: 1 },
    visibility: row.visibility === "PUBLIC" ? "PUBLIC" : "PRIVATE",
    publishedAt: row.publishedAt?.toISOString() ?? null,
    license: normalizeProjectLicense(row.license),
    forkedFromId: row.forkedFromId ?? null,
    forkedFromOwnerName: row.forkedFromOwnerName ?? null,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getActiveProjectFromDb(
  userId: string
): Promise<DbProjectRecord | null> {
  const project = await prisma.project.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });

  return project ? rowToProject(project) : null;
}

export async function projectPreviewPage(userId: string, params: URLSearchParams) {
  const take = params.get("home") === "1" ? 5 : 12;
  const page = Math.max(0, Math.min(100_000, Math.trunc(Number(params.get("page"))) || 0));
  const search = params.get("search")?.trim().slice(0, MAX_PROJECT_NAME_LENGTH);
  const rows = await prisma.project.findMany({
    where: {
      userId,
      ...(search && { name: { contains: search, mode: "insensitive" as const } }),
    },
    orderBy: [params.get("sort") === "name" ? { name: "asc" } : { updatedAt: "desc" }, { id: "asc" }],
    select: { id: true, name: true, updatedAt: true, visibility: true, publishedAt: true,
      parts: true, wires: true },
    skip: page * take,
    take: take + 1,
  });
  const unavailable: { id: string; name: string }[] = [];
  const projects = rows.slice(0, take).flatMap(row => {
    const name = limitProjectName(row.name);
    const scene = validateProjectJson({ ...row, name });
    if (!scene) {
      unavailable.push({ id: row.id, name });
      return [];
    }
    const parts = scene.parts.map(part => {
      const preview = projectPartForStorage(part);
      delete preview.properties.sketchFiles;
      delete preview.properties.sketchLibraries;
      delete preview.properties.wifiPassword;
      delete preview.properties.wifiRelayUrl;
      return preview;
    });
    return [{
      id: row.id,
      version: 1 as const,
      name,
      parts,
      wires: scene.wires,
      notes: [] as StickyNote[],
      visibility: row.visibility === "PUBLIC" ? "PUBLIC" as const : "PRIVATE" as const,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    }];
  });
  return { projects, unavailable, hasMore: rows.length > take };
}

export async function listProjectsFromDb(
  userId: string
): Promise<DbProjectRecord[]> {
  const projects = await prisma.project.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });
  return projects.map(rowToProject);
}

export async function getProjectFromDb(
  userId: string,
  projectId: string
): Promise<DbProjectRecord | null> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  return project ? rowToProject(project) : null;
}

function projectRecordData(input: SavedProject) {
  const project = validateProjectJson(input);
  if (!project) throw new InvalidProjectError("Invalid project data.");
  return {
    name: project.name.trim() || "Untitled Circuit",
    parts: toJsonInput(project.parts.map(projectPartForStorage)),
    wires: toJsonInput(project.wires),
    notes: toJsonInput(project.notes),
    viewport: toJsonInput(project.viewport ?? { panX: 0, panY: 0, zoom: 1 }),
    updatedAt: new Date(),
  };
}

export async function createProjectInDb(input: {
  userId: string;
  project: SavedProject;
  provenance?: { license: ProjectLicense; forkedFromId: string | null; forkedFromOwnerName: string | null; moderatedAt?: Date | null };
}): Promise<DbProjectRecord> {
  const project = await prisma.project.create({
    data: {
      id: randomUUID(),
      userId: input.userId,
      ...projectRecordData(input.project),
      ...input.provenance,
    },
  });
  return rowToProject(project);
}

export async function updateProjectInDb(input: {
  userId: string;
  projectId: string;
  project: SavedProject;
}): Promise<DbProjectRecord | null> {
  const updated = await prisma.project.updateMany({
    where: { id: input.projectId, userId: input.userId },
    data: projectRecordData(input.project),
  });
  if (updated.count === 0) return null;
  return getProjectFromDb(input.userId, input.projectId);
}

export async function deleteProjectFromDb(
  userId: string,
  projectId: string
): Promise<boolean> {
  const deleted = await prisma.project.deleteMany({
    where: { id: projectId, userId },
  });
  return deleted.count > 0;
}

export async function setProjectVisibilityInDb(input: {
  userId: string;
  projectId: string;
  visibility: "PRIVATE" | "PUBLIC";
  license?: ProjectLicense;
}): Promise<DbProjectRecord | null> {
  if (input.visibility === "PUBLIC" && input.projectId.startsWith("workspace-")) {
    throw new InvalidProjectError("Duplicate this legacy workspace before publishing it.");
  }
  const current = await prisma.project.findFirst({ where: { id: input.projectId, userId: input.userId }, select: { license: true, moderatedAt: true } });
  if (!current) return null;
  const license = input.license ?? normalizeProjectLicense(current.license);
  if (input.visibility === "PUBLIC" && (current.moderatedAt || !canPublishWithLicense(normalizeProjectLicense(current.license), license))) {
    throw new InvalidProjectError("This project has been restricted or its existing open license must be retained.");
  }
  const updated = await prisma.project.updateMany({
    where: { id: input.projectId, userId: input.userId, license: current.license, ...(input.visibility === "PUBLIC" && { moderatedAt: null }) },
    data: {
      visibility: input.visibility,
      publishedAt: input.visibility === "PUBLIC" ? new Date() : null,
      ...(input.visibility === "PUBLIC" && { license }),
    },
  });
  if (updated.count === 0) return null;
  return getProjectFromDb(input.userId, input.projectId);
}

export async function listPublicProjectsFromDb(input: {
  search?: string;
  cursor?: string;
  take: number;
}): Promise<{ projects: PublicProjectSummary[]; nextCursor: string | null }> {
  const query = input.search?.trim().slice(0, MAX_PROJECT_NAME_LENGTH);
  let after: { id: string; updatedAt: Date } | undefined;
  if (input.cursor) {
    const anchor = await prisma.project.findFirst({
      where: { id: input.cursor, visibility: "PUBLIC", moderatedAt: null, NOT: { id: { startsWith: "workspace-" } } },
      select: { id: true, updatedAt: true },
    });
    if (!anchor) return { projects: [], nextCursor: null };
    after = anchor;
  }

  const projects = await prisma.project.findMany({
    where: {
      visibility: "PUBLIC",
      moderatedAt: null,
      NOT: { id: { startsWith: "workspace-" } },
      ...(query ? { name: { contains: query, mode: "insensitive" as const } } : {}),
      ...(after
        ? {
            OR: [
              { updatedAt: { lt: after.updatedAt } },
              { updatedAt: after.updatedAt, id: { lt: after.id } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      userId: true,
      name: true,
      parts: true,
      wires: true,
      notes: true,
      viewport: true,
      updatedAt: true,
      user: { select: { name: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: input.take + 1,
  });
  const hasMore = projects.length > input.take;
  const page = hasMore ? projects.slice(0, input.take) : projects;
  return {
    projects: page.map((project) => {
      const normalized = rowToProject(project);
      return {
        id: normalized.id,
        name: normalized.name,
        ownerName: project.user?.name.trim() || `${BRAND_NAME} user`,
        updatedAt: normalized.updatedAt,
        ...publicProjectScene(normalized),
      };
    }),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getPublicProjectFromDb(
  projectId: string,
): Promise<PublicDbProjectRecord | null> {
  if (projectId.startsWith("workspace-")) return null;
  const project = await prisma.project.findFirst({
    where: { id: projectId, visibility: "PUBLIC", moderatedAt: null },
    include: { user: { select: { name: true } } },
  });
  if (!project) return null;
  const normalized = rowToProject(project);
  return {
    id: normalized.id,
    name: normalized.name,
    updatedAt: normalized.updatedAt,
    visibility: normalized.visibility,
    publishedAt: normalized.publishedAt,
    license: normalized.license,
    forkedFromId: normalized.forkedFromId,
    forkedFromOwnerName: normalized.forkedFromOwnerName,
    ...publicProjectScene(normalized),
    ownerName: project.user?.name.trim() || `${BRAND_NAME} user`,
  };
}

export async function saveActiveProjectToDb(input: {
  userId: string;
  name: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
  viewport: ViewportState;
}): Promise<DbProjectRecord> {
  const projectId = `workspace-${input.userId}`;
  const data = projectRecordData({
    version: 1,
    updatedAt: new Date().toISOString(),
    name: input.name,
    parts: input.parts,
    wires: input.wires,
    notes: input.notes,
    viewport: input.viewport,
  });
  const project = await prisma.project.upsert({
    where: { id: projectId },
    create: {
      id: projectId,
      userId: input.userId,
      ...data,
    },
    update: {
      userId: input.userId,
      ...data,
    },
  });

  return rowToProject(project);
}
