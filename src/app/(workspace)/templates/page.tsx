import type { Metadata } from "next";
import { TemplatesClient } from "../../../components/TemplatesClient";

export const metadata: Metadata = {
  title: "Templates & Examples — CircuitBench",
};

export default function TemplatesPage() {
  return <TemplatesClient />;
}
