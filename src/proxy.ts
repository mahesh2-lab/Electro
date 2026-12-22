import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { trustedRequestOrigin } from "./lib/apiSecurity";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) {
    // Only skip rendering if no session cookie exists. A cookie is NOT proof of
    // authentication: the workspace layout still verifies every real session.
    if (["GET", "HEAD"].includes(request.method) && !getSessionCookie(request)) {
      const login = request.nextUrl.clone();
      login.pathname = "/login";
      login.search = "";
      return NextResponse.redirect(login, {
        status: 307,
        headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
      });
    }
    return NextResponse.next();
  }
  // Better Auth performs its own origin checks, including legitimate auth callbacks.
  if (request.nextUrl.pathname === "/api/auth" || request.nextUrl.pathname.startsWith("/api/auth/")) return NextResponse.next();
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return NextResponse.next();
  if (!trustedRequestOrigin(request.headers.get("origin"), request.nextUrl.origin, process.env.BETTER_AUTH_URL, process.env.NODE_ENV === "production")) {
    return NextResponse.json({ error: "Request origin is not allowed." }, {
      status: 403, headers: { "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: [
  "/api/:path*",
  "/dashboard", "/projects", "/editor", "/schematic", "/components",
  "/profile", "/templates", "/learn/:path*", "/gallery/:path*", "/community/:path*",
] };
