import { describe, expect, it, vi } from "vitest";
import { generateUsername, USERNAME_PATTERN } from "../username";

describe("automatic usernames", () => {
  it.each([
    ["Mahesh Chopade", "mahesh-chopade"],
    ["  José  Álvarez! ", "jose-alvarez"],
    ["महेश", "user"],
    ["", "user"],
    ["A very long display name", "a-very-long-display-name"],
    ["Li", "li-user"],
  ])("normalizes %s", async (name, base) => {
    const username = await generateUsername(name, async () => false);
    expect(username).toBe(base);
    expect(username).toMatch(USERNAME_PATTERN);
    expect(username.length).toBeLessThanOrEqual(24);
  });

  it("tries another candidate when a username is taken", async () => {
    const isTaken = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const username = await generateUsername("Test User", isTaken);
    expect(isTaken).toHaveBeenCalledTimes(2);
    expect(username).toBe("test-user-2");
  });

  it("uses the next available number and respects the length limit", async () => {
    const isTaken = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const username = await generateUsername("A very long display name", isTaken);
    expect(username).toBe("a-very-long-display-na-3");
    expect(username.length).toBeLessThanOrEqual(24);
    expect(username).toMatch(USERNAME_PATTERN);
  });

  it("falls back to a short numeric suffix for common names", async () => {
    let attempts = 0;
    const username = await generateUsername("Test User", async () => ++attempts <= 10);
    expect(username).toMatch(/^test-user-\d{4}$/);
  });

  it("fails closed after repeated collisions", async () => {
    const isTaken = vi.fn().mockResolvedValue(true);
    await expect(generateUsername("Test User", isTaken)).rejects.toThrow("Unable to allocate");
    expect(isTaken).toHaveBeenCalledTimes(15);
  });
});
