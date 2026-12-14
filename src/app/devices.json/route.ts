import { NextResponse } from "next/server";
import { listDevicesFromDb } from "../../lib/db";
import { getCurrentSession } from "../../utils/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!(await getCurrentSession())) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const devices = await listDevicesFromDb();
    return NextResponse.json(
      { version: 1, devices },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Database unavailable while loading devices: ${String(err)}` },
      { status: 503 }
    );
  }
}
