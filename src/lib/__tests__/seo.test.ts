import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "../../app/robots";
import sitemap from "../../app/sitemap";
import { circuitLessons } from "../../content/lessons";
import { interactiveTutorialGuides, tutorialGuides } from "../../content/seoGuides";
import { PUBLIC_SITE_ORIGIN, guideIllustration, guideStructuredData, homeSeo, homeStructuredData, publicPageMetadata, publicSeoPages, searchIndexingEnabled, serializeStructuredData, shareSlug, siteUrl, SEO_REVIEW_DATE } from "../seo";
import manifest from "../../app/manifest";

afterEach(() => vi.unstubAllEnvs());

describe("SEO launch controls", () => {
  it("requires the explicit production origin and launch flag", () => {
    vi.stubEnv("BETTER_AUTH_URL", PUBLIC_SITE_ORIGIN);
    vi.stubEnv("ENABLE_SEARCH_INDEXING", "false");
    expect(searchIndexingEnabled()).toBe(false);
    expect(sitemap()).toEqual([]);
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
    expect(publicPageMetadata(homeSeo).robots).toEqual({ index: false, follow: false });
    vi.stubEnv("ENABLE_SEARCH_INDEXING", "true");
    vi.stubEnv("BETTER_AUTH_URL", "https://staging.heymahesh.in");
    expect(searchIndexingEnabled()).toBe(false);
    expect(sitemap()).toEqual([]);
  });

  it("publishes only public pages at the approved canonical origin", () => {
    vi.stubEnv("BETTER_AUTH_URL", PUBLIC_SITE_ORIGIN);
    vi.stubEnv("ENABLE_SEARCH_INDEXING", "true");
    expect(searchIndexingEnabled()).toBe(true);
    expect(sitemap().map((page) => page.url)).toEqual(publicSeoPages.map((page) => siteUrl(page.path)));
    expect(sitemap()).toHaveLength(15);
    expect(sitemap()[0].images).toHaveLength(10);
    for (const page of publicSeoPages.slice(1)) {
      const illustration = guideIllustration(page.path);
      expect(sitemap().find((entry) => entry.url === siteUrl(page.path))?.images).toEqual(illustration ? [siteUrl(illustration.image.src)] : undefined);
    }
    expect(sitemap().every((entry) => entry.lastModified === SEO_REVIEW_DATE)).toBe(true);
    expect(robots().sitemap).toBe(siteUrl("/sitemap.xml"));
    expect(publicPageMetadata(homeSeo).robots).toEqual({ index: true, follow: true });
  });

  it("provides unique, concise metadata and canonical URLs", () => {
    expect(new Set(publicSeoPages.map((page) => page.title)).size).toBe(publicSeoPages.length);
    expect(new Set(publicSeoPages.map((page) => page.description)).size).toBe(publicSeoPages.length);
    expect(new Set(publicSeoPages.map((page) => shareSlug(page.path))).size).toBe(publicSeoPages.length);
    for (const page of publicSeoPages) {
      expect(page.title.length).toBeLessThanOrEqual(60);
      expect(page.description.length).toBeLessThanOrEqual(155);
      expect(publicPageMetadata(page).alternates?.canonical).toBe(siteUrl(page.path));
    }
  });

  it("maps every public lesson to an existing interactive lesson", () => {
    expect(interactiveTutorialGuides.map((guide) => guide.path.split("/").pop())).toEqual(circuitLessons.map((lesson) => lesson.slug));
  });

  it("provides article metadata only for tutorial articles and valid app icons", () => {
    for (const guide of tutorialGuides) {
      expect(publicPageMetadata(guide).openGraph).toMatchObject({ type: "article" });
      expect(guideStructuredData(guide)).toMatchObject({ url: siteUrl(guide.path), mainEntity: { "@type": "Article", headline: guide.heading } });
    }
    expect(publicPageMetadata(homeSeo).openGraph).toMatchObject({ type: "website" });
    expect(manifest().icons?.map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
  });

  it("serializes structured data without allowing script breakout", () => {
    expect(JSON.parse(serializeStructuredData(homeStructuredData()))["@graph"]).toHaveLength(2);
    expect(serializeStructuredData({ name: "</script>" })).not.toContain("<");
  });
});
