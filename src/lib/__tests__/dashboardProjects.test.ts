import { afterEach, expect, it, vi } from "vitest";
import { changeVisibility, deleteProject, duplicateProject, getFullProject } from "../dashboardProjects";

const project = {
  id: "source",
  name: "Servo",
  visibility: "PRIVATE",
  parts: [{
    id: "uno", deviceId: "arduino-uno", x: 0, y: 0, rotation: 0,
    properties: { sketchFiles: JSON.stringify([{ name: "sketch.ino", content: "void setup() {}" }]) },
  }],
  wires: [],
  notes: [],
};

afterEach(() => vi.unstubAllGlobals());

it("requests server-side duplication without supplying source content or license metadata", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ project: { ...project, id: "copy" } }));
  vi.stubGlobal("fetch", request);
  const copy = await duplicateProject(project.id);
  expect(copy.id).toBe("copy");
  expect(request.mock.calls[0][0]).toBe("/api/projects");
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ duplicateId: "source" });
});

it("does not duplicate a mismatched project", async () => {
  const request = vi.fn().mockResolvedValue(Response.json({ project }));
  vi.stubGlobal("fetch", request);
  await expect(duplicateProject("source")).rejects.toThrow("confirm project duplication");
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps server error messages for failed exports", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "Project unavailable" }, { status: 404 }));
  await expect(getFullProject(project.id)).rejects.toThrow("Project unavailable");
});

it("requires confirmation of the requested visibility and deletion", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ project }));
  await expect(changeVisibility(project.id, "PUBLIC")).rejects.toThrow("confirm project visibility");
  await expect(deleteProject(project.id)).rejects.toThrow("confirm deletion");
});
