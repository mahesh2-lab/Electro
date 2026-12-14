import { GET as getGalleryProjects } from "../gallery/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return getGalleryProjects(request);
}
