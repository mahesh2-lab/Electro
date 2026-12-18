import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { usePathname } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { TopBar } from "../../TopBar";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useSearchParams: () => new URLSearchParams("projectId=demo"),
}));
vi.mock("../../../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: null }) },
}));

describe("Workspace navigation", () => {
  it("provides View immediately even when the toolbar has not mounted", () => {
    vi.mocked(usePathname).mockReturnValue("/editor");
    const html = renderToStaticMarkup(createElement(TopBar));
    expect(html).toContain('aria-label="View docks and layout"');
    expect(html).toContain('href="/schematic?projectId=demo"');
    expect(html).toContain('href="/components?projectId=demo"');
  });

  it.each(["/components", "/schematic"])("omits editor dock controls on %s", path => {
    vi.mocked(usePathname).mockReturnValue(path);
    const html = renderToStaticMarkup(createElement(TopBar));
    expect(html).not.toContain('aria-label="View docks and layout"');
    expect(html).toContain('href="/editor?projectId=demo"');
  });
});
