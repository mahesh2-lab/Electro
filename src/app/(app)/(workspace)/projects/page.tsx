import type { Metadata } from "next";
import { DashboardClient } from "../../../../components/DashboardClient";
import { loadDashboardInitialData } from "../../../../lib/dashboard-server";
import { BRAND_NAME } from "../../../../lib/brand";

export const metadata: Metadata = {
  title: `My Projects — ${BRAND_NAME}`,
};

interface ProjectsPageProps {
  searchParams: Promise<{
    search?: string | string[];
    sort?: string | string[];
    page?: string | string[];
    view?: string | string[];
  }>;
}

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const { initialData, initialDevices } = await loadDashboardInitialData(
    "projects",
    await searchParams,
  );
  return (
    <DashboardClient
      mode="projects"
      initialData={initialData}
      initialDevices={initialDevices}
    />
  );
}
