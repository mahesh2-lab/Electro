import { POST as forkGalleryProject } from "../../../gallery/[projectId]/fork/route";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  return forkGalleryProject(request, context);
}
