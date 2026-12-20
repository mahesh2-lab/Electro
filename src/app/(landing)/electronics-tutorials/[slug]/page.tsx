import { notFound } from "next/navigation";
import { SeoGuidePage } from "../../../../components/SeoGuidePage";
import { tutorialGuides } from "../../../../content/seoGuides";
import { publicPageMetadata } from "../../../../lib/seo";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

async function findGuide(params: Props["params"]) {
  const { slug } = await params;
  const guide = tutorialGuides.find((item) => item.path === `/electronics-tutorials/${slug}`);
  if (!guide) notFound();
  return guide;
}
export async function generateMetadata({ params }: Props) { return publicPageMetadata(await findGuide(params)); }
export default async function Page({ params }: Props) { return <SeoGuidePage guide={await findGuide(params)} />; }
