import "server-only";
import { redirect } from "next/navigation";
import { getCurrentSession } from "../utils/auth";
import { prisma } from "./db";
import { isBetaOption } from "../components/betaOptions";

export async function getBetaSettings() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const saved = await prisma.betaSettings.findUnique({
    where: { userId: session.user.id },
    select: { enabled: true, options: true },
  });
  return {
    user: session.user,
    settings: saved && { enabled: saved.enabled, options: saved.options.filter(isBetaOption) },
  };
}
