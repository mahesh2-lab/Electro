import { readJsonRequestBody } from "../../../utils/requestBody";
import { NextResponse } from 'next/server';
import { getCurrentSession } from '../../../utils/auth';
import { getDisabledMcuBoardIds } from '../../../lib/mcuAvailability';
import { acquireCompilerSlot, rateLimit, rateLimitResponse } from '../../../lib/apiSecurity';
import { allowLocalCompiler, compilerRunnerConfig, compileRemotely } from './remoteCompiler';
import '../boards';
import '../toolchains';
import {
  firmwareToolchainRegistry,
  ToolchainValidationError,
  validateFirmwareCompilationRequest,
} from './FirmwareToolchainRegistry';

export async function handleFirmwareCompilePost(
  request: Request
): Promise<NextResponse> {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: 'Authentication required to compile microcontroller firmware.' },
        { status: 401 }
      );
    }

    const retry = rateLimit("firmware-compile", session.user.id, 8);
    if (retry) return rateLimitResponse(retry);

    const parsed = await readJsonRequestBody(request, 512 * 1024);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const raw = parsed.value;
    const { board, target, files, libraries } = validateFirmwareCompilationRequest(raw);
    if (getDisabledMcuBoardIds().includes(board.id)) {
      return NextResponse.json(
        { error: `${board.name} is unavailable on this deployment.` },
        { status: 403 }
      );
    }
    const config = compilerRunnerConfig();
    if (!config && !allowLocalCompiler()) {
      return NextResponse.json({ error: "An isolated compiler runner is required in production." }, { status: 503 });
    }
    const release = acquireCompilerSlot(session.user.id);
    if (!release) return rateLimitResponse(5);
    try {
      const compilation = {
        boardId: board.id,
        toolchainId: target.id,
        targetId: target.targetId,
        files,
        libraries,
      };
      const result = config
        ? await compileRemotely(config, compilation, target.outputFormat)
        : await firmwareToolchainRegistry.resolveForBoard(board.id, target.id).toolchain.compile(compilation);

      return NextResponse.json(result, {
        status: 200,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    } finally {
      release();
    }
  } catch (err) {
    if (err instanceof ToolchainValidationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    console.error('Compilation service failed', err);
    return NextResponse.json(
      { error: 'Compilation service failed. Please try again.' },
      { status: 500 }
    );
  }
}
