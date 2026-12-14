import type { SavedProject } from "./circuit";

export interface DashboardProject extends SavedProject {
  id: string;
  visibility: "PRIVATE" | "PUBLIC";
  publishedAt: string | null;
}
