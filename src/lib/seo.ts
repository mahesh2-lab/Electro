import type { Metadata } from "next";
import { seoGuides, tutorialGuides, tutorialHub, type SeoGuide } from "../content/seoGuides";
import { BRAND_NAME } from "./brand";
import { productionSiteOrigin } from "./siteOrigin";
import { siteAssets } from "./siteAssets";

export const PUBLIC_SITE_ORIGIN = "https://cirkit.heymahesh.in";
// Date of the actual public-content update in this release, not request time.
export const SEO_REVIEW_DATE = "2026-12-21";
export const homeSeo = {
  path: "/",
  title: "Online Circuit Simulator & Designer | Cirkit",
  description: "Design, wire and simulate electronic circuits online with Cirkit. Explore Arduino boards, breadboards, virtual components and electronics tutorials.",
};
export const publicSeoPages = [homeSeo, ...seoGuides];

export function searchIndexingEnabled() {
  return process.env.ENABLE_SEARCH_INDEXING === "true" && productionSiteOrigin() === PUBLIC_SITE_ORIGIN;
}

export function siteUrl(path: string) {
  return new URL(path, PUBLIC_SITE_ORIGIN).href;
}

export function shareSlug(path: string) {
  return path === "/" ? "home" : path.slice(1).replace(/\//g, "--");
}

export function guideIllustration(path: string) {
  if (path === "/about" || path === "/logic-gate-simulator") return undefined;
  if (path === "/schematic-editor") return {
    image: siteAssets.showcase.schematic,
    alt: "Cirkit schematic view showing the connections in an example project",
  };
  return {
    image: siteAssets.showcase.circuitLive,
    alt: "Cirkit live workbench showing an example circuit with meters and an LED",
  };
}

export function publicPageMetadata(page: Pick<typeof homeSeo, "path" | "title" | "description">): Metadata {
  const index = searchIndexingEnabled();
  const url = siteUrl(page.path);
  const images = [{ url: siteUrl(`/share/${shareSlug(page.path)}`), width: 1200, height: 630, alt: page.title }];
  const article = tutorialGuides.some((guide) => guide.path === page.path);
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    robots: { index, follow: index },
    openGraph: { type: article ? "article" : "website", siteName: BRAND_NAME, locale: "en_US", title: page.title, description: page.description, url, images, ...(article ? { modifiedTime: SEO_REVIEW_DATE } : {}) },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images },
  };
}

export function guideStructuredData(guide: SeoGuide) {
  const url = siteUrl(guide.path);
  const page = {
    "@context": "https://schema.org",
    "@type": guide.path === tutorialHub.path ? "CollectionPage" : guide.path === "/about" ? "AboutPage" : "WebPage",
    "@id": url + "#page",
    url,
    name: guide.heading,
    description: guide.description,
    inLanguage: "en",
    isPartOf: { "@id": siteUrl("/#website") },
  };
  if (!tutorialGuides.some((item) => item.path === guide.path)) return page;
  const illustration = guideIllustration(guide.path);
  return {
    ...page,
    mainEntity: {
      "@type": "Article",
      "@id": url + "#article",
      headline: guide.heading,
      description: guide.description,
      inLanguage: "en",
      dateModified: SEO_REVIEW_DATE,
      ...(illustration ? { image: siteUrl(illustration.image.src) } : {}),
      mainEntityOfPage: { "@id": page["@id"] },
      ...(guide.references?.length ? { citation: guide.references.map((reference) => reference.url) } : {}),
    },
  };
}

export function homeStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": siteUrl("/#website"), name: "Cirkit", url: siteUrl("/"), inLanguage: "en" },
      { "@type": "WebApplication", "@id": siteUrl("/#application"), name: "Cirkit", url: siteUrl("/"), description: homeSeo.description, applicationCategory: "EducationalApplication", operatingSystem: "Web browser", browserRequirements: "Requires JavaScript", screenshot: siteUrl(siteAssets.showcase.socialPreview.src), isPartOf: { "@id": siteUrl("/#website") } },
    ],
  };
}

export function breadcrumbData(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: siteUrl(item.path) })),
  };
}

export function serializeStructuredData(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
