import { beforeEach, expect, it, vi } from "vitest";
import { canPublishWithLicense, canRemix } from "../projectLicensing";
import { productionSiteOrigin } from "../siteOrigin";

const mocks = vi.hoisted(() => ({ session: vi.fn(), findFirst: vi.fn(), upsert: vi.fn(), source: vi.fn(), create: vi.fn(), query: vi.fn() }));
vi.mock("../../utils/auth", () => ({ getCurrentSession: mocks.session }));
vi.mock("../db", () => ({ prisma: { project: { findFirst: mocks.findFirst }, contentReport: { upsert: mocks.upsert }, $queryRaw: mocks.query }, getPublicProjectFromDb: mocks.source, createProjectInDb: mocks.create }));
import { POST as report } from "../../app/api/community/[projectId]/report/route";
import { POST as fork } from "../../app/api/gallery/[projectId]/fork/route";
import { GET as health } from "../../app/api/health/route";

const context = { params: Promise.resolve({ projectId: "test-project" }) };
const reportRequest = (reason = "COPYRIGHT") => new Request("http://localhost/api/community/test-project/report", { method: "POST", body: JSON.stringify({ reason, details: "Review this circuit" }) });
beforeEach(() => { vi.resetAllMocks(); mocks.session.mockResolvedValue({ user: { id: "reporter" } }); });

it("rejects anonymous reports and invalid categories", async () => {
  mocks.session.mockResolvedValueOnce(null);
  expect((await report(reportRequest(), context)).status).toBe(401);
  expect((await report(reportRequest("INVALID"), context)).status).toBe(400);
  expect(mocks.upsert).not.toHaveBeenCalled();
});
it("reports only public unmoderated projects and deduplicates submissions", async () => {
  mocks.findFirst.mockResolvedValueOnce(null).mockResolvedValue({ id: "test-project" });
  expect((await report(reportRequest(), context)).status).toBe(404);
  expect((await report(reportRequest(), context)).status).toBe(201);
  expect((await report(reportRequest(), context)).status).toBe(201);
  expect(mocks.findFirst).toHaveBeenCalledWith({ where: { id: "test-project", visibility: "PUBLIC", moderatedAt: null }, select: { id: true } });
  expect(mocks.upsert.mock.calls[0][0].where.id).toBe(mocks.upsert.mock.calls[1][0].where.id);
});
it("blocks reserved-license remixes and carries the source license and attribution", async () => {
  const source = { id: "test-project", name: "LED", ownerName: "Author", parts: [], wires: [], notes: [], viewport: { panX: 0, panY: 0, zoom: 1 } };
  mocks.source.mockResolvedValueOnce({ ...source, license: "ALL_RIGHTS_RESERVED" }).mockResolvedValueOnce({ ...source, license: "CC_BY_SA_4_0" });
  const request = new Request("http://localhost/api/gallery/test-project/fork", { method: "POST" });
  expect((await fork(request, context)).status).toBe(403);
  expect(mocks.create).not.toHaveBeenCalled();
  mocks.create.mockResolvedValue({ id: "copy" });
  expect((await fork(request, context)).status).toBe(201);
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ provenance: { license: "CC_BY_SA_4_0", forkedFromId: "test-project", forkedFromOwnerName: "Author" } }));
});
it("does not downgrade existing open licenses", () => {
  expect(canRemix("invalid")).toBe(false);
  expect(canPublishWithLicense("CC_BY_SA_4_0", "ALL_RIGHTS_RESERVED")).toBe(false);
  expect(canPublishWithLicense("CC_BY_SA_4_0", "CC_BY_SA_4_0")).toBe(true);
});
it("rejects invalid SEO origins", () => {
  expect(productionSiteOrigin("http://localhost:3000")).toBeNull();
  expect(productionSiteOrigin("https://example.com/path")).toBeNull();
  expect(productionSiteOrigin("https://example.com")).toBe("https://example.com");
});
it("reports database health without leaking errors", async () => {
  vi.useFakeTimers();
  try {
    mocks.query.mockRejectedValueOnce(new Error("secret database credentials"));
    const unavailable = await health();
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: "unavailable" });
    expect((await health()).status).toBe(503);
    expect(mocks.query).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5001);
    mocks.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    expect((await health()).status).toBe(200);
  } finally { vi.useRealTimers(); }
});
