import { NextResponse } from "next/server";

interface WindowCounter { count: number; resetAt: number }
const MAX_TRACKED_KEYS = 10_000;
const globalSecurity = globalThis as typeof globalThis & {
  cirkitRateWindows?: Map<string, WindowCounter>;
  cirkitCompilerUsers?: Set<string>;
};
const windows = globalSecurity.cirkitRateWindows ??= new Map();
const compilerUsers = globalSecurity.cirkitCompilerUsers ??= new Set();

/** Per-process fixed windows. A shared edge limiter is needed for multi-replica deployments. */
export function rateLimit(scope: string, userId: string, max: number, windowMs = 60_000, now = Date.now()) {
  const key = JSON.stringify([scope, userId]);
  const existing = windows.get(key);
  if (existing && existing.resetAt > now) {
    if (existing.count >= max) return Math.ceil((existing.resetAt - now) / 1000);
    existing.count++;
    return 0;
  }
  if (windows.size >= MAX_TRACKED_KEYS) {
    for (const [k, value] of windows) if (value.resetAt <= now) windows.delete(k);
    if (windows.size >= MAX_TRACKED_KEYS && !windows.has(key)) return 60;
  }
  windows.set(key, { count: 1, resetAt: now + windowMs });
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
