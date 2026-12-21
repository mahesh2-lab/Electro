import "server-only";
import { cache } from "react";
import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { prisma } from "../lib/db";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, addOAuthServerContext, createAuthMiddleware, getAuthoritativeSessionFromCtx, getOAuthState } from "better-auth/api";
import { signupLegalRecord } from "../lib/legal";
import { removeUnlinkedAccountData } from "../lib/accountPrivacy";
import { isSignupChallenge, matchesSignupCode, signupCodeIdentifier } from "../lib/auth-email";
import { rateLimit } from "../lib/apiSecurity";
import { generateUsername } from "../lib/username";
import { providerAvatar } from "../lib/avatar";
import { dicebearAvatar } from "../lib/avatar-server";

// OAuth validation receives the verified provider profile, while the after hook
// runs only once authentication has issued a session. Keep the photo request-local.
const oauthPhotos = new WeakMap<object, string | null>();

const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET;
const github = process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET;
export const socialAuthEnabled = { google: Boolean(google), github: Boolean(github) };

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: false,
  },
  socialProviders: {
    ...(google ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, requireEmailVerification: true } } : {}),
    ...(github ? { github: { clientId: process.env.GITHUB_CLIENT_ID!, clientSecret: process.env.GITHUB_CLIENT_SECRET!, requireEmailVerification: true } } : {}),
  },
  onAPIError: { errorURL: "/login" },
  rateLimit: {
    customRules: { "/delete-user": { window: 60, max: 5 } },
  },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path === "/sign-up/email") {
        const legalRecord = signupLegalRecord(context.body);
        if (!legalRecord) throw new APIError("BAD_REQUEST", { message: "Accept the current Terms of Service to register." });
        const email = String(context.body.email).trim().toLowerCase();
        const code = context.body.verificationCode;
        const challenge = context.body.verificationChallenge;
        if (rateLimit("signup-code", email, 5, 10 * 60_000) || rateLimit("signup-code-global", "all", 300)) throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Please try again later." });
        const invalid = () => new APIError("BAD_REQUEST", { message: "Invalid or expired verification code. Enter the latest six-digit code or request a new one." });
        if (typeof code !== "string" || !/^\d{6}$/.test(code) || !isSignupChallenge(challenge)) throw invalid();
        const { internalAdapter, secret } = context.context;
        const identifier = signupCodeIdentifier(email, challenge, secret);
        const record = await internalAdapter.findVerificationValue(identifier);
        if (!record || !matchesSignupCode(record.value, identifier, code, secret)) throw invalid();
        if (!await internalAdapter.consumeVerificationValue(identifier)) {
          throw invalid();
        }
        // Better Auth returns a synthetic success for duplicate emails when
        // requireEmailVerification is enabled. Recover legacy unverified users
        // only after both their OTP and existing password have been proven.
        const existing = await internalAdapter.findUserByEmail(email);
        if (existing) {
          if (existing.user.emailVerified) throw new APIError("CONFLICT", { code: "VERIFIED_ACCOUNT_EXISTS", message: "An account already exists for this email. Please sign in instead." });
          const credential = await internalAdapter.findCredentialAccount(existing.user.id);
          if (!credential?.password || typeof context.body.password !== "string" || !await context.context.password.verify({ hash: credential.password, password: context.body.password })) {
            throw new APIError("BAD_REQUEST", { message: "Use the original password to finish verifying your existing account." });
          }
          await internalAdapter.updateUser(existing.user.id, { ...legalRecord, emailVerified: true });
        }
      }
      if (context.path === "/sign-in/social") {
        if (!signupLegalRecord(context.body?.additionalData)) throw new APIError("BAD_REQUEST", { message: "Accept the current Terms of Service to continue." });
        await addOAuthServerContext({ acceptedTermsVersion: context.body.additionalData.acceptedTermsVersion });
      }
      if (context.path === "/delete-user") {
        if (context.body?.token) {
          const session = await getAuthoritativeSessionFromCtx(context);
          if (!session || !session.user.emailVerified || await context.context.internalAdapter.findCredentialAccount(session.user.id)) {
            throw new APIError("BAD_REQUEST", { message: "Confirm your current password to delete your account." });
          }
        } else if (typeof context.body?.password !== "string" || !context.body.password) {
          throw new APIError("BAD_REQUEST", { message: "Confirm your current password to delete your account." });
        }
      }
      if (context.path === "/delete-user/callback") {
        throw new APIError("BAD_REQUEST", { message: "Use password-confirmed deletion in your account settings." });
      }
    }),
    after: createAuthMiddleware(async (context) => {
      const user = context.context.newSession?.user;
      const emailLogin = context.path === "/sign-in/email";
      if (!user || (!emailLogin && !oauthPhotos.has(context.context))) return;
      const image = (emailLogin ? null : oauthPhotos.get(context.context)) || dicebearAvatar(user.email, context.context.secret);
      if (image !== user.image) await context.context.internalAdapter.updateUser(user.id, { image });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          if (!context) return false;
          const emailSignup = context.path === "/sign-up/email";
          const record = signupLegalRecord(emailSignup ? context.body : (await getOAuthState())?.serverContext);
          if (!record || (!emailSignup && !user.emailVerified)) return false;
          const username = await generateUsername(user.name, async (candidate) => Boolean(await context.context.adapter.findOne({
            model: "user", where: [{ field: "username", value: candidate }],
          })));
          const image = (!emailSignup && providerAvatar(user.image)) || dicebearAvatar(user.email, context.context.secret);
          return { data: { ...record, username, emailVerified: true, image } };
        },
      },
    },
  },
  user: {
    validateUserInfo: ({ user, source }, context) => {
      if (source.method === "oauth") {
        if (user.emailVerified !== true) return { error: "email_not_verified" };
        oauthPhotos.set(context.context, providerAvatar(user.image));
      }
    },
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => removeUnlinkedAccountData(user.id, user.email),
    },
    additionalFields: {
      username: { type: "string", required: false, input: false, unique: true },
      termsAcceptedAt: { type: "date", required: false, input: false },
      termsVersion: { type: "string", required: false, input: false },
    },
  },
});

export const getCurrentSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});
