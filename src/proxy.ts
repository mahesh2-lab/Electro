import { NextResponse, type NextRequest } from "next/server";
import { trustedRequestOrigin } from "./lib/apiSecurity";

export function proxy(request: NextRequest) {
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

export const config = { matcher: "/api/:path*" };
