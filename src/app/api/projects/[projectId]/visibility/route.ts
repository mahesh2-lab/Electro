import { NextResponse } from "next/server";
import { setProjectVisibilityInDb } from "../../../../../lib/db";
import { getCurrentSession } from "../../../../../utils/auth";
import { readJsonRequestBody } from "../../../../../utils/requestBody";
import { rateLimit, rateLimitResponse } from "../../../../../lib/apiSecurity";
import { InvalidProjectError } from "../../../../../utils/storage";
import { isProjectLicense } from "../../../../../lib/projectLicensing";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const retry = rateLimit("project-publish", session.user.id, 30);
    if (retry) return rateLimitResponse(retry);
    const parsed = await readJsonRequestBody(request, 4096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const raw = parsed.value;
    const visibility =
      typeof raw === "object" &&
      raw !== null &&
      "visibility" in raw &&
      ((raw as { visibility?: unknown }).visibility === "PRIVATE" ||
        (raw as { visibility?: unknown }).visibility === "PUBLIC")
        ? (raw as { visibility: "PRIVATE" | "PUBLIC" }).visibility
        : null;
    if (!visibility) {
      return NextResponse.json({ error: "Visibility must be PRIVATE or PUBLIC." }, { status: 400 });
    }
    const body = raw as Record<string, unknown>;
    if (visibility === "PUBLIC" && (body.rightsConfirmed !== true || !isProjectLicense(body.license))) {
      return NextResponse.json({ error: "Choose a license and confirm you have publication rights." }, { status: 400 });
    }

    const { projectId } = await params;
    const project = await setProjectVisibilityInDb({
      userId: session.user.id,
      projectId,
      visibility,
      license: isProjectLicense(body.license) ? body.license : undefined,
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, project });
  } catch (error) {
    if (error instanceof InvalidProjectError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Could not update project visibility." },
      { status: 503 },
    );
  }
}
