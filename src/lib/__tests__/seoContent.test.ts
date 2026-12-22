import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import HomePage from "../../app/(landing)/page";
import { SeoGuidePage } from "../../components/SeoGuidePage";
import { LegalPage, legalMetadata } from "../../components/LegalPage";
import { interactiveTutorialGuides, seoGuides, tutorialGuides, tutorialHub } from "../../content/seoGuides";
import { legalLinks } from "../legal";
import { guideStructuredData, siteUrl } from "../seo";

vi.mock("../../utils/auth", () => ({ getCurrentSession: async () => null }));

describe("server-rendered search content", () => {
  it("renders the anonymous homepage with a single H1 and all guide links before hydration", async () => {
    const html = renderToStaticMarkup(await HomePage());
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    for (const guide of seoGuides.filter((guide) => !tutorialGuides.includes(guide) || interactiveTutorialGuides.includes(guide))) expect(html).toContain(`href="${guide.path}"`);
    expect(html).toContain('aria-labelledby="hero-ill-t hero-ill-d"');
    expect(html).toContain("<noscript>");
    expect(html).toContain("[data-scroll-reveal]");
  });

  it("links every tutorial from the public hub", () => {
    const html = renderToStaticMarkup(createElement(SeoGuidePage, { guide: tutorialHub }));
    for (const guide of tutorialGuides) expect(html).toContain(`href="${guide.path}"`);
  });

  it.each(seoGuides)("renders an H1, visible citations and crawlable related links for $path", (guide) => {
    const html = renderToStaticMarkup(createElement(SeoGuidePage, { guide }));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(guide.heading);
    expect(html).toContain('href="/"');
    for (const reference of guide.references ?? []) {
      expect(new URL(reference.url).protocol).toBe("https:");
      expect(html).toContain(`href="${reference.url}"`);
    }
    if (tutorialGuides.includes(guide)) {
      expect(guide.references?.length).toBeGreaterThan(0);
      expect(guideStructuredData(guide)).toMatchObject({
        mainEntity: { citation: guide.references?.map((reference) => reference.url) },
      });
      expect(html.toLowerCase()).toContain('datetime="2026-12-21"');
      if (!interactiveTutorialGuides.includes(guide)) expect(html).not.toContain('href="/learn/');
    }
    for (const section of guide.sections) for (const link of section.links ?? []) {
      expect([...seoGuides.map((item) => item.path), ...legalLinks.map((item) => item.href)]).toContain(link.path);
      expect(html).toContain(`href="${link.path}"`);
    }
  });

  it.each(legalLinks)("keeps $href visible but excluded from indexing", ({ href }) => {
    const html = renderToStaticMarkup(createElement(LegalPage, { path: href }));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("Pre-launch draft");
    expect(legalMetadata(href)).toMatchObject({
      robots: { index: false, follow: true },
      alternates: { canonical: siteUrl(href) },
    });
  });
});
