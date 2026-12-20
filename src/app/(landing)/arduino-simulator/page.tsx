import { SeoGuidePage } from "../../../components/SeoGuidePage";
import { arduinoGuide } from "../../../content/seoGuides";
import { publicPageMetadata } from "../../../lib/seo";

export const dynamic = "force-dynamic";
export function generateMetadata() { return publicPageMetadata(arduinoGuide); }
export default function Page() { return <SeoGuidePage guide={arduinoGuide} />; }
