import type { MetadataRoute } from "next";
import { guideIllustration, publicSeoPages, searchIndexingEnabled, SEO_REVIEW_DATE, siteUrl } from "../lib/seo";
import { siteAssets } from "../lib/siteAssets";
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  return searchIndexingEnabled() ? publicSeoPages.map((page) => ({
    url: siteUrl(page.path),
    lastModified: SEO_REVIEW_DATE,
    ...(page.path === "/" ? {
      images: [siteAssets.showcase.circuitLive, siteAssets.showcase.schematic, siteAssets.showcase.components, siteAssets.showcase.library].map((image) => siteUrl(image.src)).concat(siteAssets.showcase.build.map(siteUrl)),
    } : guideIllustration(page.path) ? { images: [siteUrl(guideIllustration(page.path)!.image.src)] } : {}),
  })) : [];
}
