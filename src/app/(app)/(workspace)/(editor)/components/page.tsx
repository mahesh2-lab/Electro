import type { Metadata } from "next";
import { ComponentListView } from "../../../../../components/ComponentListView";

export const metadata: Metadata = { title: "Component list — Cirkit" };

export default function ComponentsPage() {
  return <ComponentListView />;
}
