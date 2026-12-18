import { ClosedLoopLoader } from "../../../components/ui/CircuitLoader";

export default function WorkspaceLoading() {
  return (
    <main className="cb-app-page cb-workspace-loading" role="status" aria-live="polite">
      <div className="cb-fullpage-loader-inner">
        <ClosedLoopLoader decorative variant="interactive" />
        <p className="cb-fullpage-loader-label">Loading…</p>
      </div>
    </main>
  );
}
