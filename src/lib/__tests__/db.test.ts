import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createProjectInDb,
  deleteProjectFromDb,
  getActiveProjectFromDb,
  getProjectFromDb,
  listProjectsFromDb,
  prisma,
  updateProjectInDb,
} from "../db";

describe("project database ownership", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("scopes project reads to the authenticated user id", async () => {
    const findFirst = vi
      .spyOn(prisma.project, "findFirst")
      .mockResolvedValue(null);

    await getActiveProjectFromDb("user-one");
    await getActiveProjectFromDb("user-two");

    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: { userId: "user-one" },
      orderBy: { updatedAt: "desc" },
    });
    expect(findFirst).toHaveBeenNthCalledWith(2, {
      where: { userId: "user-two" },
      orderBy: { updatedAt: "desc" },
    });
  });

  it("lists only the authenticated user's projects, newest first", async () => {
    const findMany = vi
      .spyOn(prisma.project, "findMany")
      .mockResolvedValue([]);

    await listProjectsFromDb("user-one");

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: "user-one" },
      orderBy: { updatedAt: "desc" },
    });
  });

  it("scopes project reads by both project id and owner", async () => {
    const findFirst = vi
      .spyOn(prisma.project, "findFirst")
      .mockResolvedValue(null);

    await getProjectFromDb("user-one", "project-one");

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "project-one", userId: "user-one" },
    });
  });

  it("creates a project owned by the authenticated user", async () => {
    const create = vi
      .spyOn(prisma.project, "create")
      .mockResolvedValue({
        id: "created-id",
        userId: "user-one",
        name: "Circuit",
        parts: [],
        wires: [],
        notes: [],
        viewport: { panX: 0, panY: 0, zoom: 1 },
        visibility: "PRIVATE",
        publishedAt: null,
        updatedAt: new Date(),
      });

    const created = await createProjectInDb({
      userId: "user-one",
      project: {
        version: 1,
        name: "Circuit",
        updatedAt: new Date().toISOString(),
        parts: [],
        wires: [],
        notes: [],
        viewport: { panX: 0, panY: 0, zoom: 1 },
      },
    });

    expect(created.id).toBe("created-id");
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-one",
          name: "Circuit",
        }),
      }),
    );
  });

  it("scopes project updates by both project id and owner", async () => {
    const updateMany = vi
      .spyOn(prisma.project, "updateMany")
      .mockResolvedValue({ count: 0 });

    const updated = await updateProjectInDb({
      userId: "user-one",
      projectId: "project-one",
      project: {
        version: 1,
        name: "Circuit",
        updatedAt: new Date().toISOString(),
        parts: [],
        wires: [],
        notes: [],
        viewport: { panX: 0, panY: 0, zoom: 1 },
      },
    });

    expect(updated).toBeNull();
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "project-one", userId: "user-one" },
      }),
    );
  });

  it("scopes project deletion by both project id and owner", async () => {
    const deleteMany = vi
      .spyOn(prisma.project, "deleteMany")
      .mockResolvedValue({ count: 0 });

    const deleted = await deleteProjectFromDb("user-one", "project-one");

    expect(deleted).toBe(false);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: "project-one", userId: "user-one" },
    });
  });
});
