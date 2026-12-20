import type { Metadata } from "next";
import { inter } from "../inter";
import localFont from "next/font/local";
import { BRAND_NAME, BRAND_TAGLINE } from "../../lib/brand";
import "./landing.css";
import { PUBLIC_SITE_ORIGIN } from "../../lib/seo";

const jetbrainsMono = localFont({
  src: [
    {
      path: "../../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
  ],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  applicationName: BRAND_NAME,
  robots: { index: false, follow: false },
  title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
  description: `${BRAND_NAME} — Build, wire, and test simple electronics circuits right in your browser`,
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml", sizes: "any" }] },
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
