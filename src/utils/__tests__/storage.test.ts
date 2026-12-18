import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PROJECT_NAME,
  createProjectSaver,
  loadProjectFromDb,
  hasProjectContentOrCustomName,
  saveProjectToDb,
  serializeProject,
  validateProjectJson,
} from "../storage";

describe("project save guard for empty unnamed projects", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("distinguishes empty workspaces from failed or missing projects", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(Response.json({ project: null }));
    expect(await loadProjectFromDb()).toBeNull();
    fetch.mockResolvedValueOnce(Response.json({ project: null }));
    await expect(loadProjectFromDb("existing")).rejects.toThrow();
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(loadProjectFromDb("existing")).rejects.toThrow();
    fetch.mockRejectedValueOnce(new Error("offline"));
    await expect(loadProjectFromDb("existing")).rejects.toThrow();
  });

  it("creates once and serializes the most recent edit behind the first save", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({ project: { id: "p" } }));
    const save = createProjectSaver(null);
    const project = serializeProject({ name: "first", parts: [], wires: [], notes: [] });
    const first = save(project);
    void save({ ...project, name: "middle" });
    const last = save({ ...project, name: "last" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await Promise.all([first, last])).toEqual(["p", "p"]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toBe("/api/projects/p");
    expect(fetch.mock.calls[1][1]?.method).toBe("PUT");
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).name).toBe("last");
  });

  it("rejects empty projects with the default name", () => {
    expect(
      hasProjectContentOrCustomName({
        name: DEFAULT_PROJECT_NAME,
        parts: [],
        wires: [],
        notes: [],
      }),
    ).toBe(false);

    expect(
      hasProjectContentOrCustomName({
        name: "   ",
        parts: [],
        wires: [],
        notes: [],
      }),
    ).toBe(false);
  });

  it("allows saving when the project has been renamed or has content", () => {
    expect(
      hasProjectContentOrCustomName({
        name: "LED Test",
        parts: [],
        wires: [],
        notes: [],
      }),
    ).toBe(true);

    expect(
      hasProjectContentOrCustomName({
        name: DEFAULT_PROJECT_NAME,
        parts: [{ id: "p1" }],
        wires: [],
        notes: [],
      }),
    ).toBe(true);

    expect(
      hasProjectContentOrCustomName({
        name: DEFAULT_PROJECT_NAME,
        parts: [],
        wires: [],
        notes: [{ id: "n1" }],
      }),
    ).toBe(true);
  });

  it("does not call fetch for a new empty unnamed project, and POSTs once content or name exists", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, project: { id: "new-123" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const emptyProject = serializeProject({
      name: DEFAULT_PROJECT_NAME,
      parts: [],
      wires: [],
      notes: [],
    });

    const skippedId = await saveProjectToDb(emptyProject);
    expect(skippedId).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    const namedProject = serializeProject({
      name: "Power Divider",
      parts: [],
      wires: [],
      notes: [],
    });
    const createdId = await saveProjectToDb(namedProject);
    expect(createdId).toBe("new-123");
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/projects",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

it("keeps sketch source and strips generated firmware without mutating live parts", () => {
  const part = { id: "a", deviceId: "arduino-uno", x: 0, y: 0, rotation: 0,
    properties: { compiledHex: "one", compiledArtifact: "two", compiledHash: "three", sketchFiles: "source" } };
  const project = serializeProject({name: "uno", parts: [part], wires: [], notes: []});
  expect(project.parts[0].properties).toEqual({ sketchFiles: "source" });
  expect(part.properties.compiledArtifact).toBe("two");
});

it("rejects duplicate identifiers and orphan wires", () => {
  const part = { id: "a", deviceId: "resistor", x: 0, y: 0, rotation: 0 };
  const wire = { id: "w", from: {partId: "a", pinId: "1"}, to: {partId: "b", pinId: "2"} };
  const parts = [part, {...part, id: "b"}];
  expect(validateProjectJson({parts, wires: [wire]})).toBeTruthy();
  expect(validateProjectJson({parts: [part], wires: [wire]})).toBeNull();
  expect(validateProjectJson({parts: [part, part], wires: []})).toBeNull();
  expect(validateProjectJson({parts, wires: [wire,wire]})).toBeNull();
});
