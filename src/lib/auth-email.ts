import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const SIGNUP_CODE_LIFETIME = 10 * 60;

export function generateSignupCode() {
  return randomBytes(8).toString("hex").toUpperCase();
}

export function signupCodeIdentifier(email: string, code: string) {
  return `signup:${createHash("sha256").update(JSON.stringify([email.trim().toLowerCase(), code.trim().toUpperCase()])).digest("hex")}`;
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
