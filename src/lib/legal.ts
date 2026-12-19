export const LEGAL_VERSION = "2026-12-20-draft.1";
export const LEGAL_OWNER = "Mahesh Chopade";
export const LEGAL_EMAIL = "mahesh.chopade.tech@gmail.com";

export const legalLinks = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/acceptable-use", label: "Acceptable Use" },
  { href: "/disclaimer", label: "Simulation Disclaimer" },
  { href: "/community-guidelines", label: "Community Guidelines" },
  { href: "/copyright", label: "Copyright & Licensing" },
  { href: "/contact", label: "Contact" },
] as const;

export type LegalPath = (typeof legalLinks)[number]["href"];

export function signupLegalRecord(input: unknown, now = new Date()) {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  if (body.acceptedTermsVersion !== LEGAL_VERSION || body.ageBand !== "adult") {
    return null;
  }
  return {
    termsAcceptedAt: now,
    termsVersion: LEGAL_VERSION,
    ageConfirmedAt: now,
  };
}
