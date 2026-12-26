"use server";

import { revalidatePath } from "next/cache";
import { betaOptions, isBetaOption, type BetaPreferences } from "../../../../components/betaOptions";
import { prisma } from "../../../../lib/db";
import { captureSentryException } from "../../../../lib/sentry";
import { getCurrentSession } from "../../../../utils/auth";
import { USERNAME_PATTERN } from "../../../../lib/username";

export async function saveBetaSettings(accountId: string, input: BetaPreferences | null) {
  const session = await getCurrentSession();
  if (!session || session.user.id !== accountId) {
    return { error: "Your session changed. Reload the page and try again." };
  }
  const userId = session.user.id;
  try {
    if (input === null) {
      await prisma.betaSettings.deleteMany({ where: { userId } });
    } else {
      if (
        typeof input?.enabled !== "boolean" ||
        !Array.isArray(input.options) ||
        input.options.length > betaOptions.length ||
        !input.options.every(isBetaOption)
      ) {
        return { error: "Invalid beta settings. Reload the page and try again." };
      }
      const data = { enabled: input.enabled, options: [...new Set(input.options)] };
      await prisma.betaSettings.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
    }
  } catch (error) {
    console.error("Failed to save beta preferences", error);
    captureSentryException(error, { area: "server-action", route: "/profile#saveBetaSettings" });
    return { error: "Couldn’t update beta settings. Please try again." };
  }
  revalidatePath("/profile");
  revalidatePath("/editor");
  return { error: null };
}

export async function updateProfileName(accountId: string, rawName: string) {
  const session = await getCurrentSession();
  if (!session || session.user.id !== accountId) {
    return { error: "Your session changed. Reload the page and try again.", name: null };
  }
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) {
    return { error: "Display name cannot be empty.", name: null };
  }
  if (name.length > 80) {
    return { error: "Display name must be 80 characters or fewer.", name: null };
  }
  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name },
    });
  } catch (error) {
    console.error("Failed to update display name", error);
    captureSentryException(error, { area: "server-action", route: "/profile#updateProfileName" });
    return { error: "Couldn’t update your name. Please try again.", name: null };
  }
  revalidatePath("/profile");
  return { error: null, name };
}

export async function updateUsername(accountId: string, rawUsername: string) {
  const session = await getCurrentSession();
  if (!session || session.user.id !== accountId) {
    return { error: "Your session changed. Reload the page and try again.", username: null };
  }
  const normalized =
    typeof rawUsername === "string"
      ? rawUsername.trim().replace(/^@+/, "").toLowerCase()
      : "";

  if (normalized && (normalized.length < 3 || normalized.length > 24)) {
    return { error: "Username must be between 3 and 24 characters.", username: null };
  }
  if (normalized && !USERNAME_PATTERN.test(normalized)) {
    return {
      error: "Use lowercase letters, numbers, hyphens, or underscores.",
      username: null,
    };
  }

  const nextUsername = normalized || null;
  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { username: nextUsername },
    });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "P2002") {
      return { error: "That username is already taken.", username: null };
    }
    console.error("Failed to update username", error);
    captureSentryException(error, { area: "server-action", route: "/profile#updateUsername" });
    return { error: "Couldn’t update your username. Please try again.", username: null };
  }
  revalidatePath("/profile");
  return { error: null, username: nextUsername };
}
