import "server-only";
import { prisma } from "./db";

/** Only allowlisted fields are retrieved. Credential hashes and session/OAuth tokens
 * must never enter the export, even temporarily. */
export async function exportAccountData(userId: string) {
  const [account, reports] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, username: true, emailVerified: true,
        image: true, createdAt: true, updatedAt: true,
        termsAcceptedAt: true, termsVersion: true, ageConfirmedAt: true,
        projects: {
          select: {
            id: true, name: true, parts: true, wires: true, notes: true,
            viewport: true, visibility: true, license: true, publishedAt: true, moderatedAt: true,
            forkedFromId: true, forkedFromOwnerName: true, updatedAt: true,
          },
          orderBy: { updatedAt: "desc" },
        },
        betaSettings: { select: { enabled: true, options: true } },
        consentRecords: { select: { purpose: true, policyVersion: true, granted: true, createdAt: true } },
        sessions: {
          select: { createdAt: true, updatedAt: true, expiresAt: true, ipAddress: true, userAgent: true },
        },
        accounts: { select: { providerId: true, accountId: true, createdAt: true, updatedAt: true } },
      },
    }),
    prisma.contentReport.findMany({
      where: { reporterId: userId },
      select: { projectId: true, reason: true, details: true, status: true, createdAt: true, resolvedAt: true },
    }),
  ]);
  return account ? { formatVersion: 1, exportedAt: new Date().toISOString(), account, reports } : null;
}

/** Better Auth and the existing foreign keys remove the user, projects, accounts,
 * sessions and consent records. Clean up the unlinked records first. */
export async function removeUnlinkedAccountData(userId: string, email: string) {
  await prisma.$transaction(async (tx) => {
    const projects = await tx.project.findMany({ where: { userId }, select: { id: true } });
    await tx.contentReport.deleteMany({
      where: {
        OR: [{ reporterId: userId }, { projectId: { in: projects.map((project) => project.id) } }],
      },
    });
    await tx.contentReport.updateMany({ where: { resolvedBy: userId }, data: { resolvedBy: null } });
    await tx.verification.deleteMany({ where: { OR: [{ identifier: email }, { identifier: userId }, { value: userId }] } });
  });
}
