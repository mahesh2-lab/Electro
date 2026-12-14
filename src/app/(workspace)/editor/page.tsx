import type { Metadata } from "next";
import { RightSidebar } from "../../../components/RightSidebar";
import { WorkspaceCanvas } from "../../../components/WorkspaceCanvas";

export const metadata: Metadata = {
  title: "Circuit editor — CircuitBench",
};

export default function CircuitEditorPage() {
  return (
    <>
      <WorkspaceCanvas />
      <RightSidebar />
    </>
  );
}
