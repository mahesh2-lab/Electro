import { prisma } from "../../../lib/db";

export const dynamic = "force-dynamic";

let health: { ready: boolean; until: number } | undefined;
let pending: Promise<boolean> | undefined;

async function probeDatabase() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  if (!health || health.until <= Date.now()) {
    pending ??= probeDatabase().then(ready => {
      health = { ready, until: Date.now() + 5000 };
      return ready;
    }).finally(() => { pending = undefined; });
    await pending;
  }
  const ready = health?.ready === true;
  return Response.json({ status: ready ? "ready" : "unavailable" }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
