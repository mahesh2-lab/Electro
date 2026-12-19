import { NextResponse } from "next/server";
import {
  deleteProjectFromDb,
  getProjectFromDb,
  validProjectPins,
  updateProjectInDb,
} from "../../../../lib/db";
import { getCurrentSession } from "../../../../utils/auth";
import { readJsonRequestBody } from "../../../../utils/requestBody";
import { rateLimit, rateLimitResponse } from "../../../../lib/apiSecurity";
import {
  InvalidProjectError,
  MAX_PROJECT_REQUEST_BYTES,
  validateProjectJson,
} from "../../../../utils/storage";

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
    const retry = rateLimit("project-read", session.user.id, 120);
    if (retry) return rateLimitResponse(retry);
    const project = await getProjectFromDb(session.user.id, projectId);
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(
      { project },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("Failed to load project", err);
    return NextResponse.json(
      { error: "Unable to load this project. Please try again." },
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

    const retry = rateLimit("project-write", session.user.id, 120);
    if (retry) return rateLimitResponse(retry);
    const parsed = await readJsonRequestBody(request, MAX_PROJECT_REQUEST_BYTES);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const validated = validateProjectJson(parsed.value);
    if (!validated || (validated.wires.length && !await validProjectPins(validated))) {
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
    if (err instanceof InvalidProjectError) {
      return NextResponse.json({ error: "Invalid project payload." }, { status: 400 });
    }
    console.error("Failed to update project", err);
    return NextResponse.json(
      { error: "Unable to update project. Please try again." },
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
    const retry = rateLimit("project-delete", session.user.id, 30);
    if (retry) return rateLimitResponse(retry);
    const deleted = await deleteProjectFromDb(session.user.id, projectId);
    if (!deleted) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete project", err);
    return NextResponse.json(
      { error: "Unable to delete project. Please try again." },
      { status: 503 }
    );
  }
}
