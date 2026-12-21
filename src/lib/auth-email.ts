import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const SIGNUP_CODE_LIFETIME = 10 * 60;

export function generateSignupCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function generateSignupChallenge() {
  return randomBytes(16).toString("hex");
}

export function isSignupChallenge(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

export function signupCodeIdentifier(email: string, challenge: string, secret: string) {
  return `signup:${createHmac("sha256", secret).update(JSON.stringify(["signup", email.trim().toLowerCase(), challenge])).digest("hex")}`;
}

export function signupCodeDigest(identifier: string, code: string, secret: string) {
  return createHmac("sha256", secret).update(JSON.stringify([identifier, code])).digest("hex");
}

export function matchesSignupCode(stored: string, identifier: string, code: string, secret: string) {
  if (!/^[a-f0-9]{64}$/.test(stored)) return false;
  return timingSafeEqual(Buffer.from(stored, "hex"), Buffer.from(signupCodeDigest(identifier, code, secret), "hex"));
}

export async function sendAuthEmail(to: string, subject: string, message: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Email delivery is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text: message }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Email delivery failed. Please try again.");
}
