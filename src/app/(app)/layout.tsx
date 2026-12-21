import type { Metadata } from "next";
import { inter, jetbrainsMono } from "../fonts";
import { BRAND_NAME, BRAND_TAGLINE } from "../../lib/brand";
import { siteAssets } from "../../lib/siteAssets";
import "../../styles/index.css";
import "../../styles/tailwind.css";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
  description: `${BRAND_NAME} — Browser-based electronics design and simulation tool`,
  icons: { icon: [{ url: siteAssets.brand.mark, type: "image/svg+xml", sizes: "any" }] },
};

export default function RootLayout({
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
