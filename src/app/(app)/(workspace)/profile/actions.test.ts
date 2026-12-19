import { beforeEach, expect, it, vi } from "vitest";
import { saveBetaSettings, updateProfileName, updateUsername } from "./actions";

const { session, upsert, deleteMany, userUpdate } = vi.hoisted(() => ({
  session: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  userUpdate: vi.fn(),
}));
vi.mock("../../../../utils/auth", () => ({ getCurrentSession: session }));
vi.mock("../../../../lib/db", () => ({
  prisma: {
    betaSettings: { upsert, deleteMany },
    user: { update: userUpdate },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue({ user: { id: "alice" } });
});

it("rejects signed-out and mismatched accounts before writing", async () => {
  session.mockResolvedValueOnce(null);
  expect((await saveBetaSettings("alice", null)).error).toBeTruthy();
  expect((await saveBetaSettings("bob", null)).error).toBeTruthy();
  expect((await saveBetaSettings("bob", { enabled: true, options: [] })).error).toBeTruthy();
  expect(deleteMany).not.toHaveBeenCalled();
  expect(upsert).not.toHaveBeenCalled();
});

it("rejects unrecognized options", async () => {
  expect((await saveBetaSettings("alice", { enabled: true, options: ["unknown"] })).error).toBeTruthy();
  expect(upsert).not.toHaveBeenCalled();
});

it("preserves choices when disabled and removes only the caller's row on reset", async () => {
  const settings = { enabled: false, options: ["pins"] };
  expect(await saveBetaSettings("alice", settings)).toEqual({ error: null });
  expect(upsert).toHaveBeenCalledWith({
    where: { userId: "alice" },
    create: { userId: "alice", ...settings },
    update: settings,
  });
  expect(await saveBetaSettings("alice", null)).toEqual({ error: null });
  expect(deleteMany).toHaveBeenCalledWith({ where: { userId: "alice" } });
});

it("validates account and name before updating display name", async () => {
  expect((await updateProfileName("bob", "New Name")).error).toBeTruthy();
  expect((await updateProfileName("alice", "   ")).error).toBeTruthy();
  expect((await updateProfileName("alice", "a".repeat(81))).error).toBeTruthy();
  expect(userUpdate).not.toHaveBeenCalled();

  expect(await updateProfileName("alice", "  Alice Example  ")).toEqual({
    error: null,
    name: "Alice Example",
  });
  expect(userUpdate).toHaveBeenCalledWith({
    where: { id: "alice" },
    data: { name: "Alice Example" },
  });
});

it("normalizes, validates, and handles duplicate usernames", async () => {
  expect((await updateUsername("bob", "alice_dev")).error).toBeTruthy();
  expect((await updateUsername("alice", "ab")).error).toBeTruthy();
  expect((await updateUsername("alice", "bad handle!")).error).toBeTruthy();
  expect((await updateUsername("alice", "-leading")).error).toBeTruthy();
  expect(userUpdate).not.toHaveBeenCalled();

  expect(await updateUsername("alice", "  @Alice_Dev  ")).toEqual({
    error: null,
    username: "alice_dev",
  });
  expect(userUpdate).toHaveBeenCalledWith({
    where: { id: "alice" },
    data: { username: "alice_dev" },
  });

  expect(await updateUsername("alice", "")).toEqual({
    error: null,
    username: null,
  });
  expect(userUpdate).toHaveBeenLastCalledWith({
    where: { id: "alice" },
    data: { username: null },
  });

  userUpdate.mockRejectedValueOnce({ code: "P2002" });
  expect((await updateUsername("alice", "taken_user")).error).toBe(
    "That username is already taken.",
  );
});
