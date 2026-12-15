import { NextResponse } from "next/server";
import {
  createProjectInDb,
  getProjectFromDb,
  listProjectsFromDb,
  saveActiveProjectToDb,
} from "../../../lib/db";
import { getCurrentSession } from "../../../utils/auth";
import {
  hasProjectContentOrCustomName,
  validateProjectJson,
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
    const projectId = new URL(request.url).searchParams.get("projectId");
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

    const projects = await listProjectsFromDb(session.user.id);
    return NextResponse.json(
      { projects, project: projects[0] ?? null },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to load project from database: ${String(err)}` },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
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
    if (!hasProjectContentOrCustomName(validated)) {
      return NextResponse.json(
        { error: "Add a component or rename the project before saving." },
        { status: 400 }
      );
    }

    const project = await createProjectInDb({
      userId: session.user.id,
      project: validated,
    });
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to create project: ${String(err)}` },
      { status: 503 }
    );
  }
}

async function handleSave(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const raw = (await request.json()) as unknown;
    const validated = validateProjectJson(raw);
    if (!validated) {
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
    return NextResponse.json(
      { error: `Failed to save project to database: ${String(err)}` },
      { status: 503 }
    );
  }
}

export async function PUT(request: Request) {
  return handleSave(request);
}
