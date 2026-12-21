import { describe, expect, it, vi } from "vitest";
import { LEGAL_VERSION, legalLinks, signupLegalRecord } from "../legal";
import { legalDocuments } from "../../content/legal";

const memory = vi.hoisted(() => ({
  user: [] as Record<string, unknown>[],
  account: [] as Record<string, unknown>[],
  session: [] as Record<string, unknown>[],
  verification: [] as Record<string, unknown>[],
}));
const cleanupAccount = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../db", () => ({ prisma: {} }));
vi.mock("../accountPrivacy", () => ({ removeUnlinkedAccountData: cleanupAccount }));
vi.mock("better-auth/adapters/prisma", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { prismaAdapter: () => memoryAdapter(memory) };
});

describe("legal registration", () => {
  it("registers every legal navigation destination", () => {
    for (const { href } of legalLinks) {
      expect(legalDocuments[href].sections.length).toBeGreaterThan(0);
    }
  });

  it("rejects missing and old acceptance but does not require age information", () => {
    expect(signupLegalRecord(null)).toBeNull();
    expect(signupLegalRecord({})).toBeNull();
    expect(signupLegalRecord({ acceptedTermsVersion: "old" })).toBeNull();
    expect(signupLegalRecord({ acceptedTermsVersion: LEGAL_VERSION })).not.toBeNull();
    expect(signupLegalRecord({ acceptedTermsVersion: LEGAL_VERSION, ageBand: "teen" })).not.toBeNull();
    expect(signupLegalRecord({ acceptedTermsVersion: LEGAL_VERSION, ageBand: "child" })).not.toBeNull();
  });

  it("uses server timestamps instead of client-supplied values", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(signupLegalRecord({ acceptedTermsVersion: LEGAL_VERSION, termsAcceptedAt: "1900-01-01", ageConfirmedAt: "1900-01-01" }, now))
      .toEqual({ termsAcceptedAt: now, termsVersion: LEGAL_VERSION });
  });

  it("enforces signup agreement and password-confirmed, session-scoped account deletion on Better Auth endpoints", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "local-test-only-secret-no-production-data");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "Cirkit <test@example.invalid>");
    vi.stubEnv("GOOGLE_CLIENT_ID", "test-google-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-google-secret");
    vi.stubEnv("GITHUB_CLIENT_ID", "test-github-id");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "test-github-secret");
    const sentCodes = new Map<string, string>();
    vi.stubGlobal("fetch", vi.fn(async (url: string, options: RequestInit) => {
      expect(url).toBe("https://api.resend.com/emails");
      const payload = JSON.parse(String(options.body));
      sentCodes.set(payload.to[0], payload.text.match(/[0-9a-f]{32}|[0-9A-F]{16}/)[0]);
      if (payload.to[0] === "delivery-failed@example.invalid") return Response.json({ error: "mock delivery failure" }, { status: 503 });
      return Response.json({ id: "test-email" });
    }));
    try {
      const { auth } = await import("../../utils/auth");
      const { POST } = await import("../../app/api/signup-verification/route");
      const sendCode = async (email: string) => POST(new Request("http://localhost:3000/api/signup-verification", {
        method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, acceptedTermsVersion: LEGAL_VERSION }),
      }));
      const signin = (email: string) => auth.handler(new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email, password: "local-test-password" }),
      }));
      const signup = (data: Record<string, unknown>) => auth.handler(
        new Request("http://localhost:3000/api/auth/sign-up/email", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
          body: JSON.stringify({ name: "Test User", email: "legal-test@example.invalid", password: "local-test-password", ...data }),
        })
      );
      expect((await signup({})).status).toBe(400);
      expect((await signup({ acceptedTermsVersion: "old" })).status).toBe(400);
      expect(memory.user).toHaveLength(0);
      expect((await signup({ acceptedTermsVersion: LEGAL_VERSION })).status).toBe(400);
      expect((await sendCode("delivery-failed@example.invalid")).status).toBe(503);
      expect(memory.verification).toHaveLength(0);
      expect((await POST(new Request("http://localhost:3000/api/signup-verification", {
        method: "POST", headers: { "Content-Type": "application/json", Origin: "https://untrusted.example" },
        body: JSON.stringify({ email: "legal-test@example.invalid", acceptedTermsVersion: LEGAL_VERSION }),
      }))).status).toBe(403);
      expect((await sendCode("legal-test@example.invalid")).status).toBe(200);
      expect(memory.user).toHaveLength(0);
      expect(memory.account).toHaveLength(0);
      expect(memory.session).toHaveLength(0);
      const verificationCode = sentCodes.get("legal-test@example.invalid");
      expect(verificationCode).toMatch(/^[0-9A-F]{16}$/);
      expect(JSON.stringify(memory.verification)).not.toContain(verificationCode);
      expect((await signup({ acceptedTermsVersion: LEGAL_VERSION, verificationCode: "0000000000000000" })).status).toBe(400);
      expect((await signup({ email: "wrong@example.invalid", acceptedTermsVersion: LEGAL_VERSION, verificationCode })).status).toBe(400);
      expect(memory.user).toHaveLength(0);
      expect((await sendCode("expired@example.invalid")).status).toBe(200);
      const { signupCodeIdentifier } = await import("../auth-email");
      const expiredCode = sentCodes.get("expired@example.invalid")!;
      const expiredRecord = memory.verification.find((row) => row.identifier === signupCodeIdentifier("expired@example.invalid", expiredCode))!;
      expiredRecord.expiresAt = new Date(0);
      expect((await signup({ email: "expired@example.invalid", acceptedTermsVersion: LEGAL_VERSION, verificationCode: expiredCode })).status).toBe(400);
      expect(memory.user).toHaveLength(0);
      const response = await signup({ acceptedTermsVersion: LEGAL_VERSION, verificationCode });
      expect(response.status).toBe(200);
      expect(memory.user).toHaveLength(1);
      expect(memory.user[0].termsVersion).toBe(LEGAL_VERSION);
      expect(memory.user[0].termsAcceptedAt).toBeInstanceOf(Date);
      expect(memory.user[0].ageConfirmedAt).toBeFalsy();
      expect(memory.user[0].emailVerified).toBe(true);
      expect(memory.user[0].username).toBe("test-user");
      expect(memory.session).toHaveLength(0);
      expect((await signup({ acceptedTermsVersion: LEGAL_VERSION, verificationCode })).status).toBe(400);

      const signedIn = await signin("legal-test@example.invalid");
      expect(signedIn.status).toBe(200);
      const cookie = signedIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
      expect((await sendCode("other@example.invalid")).status).toBe(200);
      const secondAccount = await signup({ email: "other@example.invalid", acceptedTermsVersion: LEGAL_VERSION, ageBand: "teen", verificationCode: sentCodes.get("other@example.invalid") });
      expect(secondAccount.status).toBe(200);
      expect(memory.user[1].username).toBe("test-user-2");
      expect(memory.user[1].username).not.toBe(memory.user[0].username);
      expect((await signin("other@example.invalid")).status).toBe(200);
      const otherId = memory.user.find((user) => user.email === "other@example.invalid")?.id;
      const deleteUser = (data: Record<string, unknown>, authenticated = true) =>
        auth.handler(new Request("http://localhost:3000/api/auth/delete-user", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", ...(authenticated ? { Cookie: cookie } : {}) },
          body: JSON.stringify(data),
        }));
      expect((await deleteUser({}, true)).status).toBe(400);
      expect((await deleteUser({ password: "wrong-password" })).status).toBe(400);
      expect((await deleteUser({ password: "local-test-password" }, false)).status).toBe(401);
      expect(memory.user).toHaveLength(2);
      expect(cleanupAccount).not.toHaveBeenCalled();
      const userId = memory.user[0].id;
      const deletion = await deleteUser({ password: "local-test-password", userId: otherId });
      expect(deletion.status).toBe(200);
      expect(cleanupAccount).toHaveBeenCalledWith(userId, "legal-test@example.invalid");
      expect(memory.user.map((user) => user.id)).toEqual([otherId]);
      expect(memory.session.map((session) => session.userId)).toEqual([otherId]);
      expect(memory.account.map((account) => account.userId)).toEqual([otherId]);

      // Exercise the actual Better Auth redirect, state and callback flow with
      // provider responses mocked instead of sending live OAuth requests.
      const context = await auth.$context;
      expect(context.socialProviders.map((provider) => provider.id).sort()).toEqual(["github", "google"]);
      for (const provider of context.socialProviders) {
        let verified = false;
        vi.spyOn(provider, "validateAuthorizationCode").mockResolvedValue({ accessToken: "mock-token" });
        vi.spyOn(provider, "getUserInfo").mockImplementation(async () => ({
          user: { name: "Social User", email: `${provider.id}@example.invalid`, emailVerified: verified },
          data: { id: 123, sub: "social-id" },
        }));
        const begin = (accept: boolean) => auth.handler(new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
          body: JSON.stringify({ provider: provider.id, callbackURL: "/dashboard", errorCallbackURL: "/login", disableRedirect: true, ...(accept ? { additionalData: { acceptedTermsVersion: LEGAL_VERSION } } : {}) }),
        }));
        const callback = async () => {
          const start = await begin(true);
          expect(start.status).toBe(200);
          const url = new URL((await start.json()).url);
          const state = url.searchParams.get("state");
          expect(state).toBeTruthy();
          const cookie = start.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
          return auth.handler(new Request(`http://localhost:3000/api/auth/callback/${provider.id}?code=mock-code&state=${encodeURIComponent(state!)}`, { headers: { Cookie: cookie } }));
        };
        expect((await begin(false)).status).toBe(400);
        const rejected = await callback();
        expect(rejected.headers.get("location")).toContain("error=");
        expect(memory.user.find((user) => user.email === `${provider.id}@example.invalid`)).toBeUndefined();
        verified = true;
        const accepted = await callback();
        expect(accepted.headers.get("location")).toContain("/dashboard");
        const socialUser = memory.user.find((user) => user.email === `${provider.id}@example.invalid`);
        expect(socialUser?.emailVerified).toBe(true);
        expect(socialUser?.termsVersion).toBe(LEGAL_VERSION);
        expect(socialUser?.username).toBe("social-user");
        const socialCookie = accepted.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
        const { POST: sendDeleteCode } = await import("../../app/api/account/social-delete/route");
        expect((await sendDeleteCode(new Request("http://localhost:3000/api/account/social-delete", { method: "POST", headers: { Origin: "http://localhost:3000", Cookie: socialCookie } }))).status).toBe(200);
        const deleteToken = sentCodes.get(`${provider.id}@example.invalid`);
        expect(deleteToken).toMatch(/^[0-9a-f]{32}$/);
        const socialDeletion = await auth.handler(new Request("http://localhost:3000/api/auth/delete-user", {
          method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Cookie: socialCookie },
          body: JSON.stringify({ token: deleteToken }),
        }));
        expect(socialDeletion.status).toBe(200);
        expect(memory.user.find((user) => user.id === socialUser?.id)).toBeUndefined();
      }
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
