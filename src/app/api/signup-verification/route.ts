import { auth } from "../../../utils/auth";
import { rateLimit, rateLimitResponse, trustedRequestOrigin } from "../../../lib/apiSecurity";
import { generateSignupCode, sendAuthEmail, signupCodeIdentifier, SIGNUP_CODE_LIFETIME } from "../../../lib/auth-email";
import { signupLegalRecord } from "../../../lib/legal";

export async function POST(request: Request) {
  if (!trustedRequestOrigin(request.headers.get("origin"), new URL(request.url).origin, process.env.BETTER_AUTH_URL, process.env.NODE_ENV === "production")) {
    return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!signupLegalRecord(body) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid email and accept the current Terms of Service." }, { status: 400 });
  }
  const retry = rateLimit("signup-email", email, 3, 15 * 60_000) || rateLimit("signup-email-global", "all", 60);
  if (retry) return rateLimitResponse(retry);
  const code = generateSignupCode();
  const identifier = signupCodeIdentifier(email, code);
  const { internalAdapter } = await auth.$context;
  try {
    await internalAdapter.createVerificationValue({ identifier, value: "signup", expiresAt: new Date(Date.now() + SIGNUP_CODE_LIFETIME * 1000) });
    // The adapter's lookup also runs its throttled expired-verification cleanup.
    if (!await internalAdapter.findVerificationValue(identifier)) throw new Error("Could not store verification code.");
    await sendAuthEmail(email, "Verify your Cirkit email", `Your Cirkit verification code is: ${code}\n\nEnter this code on the signup page to create your account. It expires in 10 minutes. If you did not request it, ignore this email.`);
    return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await internalAdapter.deleteVerificationByIdentifier(identifier).catch(() => undefined);
    return Response.json({ error: "Could not send your verification email. Please try again later." }, { status: 503 });
  }
}
