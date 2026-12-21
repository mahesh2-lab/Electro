import type { Metadata } from "next";
import { inter, jetbrainsMono } from "../fonts";
import { BRAND_NAME, BRAND_TAGLINE } from "../../lib/brand";
import { siteAssets } from "../../lib/siteAssets";
import "./landing.css";
import { PUBLIC_SITE_ORIGIN } from "../../lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  applicationName: BRAND_NAME,
  robots: { index: false, follow: false },
  title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
  description: `${BRAND_NAME} — Build, wire, and test simple electronics circuits right in your browser`,
  icons: { icon: [{ url: siteAssets.brand.mark, type: "image/svg+xml", sizes: "any" }] },
};

export default function LandingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
