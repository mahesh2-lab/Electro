import { LegalPage, legalMetadata } from "../../../components/LegalPage";

export const metadata = legalMetadata("/community-guidelines");

export default function Page() {
  return <LegalPage path="/community-guidelines" />;
}
