import "server-only";

/** Preserve expected route responses; contain unexpected infrastructure failures. */
export function withApiFailure<Args extends unknown[]>(operation: (...args: Args) => Promise<Response>, message: string) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await operation(...args);
    } catch {
      // Do not attach exception details, request bodies, email addresses or tokens.
      return Response.json({ error: message }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
    }
  };
}
