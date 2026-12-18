import { FullPageLoader } from "../../components/ui/CircuitLoader";
import { BRAND_NAME } from "../../lib/brand";

export default function RootLoading() {
  return <FullPageLoader label={`Loading ${BRAND_NAME}…`} />;
}
