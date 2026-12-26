import { readJsonRequestBody } from "../../../../utils/requestBody";
import { NextResponse } from 'next/server';
import '../../../../simulation/microcontrollers/boards';
import {
  SandboxProtocolError,
  validateRemoteSandboxRequest,
} from '../../../../simulation/workers/RemoteSandboxProtocol';
import { getCurrentSession } from '../../../../utils/auth';
import { getDisabledMcuBoardIds } from '../../../../lib/mcuAvailability';
import { rateLimit, rateLimitResponse } from '../../../../lib/apiSecurity';
import { captureSentryException } from '../../../../lib/sentry';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Authenticated gateway for isolated external server-side emulator sandboxes
 * (e.g. Dockerized QEMU / Renode runner). Never executes native emulators inside
 * the Next.js server process.
 */
export async function POST(request: Request) {
  try {
    const auth = await getCurrentSession();
    if (!auth) {
      return NextResponse.json(
        { ok: false, error: 'Authentication required for MCU sandbox sessions.' },
        { status: 401 }
      );
    }

    const retry = rateLimit("mcu-session", auth.user.id, 12);
    if (retry) return rateLimitResponse(retry);
    const parsed = await readJsonRequestBody(request, 12 * 1024 * 1024);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: parsed.status });
    }
    const raw = parsed.value;
    const validated = validateRemoteSandboxRequest(raw);
    if (getDisabledMcuBoardIds().includes(validated.boardId)) {
      return NextResponse.json(
        { ok: false, error: 'This microcontroller is unavailable on this deployment.' },
        { status: 403 }
      );
    }

    const runnerUrl = process.env.MCU_SANDBOX_RUNNER_URL?.trim();
    const token = process.env.MCU_SANDBOX_AUTH_TOKEN?.trim();
    if (!runnerUrl || !token || token.length < 32) {
      return NextResponse.json(
        {
          ok: false,
          error:
            `No securely configured isolated MCU sandbox runner is available for board "${validated.boardId}".`,
        },
        { status: 501 }
      );
    }

    const targetUrl = new URL('/v1/sessions', runnerUrl).toString();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Cirkit-User-Id': auth.user.id,
    };
    headers.Authorization = `Bearer ${token}`;

    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(validated),
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });

    const parsedResponse = await readJsonRequestBody(upstream, 12 * 1024 * 1024);
    if (!parsedResponse.ok || !parsedResponse.value) {
      return NextResponse.json(
        {
          ok: false,
          error: `Sandbox runner returned invalid response (${upstream.status}).`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(parsedResponse.value, {
      status: upstream.status,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    if (err instanceof SandboxProtocolError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.statusCode }
      );
    }
    console.error('Sandbox session gateway failed', err);
    captureSentryException(err, { area: 'api', route: '/api/mcu/session' });
    return NextResponse.json(
      { ok: false, error: 'Sandbox session gateway failed. Please try again.' },
      { status: 500 }
    );
  }
}
