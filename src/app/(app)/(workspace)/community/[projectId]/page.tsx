import { redirect } from "next/navigation";

interface CommunityDetailPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function CommunityDetailPage({
  params,
}: CommunityDetailPageProps) {
  const { projectId } = await params;
  redirect(`/gallery/${encodeURIComponent(projectId)}`);
}
