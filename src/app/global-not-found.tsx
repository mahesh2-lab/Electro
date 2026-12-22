import type { Metadata } from "next";
import { inter, jetbrainsMono, fredoka } from "./fonts";
import "../styles/tokens.css";
import { PublicNotFound } from "../components/PublicNotFound";

export const metadata: Metadata = {
  title: "Page not found | Cirkit",
  description: "Find Cirkit electronics tutorials and the circuit simulator.",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${fredoka.variable}`}>
      <body style={{ margin: 0, background: "var(--bg-paper)" }}>
        <PublicNotFound />
      </body>
    </html>
  );
}
