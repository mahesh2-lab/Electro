import { SeoGuidePage } from "../../../components/SeoGuidePage";
import { breadboardGuide } from "../../../content/seoGuides";
import { publicPageMetadata } from "../../../lib/seo";

export const dynamic = "force-dynamic";
export function generateMetadata() { return publicPageMetadata(breadboardGuide); }
export default function Page() { return <SeoGuidePage guide={breadboardGuide} />; }
