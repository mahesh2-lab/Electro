import { afterEach, describe, expect, it, vi } from "vitest";
import { friendlyError, requestJson, responseError, RequestError } from "../requestError";

afterEach(() => vi.unstubAllGlobals());

describe("request error handling", () => {
  it("preserves actionable validation messages", () => {
    expect(responseError(400, { error: "Choose a license." }, "Request failed.").message).toBe("Choose a license.");
  });
  it("never displays unexpected server error details", () => {
    const error = responseError(500, { error: "internal database credentials" }, "Could not load.");
    expect(error.message).toBe("Could not load. The service is temporarily unavailable.");
    expect(friendlyError(new Error("internal database credentials"), "Try again.")).toBe("Try again.");
  });
  it("maps expired sessions and rate limits to an actionable message", () => {
    expect(responseError(401, null, "Request failed.").message).toContain("Sign in again");
    expect(responseError(429, null, "Request failed.").message).toContain("Wait a moment");
  });
  it("rejects malformed success responses without exposing raw HTML", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>unexpected</html>", { status: 200 }));
    await expect(requestJson("/api/projects", undefined, "Could not load.")).rejects.toBeInstanceOf(RequestError);
  });
  it("explains network errors and distinguishes other exceptions", () => {
    expect(friendlyError(new TypeError("Failed to fetch"), "Failed.")).toContain("Check your internet connection");
    expect(friendlyError(new TypeError("Cannot read property"), "Failed.")).toBe("Failed.");
    expect(friendlyError(new RequestError("Known message"), "Failed.")).toBe("Known message");
  });
});
