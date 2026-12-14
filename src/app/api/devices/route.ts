import { NextResponse } from "next/server";
import { listDevicesFromDb, replaceDevicesInDb } from "../../../lib/db";
import { validateDevicesRegistry } from "../../../registry/deviceLoader";
import { getCurrentSession } from "../../../utils/auth";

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
    return NextResponse.json({ version: 1, devices }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to query devices from database: ${String(err)}` },
      { status: 503 }
    );
  }
}

async function handleSave(request: Request) {
  try {
    if (!(await getCurrentSession())) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const parsed = (await request.json()) as unknown;
    const validated = validateDevicesRegistry(parsed);
    await replaceDevicesInDb(validated.devices);
    return NextResponse.json(
      { ok: true, count: validated.devices.length },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isValidation =
      message.includes("devices") ||
      message.includes("Pin") ||
      message.includes("Property") ||
      message.includes("JSON");
    return NextResponse.json(
      { error: `Failed to save devices to database: ${message}` },
      { status: isValidation ? 400 : 503 }
    );
  }
}

export async function POST(request: Request) {
  return handleSave(request);
}

export async function PUT(request: Request) {
  return handleSave(request);
}
