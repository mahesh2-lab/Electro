import { ErrorState } from "../../components/ui/ErrorState";

export default function NotFound() {
  return <ErrorState heading="h1" title="Page not found" message="This page does not exist or is no longer available." backHref="/dashboard" backLabel="Back to dashboard" notFound fullPage />;
}
