import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';

const rootDevicesPath = path.resolve(process.cwd(), 'devices.json');

async function handleSave(request: Request) {
  try {
    const parsed = (await request.json()) as unknown;
    const validated = validateDevicesRegistry(parsed);
    const formatted = JSON.stringify(validated, null, 2) + '\n';
    await fs.writeFile(rootDevicesPath, formatted, 'utf-8');
    return NextResponse.json(
      { ok: true, count: validated.devices.length },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to save devices.json: ${String(err)}` },
      { status: 400 }
    );
  }
}

export async function POST(request: Request) {
  return handleSave(request);
}

export async function PUT(request: Request) {
  return handleSave(request);
}
