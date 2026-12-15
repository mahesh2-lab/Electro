import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PROJECT_NAME,
  hasProjectContentOrCustomName,
  saveProjectToDb,
  serializeProject,
} from "../storage";

describe("project save guard for empty unnamed projects", () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
