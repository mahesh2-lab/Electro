import type { Metadata } from "next";
import { SchematicView } from "../../../../../components/SchematicView";

export const metadata: Metadata = { title: "Schematic — Cirkit" };

export default function SchematicPage() {
  return <SchematicView />;
}
