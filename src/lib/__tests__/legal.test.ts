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
    try {
      const { auth } = await import("../../utils/auth");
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
      const response = await signup({ acceptedTermsVersion: LEGAL_VERSION });
      expect(response.status).toBe(200);
      expect(memory.user).toHaveLength(1);
      expect(memory.user[0].termsVersion).toBe(LEGAL_VERSION);
      expect(memory.user[0].termsAcceptedAt).toBeInstanceOf(Date);
      expect(memory.user[0].ageConfirmedAt).toBeFalsy();

      const cookie = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
      const secondAccount = await signup({ email: "other@example.invalid", acceptedTermsVersion: LEGAL_VERSION, ageBand: "teen" });
      expect(secondAccount.status).toBe(200);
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
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
