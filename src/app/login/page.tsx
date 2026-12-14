import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginPage } from "../../components/LoginPage";
import { auth } from "../../utils/auth";

export const metadata: Metadata = {
  title: "Sign in — CircuitBench",
  description: "Sign into your CircuitBench electronics design & simulation bench",
};

export default async function LoginRoutePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/dashboard");
  return <LoginPage initialStep="email" />;
}
