import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginPage } from "../../../components/LoginPage";
import { getCurrentSession, socialAuthEnabled } from "../../../utils/auth";
import { BRAND_NAME } from "../../../lib/brand";

export const metadata: Metadata = {
  title: `Sign in — ${BRAND_NAME}`,
  description: `Sign into your ${BRAND_NAME} circuit workspace`,
};

export default async function LoginRoutePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await getCurrentSession();
  if (session) redirect("/dashboard");
  return <LoginPage initialStep="email" socialEnabled={socialAuthEnabled} oauthError={Boolean((await searchParams).error)} />;
}
