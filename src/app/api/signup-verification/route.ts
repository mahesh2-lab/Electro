import { auth } from "../../../utils/auth";
import { rateLimit, rateLimitResponse, trustedRequestOrigin } from "../../../lib/apiSecurity";
import { generateSignupChallenge, generateSignupCode, isSignupChallenge, sendAuthEmail, signupCodeDigest, signupCodeIdentifier, SIGNUP_CODE_LIFETIME } from "../../../lib/auth-email";
import { signupLegalRecord } from "../../../lib/legal";
import { withApiFailure } from "../../../lib/apiFailure";

async function sendVerification(request: Request) {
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
  const challenge = generateSignupChallenge();
  const { internalAdapter, secret } = await auth.$context;
  const identifier = signupCodeIdentifier(email, challenge, secret);
  try {
    await internalAdapter.createVerificationValue({ identifier, value: signupCodeDigest(identifier, code, secret), expiresAt: new Date(Date.now() + SIGNUP_CODE_LIFETIME * 1000) });
    // The adapter's lookup also runs its throttled expired-verification cleanup.
    if (!await internalAdapter.findVerificationValue(identifier)) throw new Error("Could not store verification code.");
    await sendAuthEmail(email, "Your Cirkit verification code", `Your Cirkit verification code is: ${code}\n\nEnter this 6-digit code on the signup page to create your account. It expires in 10 minutes. If you did not request it, ignore this email.`);
    if (isSignupChallenge(body.previousChallenge)) {
      const previous = signupCodeIdentifier(email, body.previousChallenge, secret);
      await internalAdapter.consumeVerificationValue(previous);
    }
    return Response.json({ success: true, challenge }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await internalAdapter.deleteVerificationByIdentifier(identifier).catch(() => undefined);
    return Response.json({ error: "Could not send your verification email. Please try again later." }, { status: 503 });
  }
}

export const POST = withApiFailure(sendVerification, "Could not send your verification email. Please try again later.");
