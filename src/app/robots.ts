import type { MetadataRoute } from "next";
import { searchIndexingEnabled, siteUrl } from "../lib/seo";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!searchIndexingEnabled()) return { rules: { userAgent: "*", disallow: "/" } };
  // Anonymous workspace requests return noindex redirects; let crawlers see
  // them rather than blocking URLs that might then appear without a snippet.
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/"] }, sitemap: siteUrl("/sitemap.xml") };
}
