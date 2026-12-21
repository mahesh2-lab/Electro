import { describe, expect, it, vi } from "vitest";
import { providerAvatar, safeAvatarImage } from "../avatar";
import { dicebearAvatar } from "../avatar-server";

describe("profile avatars", () => {
  it("uses a stable opaque seed without exposing the email", () => {
    const avatar = dicebearAvatar("Alice@example.com", "test-secret");
    expect(avatar).toBe(dicebearAvatar(" alice@example.com ", "test-secret"));
    expect(avatar).not.toContain("alice");
    expect(avatar).not.toBe(dicebearAvatar("bob@example.com", "test-secret"));
    expect(safeAvatarImage(avatar)).toBe(avatar);
  });

  it.each(["http://avatars.githubusercontent.com/u/123", "https://evil.example/avatar", "https://avatars.githubusercontent.com.evil.example/u/1", "data:image/svg+xml,example", "https://user:pass@avatars.githubusercontent.com/u/123"])("rejects unsafe image %s", (url) => {
    expect(providerAvatar(url)).toBeNull();
    expect(safeAvatarImage(url)).toBeNull();
  });

  it("supports a configured self-hosted DiceBear HTTPS endpoint", () => {
    vi.stubEnv("NEXT_PUBLIC_DICEBEAR_AVATAR_ENDPOINT", "https://avatars.example.com/9.x/bottts/svg");
    try {
      const avatar = dicebearAvatar("alice@example.com", "test-secret");
      expect(avatar).toMatch(/^https:\/\/avatars\.example\.com\/9\.x\/bottts\/svg\?seed=/);
      expect(safeAvatarImage(avatar)).toBe(avatar);
      expect(safeAvatarImage(`${avatar}&extra=1`)).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
