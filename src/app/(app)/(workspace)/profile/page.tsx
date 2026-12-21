import type { Metadata } from "next";
import Link from "next/link";
import { legalLinks } from "../../../../lib/legal";
import { AccountSettings } from "../../../../components/AccountSettings";
import { BetaSettings } from "../../../../components/BetaSettings";
import { SignOutButton } from "../../../../components/SignOutButton";
import { WorkspaceSettings } from "../../../../components/WorkspaceSettings";
import { PrivacySettings } from "../../../../components/PrivacySettings";
import { getBetaSettings } from "../../../../lib/betaSettings";
import { prisma } from "../../../../lib/db";
import { BRAND_NAME } from "../../../../lib/brand";
import { getDisabledMcuBoardIds } from "../../../../lib/mcuAvailability";

export const metadata: Metadata = {
  title: `Profile & Settings — ${BRAND_NAME}`,
};

const memberDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

export default async function ProfilePage() {
  const { user, settings } = await getBetaSettings();
  const [projectCount, profile, credential] = await Promise.all([
    prisma.project.count({ where: { userId: user.id } }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { username: true },
    }),
    prisma.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } }),
  ]);
  const memberSince = user.createdAt
    ? memberDateFormatter.format(new Date(user.createdAt))
    : "Unknown";

  return (
    <main className="cb-app-page cb-settings-page">
      <div className="cb-settings-container">
        <header className="cb-settings-header">
          <h1>Profile &amp; settings</h1>
          <p>Manage your account details, workspace preferences, and experimental features.</p>
        </header>

        <AccountSettings
          userId={user.id}
          name={user.name || ""}
          username={profile?.username ?? null}
          email={user.email}
          image={user.image}
          emailVerified={Boolean(user.emailVerified)}
          memberSince={memberSince}
          projectCount={projectCount}
        />

        <WorkspaceSettings />

        <BetaSettings userId={user.id} settings={settings} disabledBoardIds={getDisabledMcuBoardIds()} />

        <PrivacySettings email={user.email} hasPassword={Boolean(credential)} />

        <section className="cb-settings-section" aria-labelledby="cb-legal-heading">
          <div className="cb-settings-section-head"><h2 id="cb-legal-heading">Legal &amp; support</h2></div>
          <div className="cb-settings-card">
            {legalLinks.map((link) => (
              <div className="cb-settings-row" key={link.href}>
                <Link className="cb-settings-row-label" href={link.href}>{link.label}</Link>
              </div>
            ))}
          </div>
        </section>

        <section className="cb-settings-section" aria-labelledby="cb-session-heading">
          <div className="cb-settings-section-head">
            <h2 id="cb-session-heading">Session</h2>
          </div>
          <div className="cb-settings-card">
            <div className="cb-settings-row">
              <div className="cb-settings-row-info">
                <span className="cb-settings-row-label">Sign out</span>
                <p className="cb-settings-row-desc">
                  End your active session on this browser.
                </p>
              </div>
              <div className="cb-settings-session-action">
                <SignOutButton />
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
