import type { Metadata } from "next";
import { LearnClient } from "../../../../components/LearnClient";
import { circuitLessons } from "../../../../content/lessons";

import { BRAND_NAME } from "../../../../lib/brand";

export const metadata: Metadata = {
  title: `Learn — ${BRAND_NAME}`,
};

export default function LearnPage() {
  return <LearnClient lessons={circuitLessons} />;
}
