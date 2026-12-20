import type { MetadataRoute } from "next";
import { publicSeoPages, searchIndexingEnabled, siteUrl } from "../lib/seo";
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  return searchIndexingEnabled() ? publicSeoPages.map((page) => ({ url: siteUrl(page.path) })) : [];
}
