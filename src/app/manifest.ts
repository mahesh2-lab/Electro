import type { MetadataRoute } from "next";
import { BRAND_NAME } from "../lib/brand";
import { homeSeo } from "../lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME,
    short_name: BRAND_NAME,
    description: homeSeo.description,
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "browser",
    theme_color: "#0B2E22",
    background_color: "#f6f8f6",
    icons: [192, 512].map((size) => ({
      src: `/assets/brand/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
}
