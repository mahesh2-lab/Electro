import { expect, it, vi } from "vitest";
import { loadDashboardInitialData } from "../dashboard-server";

const db = vi.hoisted(() => ({ projectPreviewPage: vi.fn(), listDevicesFromDb: vi.fn() }));
vi.mock("../db", () => db);
vi.mock("../../utils/auth", () => ({
  getCurrentSession: () => ({ user: { id: "owner", name: "Test User" } }),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

it("returns the requested user's page and only definitions needed to draw its previews", async () => {
  db.projectPreviewPage.mockResolvedValueOnce({
    projects: [{ parts: [{ deviceId: "resistor" }] }], unavailable: [], hasMore: true,
  });
  db.listDevicesFromDb.mockResolvedValueOnce([{id:"resistor"}, {id:"led"}]);
  const data = await loadDashboardInitialData("projects", { search:" LED ", page:"1", sort:"name" });
  expect(db.projectPreviewPage).toHaveBeenCalledTimes(1);
  expect(db.projectPreviewPage).toHaveBeenCalledWith("owner", new URLSearchParams("home=0&page=1&search=LED&sort=name"));
  expect(data.initialData).toMatchObject({ initials:"TU", query:"LED", page:1, sortMode:"name" });
  expect(data.initialDevices.map(d => d.id)).toEqual(["resistor"]);
});

it("recovers from a stale page link without dropping the search, sort or layout", async () => {
  db.projectPreviewPage.mockResolvedValueOnce({projects:[], unavailable:[], hasMore:false});
  db.listDevicesFromDb.mockResolvedValueOnce([]);
  await expect(loadDashboardInitialData("projects", {
    search:"LED", page:"999", sort:"name", view:"list",
  })).rejects.toThrow("/projects?search=LED&sort=name&view=list");
});
