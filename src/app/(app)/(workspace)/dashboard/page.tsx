import type { Metadata } from "next";
import { DashboardClient } from "../../../../components/DashboardClient";

export const metadata: Metadata = {
  title: "Home — Cirkit",
};

export default function DashboardPage() {
  return <DashboardClient mode="home" />;
}
