import { NextResponse } from "next/server";
import {
  deleteProjectFromDb,
  getProjectFromDb,
  updateProjectInDb,
} from "../../../../lib/db";
import { getCurrentSession } from "../../../../utils/auth";
import { validateProjectJson } from "../../../../utils/storage";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { projectId } = await params;
    const project = await getProjectFromDb(session.user.id, projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(
      { project },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to load project: ${String(err)}` },
      { status: 503 }
    );
  }
}

export async function PUT(request: Request, { params }: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const raw = await request.json().catch(() => null);
    const validated = validateProjectJson(raw);
    if (!validated) {
      return NextResponse.json(
        { error: "Invalid project payload." },
        { status: 400 }
      );
    }

    const { projectId } = await params;
    const project = await updateProjectInDb({
      userId: session.user.id,
      projectId,
      project: validated,
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, project });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to update project: ${String(err)}` },
      { status: 503 }
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { projectId } = await params;
    const deleted = await deleteProjectFromDb(session.user.id, projectId);
    if (!deleted) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to delete project: ${String(err)}` },
      { status: 503 }
    );
  }
}
