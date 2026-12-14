import type { Metadata } from "next";
import { CommunityDetailClient } from "../../../../components/CommunityDetailClient";

export const metadata: Metadata = {
  title: "Public circuit — CircuitBench",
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
