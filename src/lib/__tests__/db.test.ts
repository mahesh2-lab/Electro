import { InvalidProjectError, limitProjectName, serializeProject } from "../../utils/storage";
import raw from "../../../devices.json";
import { validateDevicesRegistry } from "../../registry/deviceLoader";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createProjectInDb,
  validProjectPins,
  listDevicesFromDb,
  replaceDevicesInDb,
  deleteProjectFromDb,
  getActiveProjectFromDb,
  getProjectFromDb,
  listProjectsFromDb,
  projectPreviewPage,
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

  it("pages and searches only owner previews and omits sketch content", async () => {
    const row = {
      id: "p", userId: "owner", name: "LED", updatedAt: new Date(), visibility: "PRIVATE",
      publishedAt: null, license: "ALL_RIGHTS_RESERVED", moderatedAt: null, forkedFromId: null, forkedFromOwnerName: null,
      notes: [], wires: [], viewport: {panX:0,panY:0,zoom:1},
      parts: [{id:"uno",deviceId:"arduino-uno",x:0,y:0,rotation:0,
        properties:{sketchFiles:"source",compiledHex:"binary",wifiPassword:"test",wifiRelayUrl:"local",color:"red"}}],
    };
    const findMany = vi.spyOn(prisma.project, "findMany").mockResolvedValue(
      Array.from({length:13}, (_, i) => ({...row,id:String(i)}))
    );
    const page = await projectPreviewPage("owner", new URLSearchParams("search=LED&page=1&sort=name"));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where:{userId:"owner",name:{contains:"LED",mode:"insensitive"}},
      skip:12, take:13, orderBy:[{name:"asc"},{id:"asc"}],
    }));
    expect(page.projects).toHaveLength(12);
    expect(page.hasMore).toBe(true);
    expect(page.projects[0].parts[0].properties).toEqual({color:"red"});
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

  it("checks generated names before writing a project", async () => {
    const create = vi.spyOn(prisma.project, "create").mockRejectedValue(new Error("unexpected insert"));
    const name = "Fork of " + "x".repeat(113);
    const project = serializeProject({name, parts: [], notes: [], wires: []});
    await expect(createProjectInDb({userId:"owner", project})).rejects.toThrow(InvalidProjectError);
    expect(create).not.toHaveBeenCalled();
    expect(limitProjectName(name)).toHaveLength(120);
    expect(limitProjectName("x".repeat(119) + "😀")).toBe("x".repeat(119));
  });

  it("isolates broken previews and keeps older long names readable", async () => {
    const row = { id: "ok", userId: "owner", name: "a".repeat(121), updatedAt: new Date(),
      visibility: "PRIVATE", publishedAt: null, license: "ALL_RIGHTS_RESERVED", moderatedAt: null, forkedFromId: null, forkedFromOwnerName: null,
      notes: [], wires: [], parts: [], viewport: {panX:0,panY:0,zoom:1} };
    vi.spyOn(prisma.project, "findMany").mockResolvedValue([
      { ...row, id: "bad", name: "Broken", parts: [false] }, row
    ]);
    const page = await projectPreviewPage("owner", new URLSearchParams());
    expect(page.unavailable).toEqual([{id:"bad",name:"Broken"}]);
    expect(page.projects.map(p => p.name)).toEqual(["a".repeat(120)]);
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
        license: "ALL_RIGHTS_RESERVED", moderatedAt: null,
        forkedFromId: null,
        forkedFromOwnerName: null,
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

it("round-trips custom SVG and legacy property arrays through device storage", async () => {
  const devices = validateDevicesRegistry(raw).devices;
  const custom = { ...devices[0], customSvg: '<rect width="12" height="9"/>' };
  const createMany = vi.fn();
  vi.spyOn(prisma, "$transaction").mockImplementationOnce(async fn =>
    fn({ device: { deleteMany: vi.fn(), createMany } } as never));
  await replaceDevicesInDb([custom, devices[1]]);
  const rows = createMany.mock.calls[0][0].data;
  expect(rows[1].properties).toEqual(devices[1].properties);
  vi.spyOn(prisma.device, "findMany").mockResolvedValueOnce(devices as never).mockResolvedValueOnce(rows);
  vi.spyOn(prisma.device, "findUnique").mockResolvedValueOnce(devices.find(d => d.id === "esp32-devkit-v1") as never);
  expect(await listDevicesFromDb()).toEqual([custom, devices[1]]);
  vi.restoreAllMocks();
});

it("checks endpoints against the device registry", async () => {
  const resistor = validateDevicesRegistry(raw).devices.find(d => d.id === "resistor")!;
  vi.spyOn(prisma.device, "findMany").mockResolvedValue([resistor] as never);
  const project = {
    version: 1 as const, name: "p", updatedAt: "", notes: [],
    parts: [{ id: "a", deviceId: "resistor", properties: {}, x: 0, y: 0, rotation: 0 }],
    wires: [{ id: "w", from: {partId:"a",pinId:"1"}, to:{partId:"a",pinId:"2"},
      points: [], color:"red", style: "straight" as const }],
  };
  expect(await validProjectPins(project)).toBe(true);
  project.wires[0].to.pinId = "missing";
  expect(await validProjectPins(project)).toBe(false);
  vi.restoreAllMocks();
});
