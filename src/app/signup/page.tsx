import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginPage } from "../../components/LoginPage";
import { auth } from "../../utils/auth";

export const metadata: Metadata = {
  title: "Create account — CircuitBench",
  description: "Create an account to save and revisit your CircuitBench work.",
};

export default async function SignupRoutePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/dashboard");
  return <LoginPage initialStep="signup" />;
}
