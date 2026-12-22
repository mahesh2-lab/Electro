import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { publicSeoPages, shareSlug } from "../../../lib/seo";
import { siteAssets } from "../../../lib/siteAssets";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return publicSeoPages.map((page) => ({ slug: shareSlug(page.path) }));
}

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = publicSeoPages.find((item) => shareSlug(item.path) === slug);
  if (!page) return new Response(null, { status: 404 });
  const screenshot = await readFile(path.join(process.cwd(), "public", siteAssets.showcase.socialPreview.src.slice(1)));
  return new ImageResponse(
    <div style={{ display: "flex", height: "100%", width: "100%", background: "#0b2e22", color: "#f6f8f6", padding: 52, alignItems: "center", gap: 32 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 490, gap: 24 }}>
        <div style={{ fontSize: 38, color: "#6ee7b7", fontWeight: 700 }}>Cirkit</div>
        <div style={{ fontSize: 52, fontWeight: 700, lineHeight: 1.1 }}>{page.title.replace(/\s*\|\s*Cirkit$/, "")}</div>
        <div style={{ fontSize: 22, lineHeight: 1.35, color: "#d5eadc" }}>{page.description}</div>
      </div>
      {/* Satori renders the actual product screenshot directly. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/png;base64,${screenshot.toString("base64")}`} width={570} height={295} alt="Cirkit circuit workspace" />
    </div>,
    { width: 1200, height: 630 },
  );
}
