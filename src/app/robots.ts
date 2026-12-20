import type { MetadataRoute } from "next";
import { searchIndexingEnabled, siteUrl } from "../lib/seo";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!searchIndexingEnabled()) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/editor", "/schematic", "/dashboard", "/projects", "/profile", "/gallery", "/community", "/learn", "/templates", "/devices.json"] }, sitemap: siteUrl("/sitemap.xml") };
}
