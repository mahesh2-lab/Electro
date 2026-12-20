export function productionSiteOrigin(value = process.env.BETTER_AUTH_URL): string | null {
  try {
    const parsed = new URL(value ?? "");
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.search && !parsed.hash && parsed.pathname === "/" ? parsed.origin : null;
  } catch { return null; }
}
