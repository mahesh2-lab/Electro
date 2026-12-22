/** Known, user-facing failures only. Unexpected exceptions stay out of the UI. */
export class RequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "RequestError";
  }
}

export function responseError(status: number, payload: unknown, fallback: string) {
  if (status === 401) return new RequestError("Your session may have expired. Sign in again and retry.", status);
  if (status === 429) return new RequestError("Too many requests. Wait a moment and try again.", status);
  if (status >= 500) return new RequestError(`${fallback} The service is temporarily unavailable.`, status);
  // Our application routes return intentional 4xx validation messages; don't pass through 5xx or HTML.
  const detail = payload && typeof payload === "object" && "error" in payload ? payload.error : undefined;
  const message = typeof detail === "string" && detail.trim() && detail.length <= 240 && !/[\r\n<>]/.test(detail) ? detail : fallback;
  return new RequestError(message, status);
}

export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof RequestError) return error.message;
  if (error instanceof TypeError && /fetch|network|load failed|connection/i.test(error.message)) return "Could not connect to Cirkit. Check your internet connection and try again.";
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return "The request did not finish. Try again.";
  return fallback;
}

export async function requestJson(url: string, init: RequestInit | undefined, fallback: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw responseError(response.status, payload, fallback);
  if (payload === null) throw new RequestError("The server returned an incomplete response. Try again.");
  return payload;
}
