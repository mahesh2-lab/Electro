import { afterEach, beforeEach, expect, it, vi } from "vitest";

const now = 100_000;
const signupWindows = new Map<string, { count: number; resetAt: number }>();

beforeEach(() => {
  signupWindows.clear();
  vi.resetModules();
  vi.stubGlobal("cirkitSignupRateWindows", signupWindows);
  vi.stubGlobal("cirkitRateWindows", new Map());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["email", 60, 3, 15],
  ["code", 300, 5, 10],
] as const)("does not charge an address for globally rejected %s requests", async (kind, globalMax, addressMax, minutes) => {
  const { rateLimitSignup } = await import("../apiSecurity");
  signupWindows.set(JSON.stringify([`signup-${kind}-global`, "all"]), { count: globalMax, resetAt: now + 60_000 });
  const address = "new@example.invalid";
  expect(rateLimitSignup(kind, address, now)).toBe(60);

  const nextWindow = now + 60_000;
  for (let attempt = 0; attempt < addressMax; attempt++) {
    expect(rateLimitSignup(kind, address, nextWindow)).toBe(0);
  }
  expect(rateLimitSignup(kind, address, nextWindow)).toBe(minutes * 60);
});

it("allows fresh authenticated keys when signup counter capacity is exhausted", async () => {
  const { rateLimit, rateLimitSignup } = await import("../apiSecurity");
  for (let index = 0; index < 10_000; index++) {
    signupWindows.set(JSON.stringify(["signup-email", `fixture-${index}`]), { count: 1, resetAt: now + 60_000 });
  }

  expect(rateLimitSignup("email", "new@example.invalid", now)).toBe(60);
  expect(rateLimit("project-write", "new-user", 120, 60_000, now)).toBe(0);
  expect(rateLimit("account-export", "new-user", 3, 60_000, now)).toBe(0);
});
