import { randomBytes } from "node:crypto";
import { auth } from "../../../../utils/auth";
import { rateLimit, rateLimitResponse, trustedRequestOrigin } from "../../../../lib/apiSecurity";
import { sendAuthEmail } from "../../../../lib/auth-email";
import { withApiFailure } from "../../../../lib/apiFailure";

async function sendDeletionCode(request: Request) {
  if (!trustedRequestOrigin(request.headers.get("origin"), new URL(request.url).origin, process.env.BETTER_AUTH_URL, process.env.NODE_ENV === "production")) {
    return Response.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
  if (!session?.user.emailVerified) return Response.json({ error: "Sign in with your verified account first." }, { status: 401 });
  const { internalAdapter } = await auth.$context;
  if (await internalAdapter.findCredentialAccount(session.user.id)) return Response.json({ error: "Confirm your password instead." }, { status: 400 });
  const retry = rateLimit("social-delete-email", session.user.id, 3, 15 * 60_000);
  if (retry) return rateLimitResponse(retry);
  const token = randomBytes(16).toString("hex");
  const identifier = `delete-account-${token}`;
  try {
    if (!await internalAdapter.createVerificationValue({ identifier, value: session.user.id, expiresAt: new Date(Date.now() + 10 * 60_000) })) throw new Error("Could not store deletion code.");
    await sendAuthEmail(session.user.email, "Confirm your Cirkit account deletion", `Your account deletion confirmation code is: ${token}\n\nEnter this code in your account settings only if you intend to permanently delete your account. It expires in 10 minutes.`);
    return Response.json({ success: true });
  } catch {
    await internalAdapter.deleteVerificationByIdentifier(identifier).catch(() => undefined);
    return Response.json({ error: "Could not send confirmation email." }, { status: 503 });
  }
}

export const POST = withApiFailure(sendDeletionCode, "Could not send confirmation email. Please try again later.");
