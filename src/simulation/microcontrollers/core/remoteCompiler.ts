import "server-only";
import { readJsonRequestBody } from "../../../utils/requestBody";
import { ToolchainValidationError, type FirmwareCompilationRequest, type FirmwareCompilationResult } from "./FirmwareToolchainRegistry";
import type { FirmwareFormat } from "./types";

export function compilerRunnerConfig(env: Record<string, string | undefined> = process.env) {
  const url = env.MCU_COMPILER_RUNNER_URL?.trim();
  const token = env.MCU_COMPILER_AUTH_TOKEN?.trim();
  if (!url && !token) return null;
  if (!url || !token || token.length < 32) {
    throw new ToolchainValidationError("Compiler runner is not securely configured.", 503);
  }
  try {
    const base = new URL(url);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error();
    return { url: new URL("/v1/compile", base).href, token };
  } catch {
    throw new ToolchainValidationError("Compiler runner URL is invalid.", 503);
  }
}

export function allowLocalCompiler(env: Record<string, string | undefined> = process.env) {
  return env.NODE_ENV !== "production";
}

export async function compileRemotely(
  config: { url: string; token: string },
  request: FirmwareCompilationRequest,
  format: FirmwareFormat,
): Promise<FirmwareCompilationResult> {
  let response: Response;
  try {
    response = await fetch(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.token}` },
      body: JSON.stringify(request),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(125_000),
    });
  } catch {
    throw new ToolchainValidationError("Isolated compiler is unavailable. Please try again.", 503);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new ToolchainValidationError("Isolated compiler could not complete the request.", response.status === 429 ? 429 : 503);
  }
  const result = await readJsonRequestBody(response, 10 * 1024 * 1024);
  if (!result.ok || !result.value || typeof result.value !== "object") {
    throw new ToolchainValidationError("Invalid isolated compiler response.", 502);
  }
  const data = result.value as FirmwareCompilationResult;
  const artifact = data.artifact;
  if (
    typeof data.ok !== "boolean" ||
    data.boardId !== request.boardId || data.toolchainId !== request.toolchainId || data.fqbn !== request.targetId ||
    typeof data.stdout !== "string" || typeof data.stderr !== "string" || !Array.isArray(data.diagnostics) ||
    data.diagnostics.some((diagnostic) => !diagnostic || typeof diagnostic.file !== "string" ||
      !Number.isFinite(diagnostic.line) || !Number.isFinite(diagnostic.column) ||
      typeof diagnostic.message !== "string" || !["error", "warning", "note"].includes(diagnostic.severity)) ||
    typeof data.durationMs !== "number" || !Number.isFinite(data.durationMs) ||
    (data.ok && (!artifact || artifact.boardId !== request.boardId || artifact.toolchainId !== request.toolchainId ||
      artifact.target !== request.targetId || artifact.format !== format || typeof artifact.payload !== "string" ||
      artifact.payload.length > 6 * 1024 * 1024 || artifact.encoding !== (format === "intel-hex" ? "utf-8" : "base64"))) ||
    (!data.ok && artifact !== null)
  ) throw new ToolchainValidationError("Invalid isolated compiler response.", 502);
  return { ...data, hex: data.ok && format === "intel-hex" ? artifact?.payload ?? null : null };
}
