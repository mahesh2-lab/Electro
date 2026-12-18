import type { Metadata } from "next";
import { DashboardClient } from "../../../../components/DashboardClient";
import { loadDashboardInitialData } from "../../../../lib/dashboard-server";

import { BRAND_NAME } from "../../../../lib/brand";

export const metadata: Metadata = {
  title: `Home — ${BRAND_NAME}`,
};

interface DashboardPageProps {
  searchParams: Promise<{
    search?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { initialData, initialDevices } = await loadDashboardInitialData(
    "home",
    await searchParams,
  );
  return (
    <DashboardClient
      mode="home"
      initialData={initialData}
      initialDevices={initialDevices}
    />
  );
}
