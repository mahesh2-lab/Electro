import type { Metadata } from "next";
import { TemplatesClient } from "../../../../components/TemplatesClient";
import { BRAND_NAME } from "../../../../lib/brand";

export const metadata: Metadata = {
  title: `Templates & Examples — ${BRAND_NAME}`,
};

export default function TemplatesPage() {
  return <TemplatesClient />;
}
