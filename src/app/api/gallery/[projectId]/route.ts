import { NextResponse } from "next/server";
import { getPublicProjectFromDb } from "../../../../lib/db";
import { getCurrentSession } from "../../../../utils/auth";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    if (!(await getCurrentSession())) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { projectId } = await params;
    const project = await getPublicProjectFromDb(projectId);
    if (!project) {
      return NextResponse.json({ error: "Public circuit not found." }, { status: 404 });
    }
    return NextResponse.json(
      { project },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load public circuit." },
      { status: 503 },
    );
  }
}
