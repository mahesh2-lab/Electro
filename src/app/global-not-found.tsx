import type { Metadata } from "next";
import { PublicNotFound } from "../components/PublicNotFound";

export const metadata: Metadata = {
  title: "Page not found | Cirkit",
  description: "Find Cirkit electronics tutorials and the circuit simulator.",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return <html lang="en"><body style={{ margin: 0 }}><PublicNotFound /></body></html>;
}
