import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { prisma } from "../lib/db";
import { prismaAdapter } from "better-auth/adapters/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  emailAndPassword: { enabled: true },
});

export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}
