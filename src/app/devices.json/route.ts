import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const rootDevicesPath = path.resolve(process.cwd(), 'devices.json');

export async function GET() {
  try {
    const content = await fs.readFile(rootDevicesPath, 'utf-8');
    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to read devices.json: ${String(err)}` },
      { status: 500 }
    );
  }
}
