const PHOTO_HOSTS = new Set(["avatars.githubusercontent.com", "lh3.googleusercontent.com", "lh4.googleusercontent.com", "lh5.googleusercontent.com", "lh6.googleusercontent.com"]);

const DEFAULT_DICEBEAR_ENDPOINT = "https://api.dicebear.com/9.x/bottts/svg";

export function dicebearEndpoint() {
  const configured = process.env.NEXT_PUBLIC_DICEBEAR_AVATAR_ENDPOINT;
  if (!configured) return DEFAULT_DICEBEAR_ENDPOINT;
  try {
    const url = new URL(configured);
    if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash) return url.href;
  } catch { /* Invalid deployment setting: fall back to the default. */ }
  return DEFAULT_DICEBEAR_ENDPOINT;
}

export function providerAvatar(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || !PHOTO_HOSTS.has(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function safeAvatarImage(value: string | null | undefined): string | null {
  if (!value) return null;
  const prefix = `${dicebearEndpoint()}?seed=`;
  return providerAvatar(value) || (value.startsWith(prefix) && /^[a-f0-9]{32}$/.test(value.slice(prefix.length)) ? value : null);
}
