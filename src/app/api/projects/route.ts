import { NextResponse } from "next/server";
import {
  createProjectInDb,
  getActiveProjectFromDb,
  getProjectFromDb,
  validProjectPins,
  listProjectsFromDb,
  projectPreviewPage,
  saveActiveProjectToDb,
} from "../../../lib/db";
import { getCurrentSession } from "../../../utils/auth";
import { readJsonRequestBody } from "../../../utils/requestBody";
import { rateLimit, rateLimitResponse } from "../../../lib/apiSecurity";
import { captureSentryException } from "../../../lib/sentry";
import {
  InvalidProjectError,
  MAX_PROJECT_REQUEST_BYTES,
  hasProjectContentOrCustomName,
  validateProjectJson,
  limitProjectName,
} from "../../../utils/storage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const retry = rateLimit("project-read", session.user.id, 120);
    if (retry) return rateLimitResponse(retry);
    const params = new URL(request.url).searchParams;
    const projectId = params.get("projectId");
    if (projectId) {
      const project = await getProjectFromDb(session.user.id, projectId);
      return NextResponse.json(
        { project },
        {
          status: 200,
          headers: { "Cache-Control": "private, no-store" },
        }
      );
    }

    if (params.get("active") === "1") {
      const project = await getActiveProjectFromDb(session.user.id);
      return NextResponse.json({ project }, { headers: { "Cache-Control": "private, no-store" } });
    }

    if (params.get("preview") === "1") {
      const page = await projectPreviewPage(session.user.id, params);
      return NextResponse.json(page, { headers: { "Cache-Control": "private, no-store" } });
    }

    const projects = await listProjectsFromDb(session.user.id);
    return NextResponse.json(
      { projects, project: projects[0] ?? null },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    if (err instanceof InvalidProjectError) {
      return NextResponse.json({ error: "Invalid project data." }, { status: 400 });
    }
    console.error("Failed to load projects", err);
    captureSentryException(err, { area: "api", route: "/api/projects#GET" });
    return NextResponse.json(
      { error: "Unable to load your project. Please try again." },
      { status: 503 }
    );
  }
}

async function saveProject(request: Request, create: boolean) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const retry = rateLimit(create ? "project-create" : "project-write", session.user.id, create ? 20 : 120);
    if (retry) return rateLimitResponse(retry);
    const parsed = await readJsonRequestBody(request, MAX_PROJECT_REQUEST_BYTES);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const validated = validateProjectJson(parsed.value);
    const duplicateId = (parsed.value as { duplicateId?: unknown } | null)?.duplicateId;
    if (create && typeof duplicateId === "string") {
      const source = await getProjectFromDb(session.user.id, duplicateId);
      if (!source) return NextResponse.json({ error: "Project not found." }, { status: 404 });
      const project = await createProjectInDb({ userId: session.user.id, project: { ...source, version: 1, name: limitProjectName(`Copy of ${source.name}`) }, provenance: { license: source.license, forkedFromId: source.forkedFromId, forkedFromOwnerName: source.forkedFromOwnerName, moderatedAt: source.moderatedAt ? new Date(source.moderatedAt) : null } });
      return NextResponse.json({ ok: true, project }, { status: 201 });
    }
    if (!validated || (validated.wires.length && !await validProjectPins(validated))) {
      return NextResponse.json(
        { error: "Invalid project payload." },
        { status: 400 }
      );
    }
    if (!hasProjectContentOrCustomName(validated)) {
      return NextResponse.json(
        { error: "Add a component or rename the project before saving." },
        { status: 400 }
      );
    }

    if (create) {
      const project = await createProjectInDb({ userId: session.user.id, project: validated });
      return NextResponse.json({ ok: true, project }, { status: 201 });
    }

    const saved = await saveActiveProjectToDb({
      userId: session.user.id,
      name: validated.name,
      parts: validated.parts,
      wires: validated.wires,
      notes: validated.notes,
      viewport: validated.viewport ?? { panX: 0, panY: 0, zoom: 1 },
    });

    return NextResponse.json({ ok: true, project: saved }, { status: 200 });
  } catch (err) {
    if (err instanceof InvalidProjectError) {
      return NextResponse.json({ error: "Invalid project payload." }, { status: 400 });
    }
    console.error(create ? "Failed to create project" : "Failed to save project", err);
    captureSentryException(err, { area: "api", route: create ? "/api/projects#POST" : "/api/projects#PUT" });
    return NextResponse.json(
      {
        error: create
          ? "Unable to create project. Please try again."
          : "Unable to save project. Please try again.",
      },
      { status: 503 }
    );
  }
}

export function POST(request: Request) {
  return saveProject(request, true);
}

export function PUT(request: Request) {
  return saveProject(request, false);
}
