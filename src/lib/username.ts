import "server-only";
import { randomInt } from "node:crypto";

export const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{1,22}[a-z0-9])?$/;

export async function generateUsername(name: string, isTaken: (username: string) => Promise<boolean>) {
  const normalized = name.normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/, "") || "user";
  const base = normalized.length < 3 ? `${normalized}-user` : normalized;

  if (!await isTaken(base)) return base;

  const withSuffix = (suffix: number) => {
    const number = `-${suffix}`;
    return `${base.slice(0, 24 - number.length).replace(/-+$/, "")}${number}`;
  };

  // Prefer short, readable handles over random character strings.
  for (let number = 2; number <= 10; number++) {
    const username = withSuffix(number);
    if (!await isTaken(username)) return username;
  }

  // Avoid a long series of database queries for very common names.
  for (let attempt = 0; attempt < 5; attempt++) {
    const username = withSuffix(randomInt(1000, 10000));
    if (!await isTaken(username)) return username;
  }
  throw new Error("Unable to allocate a unique username.");
}
