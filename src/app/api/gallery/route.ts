import { NextResponse } from "next/server";
import { listPublicProjectsFromDb } from "../../../lib/db";
import { getCurrentSession } from "../../../utils/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!(await getCurrentSession())) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const search = new URL(request.url).searchParams.get("search")?.trim() ?? "";
    const projects = await listPublicProjectsFromDb(search);
    return NextResponse.json(
      { projects },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load Gallery circuits." },
      { status: 503 },
    );
  }
}
