import { NextResponse } from "next/server";
import { createProjectInDb, getPublicProjectFromDb } from "../../../../../lib/db";
import { getCurrentSession } from "../../../../../utils/auth";
import { rateLimit, rateLimitResponse } from "../../../../../lib/apiSecurity";
import { InvalidProjectError, limitProjectName, serializeProject } from "../../../../../utils/storage";
import { canRemix } from "../../../../../lib/projectLicensing";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const retry = rateLimit("project-create", session.user.id, 20);
    if (retry) return rateLimitResponse(retry);
    const { projectId } = await params;
    const source = await getPublicProjectFromDb(projectId);
    if (!source) {
      return NextResponse.json({ error: "Public circuit not found." }, { status: 404 });
    }
    if (!canRemix(source.license)) return NextResponse.json({ error: "The author has not enabled remixing." }, { status: 403 });
    const attribution = source.forkedFromOwnerName ? `${source.forkedFromOwnerName} / ${source.ownerName}` : source.ownerName;
    if (attribution.length > 1000) return NextResponse.json({ error: "This circuit has reached the supported attribution limit." }, { status: 409 });
    const payload = serializeProject({
      name: limitProjectName(`Fork of ${source.name}`),
      parts: source.parts,
      wires: source.wires,
      notes: source.notes,
      viewport: source.viewport,
    });
    const project = await createProjectInDb({
      userId: session.user.id,
      project: payload,
      provenance: { license: source.license, forkedFromId: source.forkedFromId ?? source.id, forkedFromOwnerName: attribution },
    });
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidProjectError) {
      return NextResponse.json({ error: "Invalid circuit data." }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Could not fork public circuit." },
      { status: 503 },
    );
  }
}
