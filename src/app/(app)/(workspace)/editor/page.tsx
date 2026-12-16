import type { Metadata } from "next";
import { EditorWorkbench } from "../../../../components/EditorWorkbench";

export const metadata: Metadata = {
  title: "Circuit editor — Cirkit",
};

export default function CircuitEditorPage() {
  return <EditorWorkbench />;
}
