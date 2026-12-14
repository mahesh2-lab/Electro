import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { UserRound } from "lucide-react";
import { auth } from "../../../utils/auth";

export const metadata: Metadata = {
  title: "Profile & Settings — CircuitBench",
};

export default async function ProfilePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return (
    <main className="cb-app-page">
        <section className="cb-profile-card" aria-labelledby="cb-profile-title">
          <div className="cb-profile-icon" aria-hidden="true">
            <UserRound size={22} strokeWidth={1.7} />
          </div>
          <div>
            <h2 id="cb-profile-title">Account</h2>
            <dl>
              <div>
                <dt>Name</dt>
                <dd>{session.user.name || "Not provided"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{session.user.email}</dd>
              </div>
            </dl>
          </div>
        </section>
    </main>
  );
}
