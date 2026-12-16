import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import { validateProjectJson } from "../utils/storage";
import type {
  DeviceDefinition,
  PlacedPart,
  SavedProject,
  StickyNote,
  ViewportState,
  Wire,
} from "../types/circuit";

const globalForDb = globalThis as typeof globalThis & {
  __circuitbenchPrisma?: PrismaClient;
};

export const prisma =
  globalForDb.__circuitbenchPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__circuitbenchPrisma = prisma;
}

function toJsonInput(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

let seedSyncDone = false;

async function seedDevicesIfEmpty(): Promise<void> {
  if (seedSyncDone) return;

  const existing = await prisma.device.findMany({
    select: { id: true, model: true },
  });

  const seedPath = path.resolve(process.cwd(), "devices.json");
  const raw = await fs.readFile(seedPath, "utf-8");
  const validated = validateDevicesRegistry(JSON.parse(raw));

  if (existing.length === 0) {
    await replaceDevicesInDb(validated.devices);
    seedSyncDone = true;
    return;
  }

  const existingIds = new Set(existing.map((d) => d.id));
  const existingModels = new Set(existing.map((d) => d.model));
  const missingBuiltIns = validated.devices
    .map((device, sortOrder) => ({ device, sortOrder }))
    .filter(
      ({ device }) =>
        !existingIds.has(device.id) && !existingModels.has(device.model)
    );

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
        properties: toJsonInput(device.properties),
        sortOrder,
      })),
      skipDuplicates: true,
    });
  }

  seedSyncDone = true;
}

export async function listDevicesFromDb(): Promise<DeviceDefinition[]> {
  await seedDevicesIfEmpty();
  const rows = await prisma.device.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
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
      properties: row.properties,
    })),
  }).devices;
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
        properties: toJsonInput(device.properties),
        sortOrder,
      })),
    });
  });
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
  updatedAt: string;
}

export interface PublicDbProjectRecord extends DbProjectRecord {
  ownerName: string;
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
  updatedAt: Date;
}): DbProjectRecord {
  const project = validateProjectJson({
    version: 1,
    name: row.name,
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

function projectRecordData(project: SavedProject) {
  return {
    name: project.name.trim() || "Untitled Circuit",
    parts: toJsonInput(project.parts),
    wires: toJsonInput(project.wires),
    notes: toJsonInput(project.notes),
    viewport: toJsonInput(project.viewport ?? { panX: 0, panY: 0, zoom: 1 }),
    updatedAt: new Date(),
  };
}

export async function createProjectInDb(input: {
  userId: string;
  project: SavedProject;
}): Promise<DbProjectRecord> {
  const project = await prisma.project.create({
    data: {
      id: randomUUID(),
      userId: input.userId,
      ...projectRecordData(input.project),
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
}): Promise<DbProjectRecord | null> {
  const updated = await prisma.project.updateMany({
    where: { id: input.projectId, userId: input.userId },
    data: {
      visibility: input.visibility,
      publishedAt: input.visibility === "PUBLIC" ? new Date() : null,
    },
  });
  if (updated.count === 0) return null;
  return getProjectFromDb(input.userId, input.projectId);
}

export async function listPublicProjectsFromDb(
  search?: string,
): Promise<PublicDbProjectRecord[]> {
  const query = search?.trim();
  const projects = await prisma.project.findMany({
    where: {
      visibility: "PUBLIC",
      ...(query
        ? { name: { contains: query, mode: "insensitive" } }
        : {}),
    },
    include: { user: { select: { name: true } } },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });
  return projects.map((project) => ({
    ...rowToProject(project),
    ownerName: project.user?.name.trim() || "CircuitBench user",
  }));
}

export async function getPublicProjectFromDb(
  projectId: string,
): Promise<PublicDbProjectRecord | null> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, visibility: "PUBLIC" },
    include: { user: { select: { name: true } } },
  });
  return project
    ? {
        ...rowToProject(project),
        ownerName: project.user?.name.trim() || "CircuitBench user",
      }
    : null;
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
