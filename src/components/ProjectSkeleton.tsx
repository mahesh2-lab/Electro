import { PanelSkeleton } from "./ui/CircuitLoader";

export function ProjectSkeleton({ mode }: { mode: "home" | "projects" }) {
  if (mode === "home") {
    return (
      <PanelSkeleton variant="dashboard" label="Loading your dashboard" />
    );
  }
  return (
    <section
      className="cb-app-skeleton projects"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading your projects</span>
      <div className="cb-app-skeleton-heading">
        <span />
        <span />
      </div>
      <div className="cb-app-skeleton-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </section>
  );
}
