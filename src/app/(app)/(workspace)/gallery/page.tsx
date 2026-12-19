import type { Metadata } from "next";
import { CommunityClient } from "../../../../components/CommunityClient";

import { BRAND_NAME } from "../../../../lib/brand";

export const metadata: Metadata = {
  title: `Gallery — ${BRAND_NAME}`,
};

export default function GalleryPage() {
  return <CommunityClient />;
}
