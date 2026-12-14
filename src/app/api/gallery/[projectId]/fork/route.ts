import { NextResponse } from "next/server";
import { createProjectInDb, getPublicProjectFromDb } from "../../../../../lib/db";
import { getCurrentSession } from "../../../../../utils/auth";
import { serializeProject } from "../../../../../utils/storage";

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
    const { projectId } = await params;
    const source = await getPublicProjectFromDb(projectId);
    if (!source) {
      return NextResponse.json({ error: "Public circuit not found." }, { status: 404 });
    }
    const payload = serializeProject({
      name: `Fork of ${source.name}`,
      parts: source.parts,
      wires: source.wires,
      notes: source.notes,
      viewport: source.viewport,
    });
    const project = await createProjectInDb({
      userId: session.user.id,
      project: payload,
    });
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Could not fork public circuit." },
      { status: 503 },
    );
  }
}
