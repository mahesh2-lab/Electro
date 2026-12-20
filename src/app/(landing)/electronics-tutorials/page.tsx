import { SeoGuidePage } from "../../../components/SeoGuidePage";
import { tutorialHub } from "../../../content/seoGuides";
import { publicPageMetadata } from "../../../lib/seo";

export const dynamic = "force-dynamic";
export function generateMetadata() { return publicPageMetadata(tutorialHub); }
export default function Page() { return <SeoGuidePage guide={tutorialHub} />; }
