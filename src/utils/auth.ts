import "server-only";
import { cache } from "react";
import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { prisma } from "../lib/db";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { signupLegalRecord } from "../lib/legal";
import { removeUnlinkedAccountData } from "../lib/accountPrivacy";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  emailAndPassword: { enabled: true },
  rateLimit: {
    customRules: { "/delete-user": { window: 60, max: 5 } },
  },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path === "/sign-up/email" && !signupLegalRecord(context.body)) {
        throw new APIError("BAD_REQUEST", {
          message: "Accept the current terms and confirm you are 18 or older to register. Under-18 registration is not yet available.",
        });
      }
      if (context.path === "/delete-user" &&
        (typeof context.body?.password !== "string" || !context.body.password || context.body.token)) {
        throw new APIError("BAD_REQUEST", { message: "Confirm your current password to delete your account." });
      }
      if (context.path === "/delete-user/callback") {
        throw new APIError("BAD_REQUEST", { message: "Use password-confirmed deletion in your account settings." });
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (_user, context) => {
          const record = signupLegalRecord(context?.body);
          if (!record) return false;
          return { data: record };
        },
      },
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => removeUnlinkedAccountData(user.id, user.email),
    },
    additionalFields: {
      termsAcceptedAt: { type: "date", required: false, input: false },
      termsVersion: { type: "string", required: false, input: false },
      ageConfirmedAt: { type: "date", required: false, input: false },
    },
  },
});

export const getCurrentSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});
