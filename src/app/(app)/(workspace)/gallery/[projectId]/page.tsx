import type { Metadata } from "next";
import { CommunityDetailClient } from "../../../../../components/CommunityDetailClient";

import { BRAND_NAME } from "../../../../../lib/brand";

export const metadata: Metadata = {
  title: `Public circuit — ${BRAND_NAME}`,
};

interface GalleryDetailPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function GalleryDetailPage({
  params,
}: GalleryDetailPageProps) {
  const { projectId } = await params;
  return <CommunityDetailClient projectId={projectId} />;
}
