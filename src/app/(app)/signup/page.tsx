import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginPage } from "../../../components/LoginPage";
import { getCurrentSession } from "../../../utils/auth";
import { BRAND_NAME } from "../../../lib/brand";

export const metadata: Metadata = {
  title: `Create account — ${BRAND_NAME}`,
  description: `Create an account to save and revisit your ${BRAND_NAME} work.`,
};

export default async function SignupRoutePage() {
  const session = await getCurrentSession();
  if (session) redirect("/dashboard");
  return <LoginPage initialStep="signup" />;
}
