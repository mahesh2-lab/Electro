import { SeoGuidePage } from "../../../components/SeoGuidePage";
import { additionalProductGuides } from "../../../content/seoAdditionalGuides";
import { publicPageMetadata } from "../../../lib/seo";

const guide = additionalProductGuides.find((item) => item.path === "/schematic-editor")!;
export const dynamic = "force-dynamic";
export function generateMetadata() { return publicPageMetadata(guide); }
export default function Page() { return <SeoGuidePage guide={guide} />; }
