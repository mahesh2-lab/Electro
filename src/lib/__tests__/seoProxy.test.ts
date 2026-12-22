import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../../proxy";

describe("anonymous workspace redirects", () => {
  it.each(["/dashboard", "/learn/lesson", "/gallery/project", "/community/project"])("returns a noindex HTTP redirect for %s", (path) => {
    const response = proxy(new NextRequest(`https://cirkit.heymahesh.in${path}?utm_source=test`));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://cirkit.heymahesh.in/login");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex");
  });

  it.each(["better-auth.session_token", "__Secure-better-auth.session_token"])("leaves session verification to the workspace layout for %s", (cookie) => {
    const response = proxy(new NextRequest("https://cirkit.heymahesh.in/dashboard", {
      headers: { cookie: `${cookie}=unverified-test-value` },
    }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });
});
