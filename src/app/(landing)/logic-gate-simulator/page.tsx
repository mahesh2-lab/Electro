import { SeoGuidePage } from "../../../components/SeoGuidePage";
import { additionalProductGuides } from "../../../content/seoAdditionalGuides";
import { publicPageMetadata } from "../../../lib/seo";

const guide = additionalProductGuides.find((item) => item.path === "/logic-gate-simulator")!;
export const dynamic = "force-dynamic";
export function generateMetadata() { return publicPageMetadata(guide); }
export default function Page() { return <SeoGuidePage guide={guide} />; }
