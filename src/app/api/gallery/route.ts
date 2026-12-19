import { MAX_PROJECT_NAME_LENGTH } from "../../../utils/storage";
import { NextResponse } from "next/server";
import { listPublicProjectsFromDb } from "../../../lib/db";
import { getCurrentSession } from "../../../utils/auth";
import { rateLimit, rateLimitResponse } from "../../../lib/apiSecurity";

export const dynamic = "force-dynamic";
const GALLERY_PAGE_SIZE = 24;

export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const retry = rateLimit("gallery-read", session.user.id, 90);
    if (retry) return rateLimitResponse(retry);
    const params = new URL(request.url).searchParams;
    const rawCursor = params.get("cursor");
    if (rawCursor && rawCursor.length > 100) {
      return NextResponse.json({ error: "Invalid Gallery cursor." }, { status: 400 });
    }
    const page = await listPublicProjectsFromDb({
      search: params.get("search")?.trim().slice(0, MAX_PROJECT_NAME_LENGTH) ?? "",
      cursor: rawCursor ?? undefined,
      take: GALLERY_PAGE_SIZE,
    });
    return NextResponse.json(
      page,
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load Gallery circuits." },
      { status: 503 },
    );
  }
}
