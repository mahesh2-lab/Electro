import { NextResponse } from "next/server";
import { setProjectVisibilityInDb } from "../../../../../lib/db";
import { getCurrentSession } from "../../../../../utils/auth";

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

    const raw = await request.json().catch(() => null);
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

    const { projectId } = await params;
    const project = await setProjectVisibilityInDb({
      userId: session.user.id,
      projectId,
      visibility,
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, project });
  } catch {
    return NextResponse.json(
      { error: "Could not update project visibility." },
      { status: 503 },
    );
  }
}
