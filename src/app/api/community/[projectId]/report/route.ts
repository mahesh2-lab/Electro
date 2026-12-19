import { createHash } from "node:crypto";
import { prisma } from "../../../../../lib/db";
import { reportReasons } from "../../../../../lib/projectLicensing";
import { rateLimit, rateLimitResponse } from "../../../../../lib/apiSecurity";
import { getCurrentSession } from "../../../../../utils/auth";
import { readJsonRequestBody } from "../../../../../utils/requestBody";

export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    const session = await getCurrentSession();
    if (!session) return Response.json({ error: "Sign in to submit a report." }, { status: 401 });
    const retry = rateLimit("community-report", session.user.id, 5, 60_000);
    if (retry) return rateLimitResponse(retry);
    const parsed = await readJsonRequestBody(request, 4096);
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: parsed.status });
    const body = parsed.value as Record<string, unknown> | null;
    if (!body || !reportReasons.some(reason => reason === body.reason) || typeof body.details !== "string" || body.details.length > 1000) {
      return Response.json({ error: "Choose a reporting reason and provide up to 1000 characters." }, { status: 400 });
    }
    const { projectId } = await params;
    if (projectId.startsWith("workspace-") || !await prisma.project.findFirst({ where: { id: projectId, visibility: "PUBLIC", moderatedAt: null }, select: { id: true } })) {
      return Response.json({ error: "Public circuit not found." }, { status: 404 });
    }
    // One report per account, project and category; retries do not create duplicates.
    const id = createHash("sha256").update(JSON.stringify([session.user.id, projectId, body.reason])).digest("hex");
    await prisma.contentReport.upsert({ where: { id }, create: { id, projectId, reporterId: session.user.id, reason: String(body.reason), details: body.details.trim() }, update: {} });
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Could not submit report. Please try again." }, { status: 503 });
  }
}
