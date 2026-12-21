import "server-only";
import { cache } from "react";
import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { prisma } from "../lib/db";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, addOAuthServerContext, createAuthMiddleware, getAuthoritativeSessionFromCtx, getOAuthState } from "better-auth/api";
import { signupLegalRecord } from "../lib/legal";
import { removeUnlinkedAccountData } from "../lib/accountPrivacy";
import { sendAuthEmail, signupCodeIdentifier } from "../lib/auth-email";
import { rateLimit } from "../lib/apiSecurity";
import { generateUsername } from "../lib/username";

const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET;
const github = process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET;
export const socialAuthEnabled = { google: Boolean(google), github: Boolean(github) };

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: true,
    sendVerificationEmail: async ({ user, url }) => sendAuthEmail(user.email, "Verify your Cirkit email", `Verify your email address to sign in to Cirkit:\n${url}\n\nIf you did not request this, ignore this email.`),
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
      if (context.path === "/sign-up/email" && !signupLegalRecord(context.body)) {
        throw new APIError("BAD_REQUEST", {
          message: "Accept the current Terms of Service to register.",
        });
      }
      if (context.path === "/sign-up/email") {
        const email = String(context.body.email).trim().toLowerCase();
        const code = context.body.verificationCode;
        if (rateLimit("signup-code", email, 10, 10 * 60_000)) throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Please try again later." });
        if (typeof code !== "string" || !/^[0-9a-f]{16}$/i.test(code.trim()) ||
          !await context.context.internalAdapter.consumeVerificationValue(signupCodeIdentifier(email, code))) {
          throw new APIError("BAD_REQUEST", { message: "Enter a valid, unused verification code from your email." });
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
          return { data: { ...record, username, emailVerified: true } };
        },
      },
    },
  },
  user: {
    validateUserInfo: ({ user, source }) => {
      if (source.method === "oauth" && user.emailVerified !== true) return { error: "email_not_verified" };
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
