import type { Metadata } from "next";
import { DashboardClient } from "../../../components/DashboardClient";

export const metadata: Metadata = {
  title: "My Projects — CircuitBench",
};

export default function ProjectsPage() {
  return <DashboardClient mode="projects" />;
}
