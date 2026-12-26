import { NextResponse } from "next/server";

interface WindowCounter { count: number; resetAt: number }
const MAX_TRACKED_KEYS = 10_000;
const globalSecurity = globalThis as typeof globalThis & {
  cirkitRateWindows?: Map<string, WindowCounter>;
  cirkitSignupRateWindows?: Map<string, WindowCounter>;
  cirkitCompilerUsers?: Set<string>;
};
const windows = globalSecurity.cirkitRateWindows ??= new Map();
const signupWindows = globalSecurity.cirkitSignupRateWindows ??= new Map();
const compilerUsers = globalSecurity.cirkitCompilerUsers ??= new Set();

/** Per-process fixed windows. A shared edge limiter is needed for multi-replica deployments. */
export function rateLimit(scope: string, userId: string, max: number, windowMs = 60_000, now = Date.now()) {
  return consumeWindow(windows, scope, userId, max, windowMs, now);
}

export function rateLimitSignup(kind: "email" | "code", email: string, now = Date.now()) {
  const scope = `signup-${kind}`;
  const delivery = kind === "email";
  // Reject over-quota signup traffic before it can allocate an address counter.
  return consumeWindow(signupWindows, `${scope}-global`, "all", delivery ? 60 : 300, 60_000, now)
    || consumeWindow(signupWindows, scope, email, delivery ? 3 : 5, (delivery ? 15 : 10) * 60_000, now);
}

function consumeWindow(counters: Map<string, WindowCounter>, scope: string, subject: string, max: number, windowMs: number, now: number) {
  const key = JSON.stringify([scope, subject]);
  const existing = counters.get(key);
  if (existing && existing.resetAt > now) {
    if (existing.count >= max) return Math.ceil((existing.resetAt - now) / 1000);
    existing.count++;
    return 0;
  }
  if (counters.size >= MAX_TRACKED_KEYS) {
    for (const [k, value] of counters) if (value.resetAt <= now) counters.delete(k);
    if (counters.size >= MAX_TRACKED_KEYS) return 60;
  }
  counters.set(key, { count: 1, resetAt: now + windowMs });
  return 0;
}

export function rateLimitResponse(retryAfter: number) {
  return NextResponse.json({ error: "Too many requests. Please try again shortly." }, {
    status: 429, headers: { "Retry-After": String(Math.max(1, retryAfter)), "Cache-Control": "private, no-store" },
  });
}

export function acquireCompilerSlot(userId: string): (() => void) | null {
  if (compilerUsers.has(userId) || compilerUsers.size >= 2) return null;
  compilerUsers.add(userId);
  let released = false;
  return () => {
    if (!released) {
      released = true;
      compilerUsers.delete(userId);
    }
  };
}

export function trustedRequestOrigin(origin: string | null, requestOrigin: string, configuredUrl: string | undefined, production: boolean) {
  if (!origin || origin === "null") return false;
  try {
    if (production && !configuredUrl) return false;
    const expected = new URL(configuredUrl || requestOrigin).origin;
    return origin === expected;
  } catch {
    return false;
  }
}
