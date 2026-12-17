import { NextResponse } from "next/server";
import { listDevicesFromDb } from "../../lib/db";
import { getCurrentSession } from "../../utils/auth";
import { catalogDevices } from "../../lib/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!(await getCurrentSession())) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const mergedDevices = catalogDevices(await listDevicesFromDb());
    return NextResponse.json(
      { version: 1, devices: mergedDevices },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error("Failed to load the device catalog", err);
    return NextResponse.json(
      { error: "Unable to load devices. Please try again." },
      { status: 503 }
    );
  }
}
