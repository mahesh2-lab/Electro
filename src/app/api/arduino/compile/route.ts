import { NextResponse } from 'next/server';
import {
  CompilationValidationError,
  defaultArduinoCompiler,
  validateCompilationRequest,
} from '../../../../simulation/microcontrollers/arduino/compiler/ArduinoCompiler';
import { getCurrentSession } from '../../../../utils/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: 'Authentication required to compile Arduino firmware.' },
        { status: 401 }
      );
    }

    const raw = (await request.json().catch(() => null)) as unknown;
    const validated = validateCompilationRequest(raw);
    const result = await defaultArduinoCompiler.compile(validated);

    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    if (err instanceof CompilationValidationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Compilation service error: ${err.message}`
            : 'Unexpected compilation service error.',
      },
      { status: 500 }
    );
  }
}
