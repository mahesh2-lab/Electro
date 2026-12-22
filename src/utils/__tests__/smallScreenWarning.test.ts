import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SmallScreenWarning } from "../../components/SmallScreenWarning";
import {
  SMALL_SCREEN_ACK_KEY,
  SMALL_SCREEN_QUERY,
  rememberSmallScreenAcknowledgement,
  shouldShowSmallScreenWarning,
  subscribeToScreenSize,
} from "../smallScreenWarning";

function mockBrowser(matches: boolean, unavailable = false) {
  const storage = new Map<string, string>();
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();
  const matchMedia = vi.fn(() => ({ matches, addEventListener, removeEventListener }));
  vi.stubGlobal("window", {
    matchMedia,
    get sessionStorage() {
      if (unavailable) throw new Error("Storage disabled");
      return {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      };
    },
  });
  return { storage, matchMedia, addEventListener, removeEventListener };
}

afterEach(() => vi.unstubAllGlobals());

describe("small-screen confirmation", () => {
  it("renders no blocking dialog during server rendering", () => {
    expect(renderToStaticMarkup(createElement(SmallScreenWarning))).toBe("");
  });

  it("does not warn on a sufficiently large viewport", () => {
    const { matchMedia } = mockBrowser(false);
    expect(shouldShowSmallScreenWarning()).toBe(false);
    expect(matchMedia).toHaveBeenCalledWith(SMALL_SCREEN_QUERY);
  });

  it("warns on small screens until the current tab acknowledges", () => {
    const { storage } = mockBrowser(true);
    expect(shouldShowSmallScreenWarning()).toBe(true);
    rememberSmallScreenAcknowledgement();
    expect(storage.get(SMALL_SCREEN_ACK_KEY)).toBe("1");
    expect(shouldShowSmallScreenWarning()).toBe(false);
  });

  it("handles blocked storage without throwing", () => {
    mockBrowser(true, true);
    expect(shouldShowSmallScreenWarning()).toBe(true);
    expect(() => rememberSmallScreenAcknowledgement()).not.toThrow();
  });

  it("subscribes and unsubscribes to viewport changes", () => {
    const { addEventListener, removeEventListener } = mockBrowser(true);
    const onChange = vi.fn();
    const unsubscribe = subscribeToScreenSize(onChange);
    expect(addEventListener).toHaveBeenCalledWith("change", onChange);
    unsubscribe();
    expect(removeEventListener).toHaveBeenCalledWith("change", onChange);
  });
});
