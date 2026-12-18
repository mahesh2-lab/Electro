import type { SavedProject } from "./circuit";
import type { ProjectLicense } from "../lib/projectLicensing";

export interface DashboardProject extends SavedProject {
  id: string;
  visibility: "PRIVATE" | "PUBLIC";
  publishedAt: string | null;
  license?: ProjectLicense;
  forkedFromId?: string | null;
  forkedFromOwnerName?: string | null;
}
