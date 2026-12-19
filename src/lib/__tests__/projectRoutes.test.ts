import { GET as getCatalog } from "../../app/devices.json/route";
import { PUT as update } from "../../app/api/projects/[projectId]/route";
import { expect, it, vi } from "vitest";
import { GET, POST, PUT } from "../../app/api/projects/route";
import { GET as getDevices } from "../../app/api/devices/route";

vi.mock("../../utils/auth", () => ({
  getCurrentSession: () => ({ user: { id: "owner", email: "user@example.com" } }),
}));
const dbMocks = vi.hoisted(() => ({
  listProjectsFromDb: vi.fn(),
  listDevicesFromDb: vi.fn(),
}));
vi.mock("../db", () => ({
  createProjectInDb: () => ({ id: "new" }),
  saveActiveProjectToDb: () => ({ id: "workspace" }),
  listProjectsFromDb: dbMocks.listProjectsFromDb,
  listDevicesFromDb: dbMocks.listDevicesFromDb,
}));

it.each([[POST, 201, "new"], [PUT, 200, "workspace"]] as const)(
  "keeps project save status and destination for %s",
  async (handler, status, id) => {
    const request = (name: string) => new Request("http://localhost/api/projects", {
      method: handler === POST ? "POST" : "PUT",
      body: JSON.stringify({ name, parts: [], wires: [] }),
    });
    expect((await handler(request("Untitled Circuit"))).status).toBe(400);
    expect((await handler(request("x".repeat(1_000_000)))).status).toBe(413);
    const response = await handler(request("LED"));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: true, project: { id } });
  },
);

it("limits per-project updates before parsing the payload", async () => {
  const response = await update(new Request("http://localhost/api/projects/p", {
    method: "PUT", body: "x".repeat(1_000_001),
  }), { params: Promise.resolve({projectId: "p"}) });
  expect(response.status).toBe(413);
});

it("does not leak internal exception strings from project or device routes", async () => {
  const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  dbMocks.listProjectsFromDb.mockRejectedValueOnce(new Error("SECRET_DB_STACK"));
  const projectsRes = await GET(new Request("http://localhost/api/projects"));
  expect(projectsRes.status).toBe(503);
  expect(await projectsRes.json()).toEqual({
    error: "Unable to load your project. Please try again.",
  });

  dbMocks.listDevicesFromDb.mockRejectedValueOnce(new Error("devices table secret"));
  const devicesGetRes = await getDevices();
  expect(devicesGetRes.status).toBe(503);
  expect(await devicesGetRes.json()).toEqual({
    error: "Unable to load devices. Please try again.",
  });

  dbMocks.listDevicesFromDb.mockRejectedValueOnce(new Error("devices table secret"));
  const catalogRes = await getCatalog();
  expect(catalogRes.status).toBe(503);
  expect(await catalogRes.json()).toEqual({ error: "Unable to load devices. Please try again." });

  errSpy.mockRestore();
});
