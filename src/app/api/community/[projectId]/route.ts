import { GET as getGalleryProject } from "../../gallery/[projectId]/route";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  return getGalleryProject(request, context);
}
