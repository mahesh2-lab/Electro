import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  project: { findMany: vi.fn() },
  contentReport: { findMany: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn() },
  verification: { deleteMany: vi.fn() },
  $transaction: vi.fn(),
}));
const getCurrentSession = vi.hoisted(() => vi.fn());
vi.mock("../db", () => ({ prisma: db }));
vi.mock("../../utils/auth", () => ({ getCurrentSession }));

import { exportAccountData, removeUnlinkedAccountData } from "../accountPrivacy";
import { GET } from "../../app/api/account/export/route";

describe("account privacy", () => {
  beforeEach(() => vi.resetAllMocks());

  it("requires an authenticated session before exporting", async () => {
    getCurrentSession.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it("exports only the current account with explicit non-credential field selections", async () => {
    getCurrentSession.mockResolvedValue({ user: { id: "account-one" } });
    db.user.findUnique.mockResolvedValue({ id: "account-one", projects: [] });
    db.contentReport.findMany.mockResolvedValue([]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ formatVersion: 1, account: { id: "account-one", projects: [] }, reports: [] });
    const query = db.user.findUnique.mock.calls[0][0];
    expect(query.where).toEqual({ id: "account-one" });
    expect(query.select.accounts.select).not.toHaveProperty("password");
    expect(query.select.accounts.select).not.toHaveProperty("accessToken");
    expect(query.select.accounts.select).not.toHaveProperty("refreshToken");
    expect(query.select.accounts.select).not.toHaveProperty("idToken");
    expect(query.select.sessions.select).not.toHaveProperty("token");
    expect(db.contentReport.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { reporterId: "account-one" } }));
  });

  it("returns no export for an account that no longer exists", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.contentReport.findMany.mockResolvedValue([]);
    expect(await exportAccountData("missing")).toBeNull();
  });

  it("removes only unlinked records associated with the deleting account", async () => {
    db.$transaction.mockImplementation(async (callback) => callback(db));
    db.project.findMany.mockResolvedValue([{ id: "project-owned" }]);
    await removeUnlinkedAccountData("account-one", "one@example.invalid");
    expect(db.project.findMany).toHaveBeenCalledWith({ where: { userId: "account-one" }, select: { id: true } });
    expect(db.contentReport.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ reporterId: "account-one" }, { projectId: { in: ["project-owned"] } }] },
    });
    expect(db.contentReport.updateMany).toHaveBeenCalledWith({ where: { resolvedBy: "account-one" }, data: { resolvedBy: null } });
    expect(db.verification.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ identifier: "one@example.invalid" }, { identifier: "account-one" }, { value: "account-one" }] },
    });
  });
});
