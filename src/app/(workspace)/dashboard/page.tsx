import type { Metadata } from "next";
import { DashboardClient } from "../../../components/DashboardClient";

export const metadata: Metadata = {
  title: "Home — CircuitBench",
};

export default function DashboardPage() {
  return <DashboardClient mode="home" />;
}
