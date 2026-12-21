import type { Metadata } from "next";
import { seoGuides } from "../content/seoGuides";
import { productionSiteOrigin } from "./siteOrigin";
import { siteAssets } from "./siteAssets";

export const PUBLIC_SITE_ORIGIN = "https://cirkit.heymahesh.in";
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

export function publicPageMetadata(page: Pick<typeof homeSeo, "path" | "title" | "description">): Metadata {
  const index = searchIndexingEnabled();
  const url = siteUrl(page.path);
  const { src, width, height } = siteAssets.showcase.socialPreview;
  const images = [{ url: siteUrl(src), width, height, alt: "Cirkit electronics circuit simulation workbench" }];
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    robots: { index, follow: index },
    openGraph: { type: "website", siteName: "Cirkit", locale: "en_US", title: page.title, description: page.description, url, images },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images },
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
