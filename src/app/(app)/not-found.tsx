import { CircuitNotFound } from "../../components/CircuitNotFound";

export default function NotFound() {
  return (
    <CircuitNotFound
      title="Page not found"
      message="This workspace page doesn't exist or is no longer available."
      primaryHref="/dashboard"
      primaryLabel="Back to dashboard"
      secondaryHref="/projects"
      secondaryLabel="My projects"
    />
  );
}
