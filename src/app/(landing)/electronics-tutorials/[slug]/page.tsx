import { notFound } from "next/navigation";
import { SeoGuidePage } from "../../../../components/SeoGuidePage";
import { tutorialGuides } from "../../../../content/seoGuides";
import { publicPageMetadata } from "../../../../lib/seo";

export const dynamic = "force-dynamic";
export const dynamicParams = false;
export function generateStaticParams() {
  return tutorialGuides.map((guide) => ({ slug: guide.path.split("/").pop()! }));
}
type Props = { params: Promise<{ slug: string }> };

async function findGuide(params: Props["params"]) {
  const { slug } = await params;
  return tutorialGuides.find((item) => item.path === `/electronics-tutorials/${slug}`);
}
export async function generateMetadata({ params }: Props) {
  const guide = await findGuide(params);
  return guide ? publicPageMetadata(guide) : { title: "Tutorial not found | Cirkit", robots: { index: false, follow: false } };
}
export default async function Page({ params }: Props) {
  const guide = await findGuide(params);
  if (!guide) notFound();
  return <SeoGuidePage guide={guide} />;
}
