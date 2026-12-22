import type { Metadata, Viewport } from "next";
import { inter, jetbrainsMono, fredoka } from "../fonts";
import { BRAND_NAME, BRAND_TAGLINE } from "../../lib/brand";
import { siteAssets } from "../../lib/siteAssets";
import "../../styles/tokens.css";
import "../../styles/ui-primitives.css";
import "../../styles/loaders.css";
import "../../styles/index.css";
import "../../styles/tailwind.css";

export const viewport: Viewport = { themeColor: "#f6f8f6" };

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
  description: `${BRAND_NAME} — Browser-based electronics design and simulation tool`,
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: siteAssets.brand.mark, type: "image/svg+xml", sizes: "any" }, { url: "/assets/brand/icon-192.png", type: "image/png", sizes: "192x192" }], apple: "/assets/brand/icon-180.png" },
};

export default function RootLayout({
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
