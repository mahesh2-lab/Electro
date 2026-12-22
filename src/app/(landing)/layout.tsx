import type { Metadata, Viewport } from "next";
import { inter, jetbrainsMono, fredoka } from "../fonts";
import { BRAND_NAME, BRAND_TAGLINE } from "../../lib/brand";
import { siteAssets } from "../../lib/siteAssets";
import "../../styles/tokens.css";
import "./landing.css";
import { PUBLIC_SITE_ORIGIN } from "../../lib/seo";

export const viewport: Viewport = { themeColor: "#0B2E22" };

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  applicationName: BRAND_NAME,
  robots: { index: false, follow: false },
  title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
  description: `${BRAND_NAME} — Build, wire, and test simple electronics circuits right in your browser`,
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: siteAssets.brand.mark, type: "image/svg+xml", sizes: "any" }, { url: "/assets/brand/icon-192.png", type: "image/png", sizes: "192x192" }], apple: "/assets/brand/icon-180.png" },
};

export default function LandingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${fredoka.variable}`}>
      <body>{children}</body>
    </html>
  );
}
