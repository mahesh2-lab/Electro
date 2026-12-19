import { LegalPage, legalMetadata } from "../../../components/LegalPage";

export const metadata = legalMetadata("/copyright");

export default function Page() {
  return <LegalPage path="/copyright" />;
}
