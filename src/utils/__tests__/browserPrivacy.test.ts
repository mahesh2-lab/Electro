import { afterEach, describe, expect, it, vi } from "vitest";
import { clearCirkitBrowserData } from "../browserPrivacy";

function storage(entries: [string, string][]) {
  const map = new Map(entries);
  return {
    map,
    get length() { return map.size; },
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => map.delete(key),
  };
}

describe("browser privacy cleanup", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("clears account data without wiping other site data or preferences", () => {
    const localStorage = storage([["cirkit:completed-lessons:v1", "[]"], ["circuitbench:sfx-enabled:v1", "true"], ["other-app", "keep"]]);
    const sessionStorage = storage([["cirkit:firmware:p1", "source"], ["other", "keep"], ["cirkit:firmware:p2", "source"]]);
    vi.stubGlobal("window", { localStorage, sessionStorage });
    clearCirkitBrowserData();
    expect([...localStorage.map.keys()]).toEqual(["circuitbench:sfx-enabled:v1", "other-app"]);
    expect([...sessionStorage.map.keys()]).toEqual(["other"]);
    clearCirkitBrowserData(true);
    expect([...localStorage.map.keys()]).toEqual(["other-app"]);
  });

  it("does not throw when browser access is blocked", () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new Error("blocked"); },
      get sessionStorage() { throw new Error("blocked"); },
    });
    expect(() => clearCirkitBrowserData(true)).not.toThrow();
  });
});
