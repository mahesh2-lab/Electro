import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { WarningSeverity } from "../../types/circuit";

export type HoveredWarning = { partIds: string[]; severity: WarningSeverity };

export function WarningStack({ onHighlight, onSelect }: {
  onHighlight: (warning: HoveredWarning | null) => void;
  onSelect: (ids: string[]) => void;
}) {
  const warnings = useCircuitStore(s => s.simulationResult?.warnings);
  if (!warnings?.length) return null;
  return (
    <div className="cb-warnings-stack" role="status" aria-live="polite">
      {warnings.map((w) => {
        const targetIds = w.partIds ?? w.componentIds ?? [];
        const hasTargets = targetIds.length > 0;
        const Icon = w.severity === "error" ? OctagonAlert : w.severity === "warning" ? AlertTriangle : Info;
        const icon = <Icon size={13} style={{ flexShrink: 0, marginTop: 1 }} />;
        const highlight = () => onHighlight({ partIds: targetIds, severity: w.severity });
        const clear = () => onHighlight(null);

        return hasTargets ? (
          <button
            key={w.id}
            type="button"
            className={`cb-warning-pill interactive ${w.severity}`}
            title="Click to select affected component"
            onMouseEnter={highlight}
            onMouseLeave={clear}
            onFocus={highlight}
            onBlur={clear}
            onClick={() => onSelect(targetIds)}
          >
            {icon}
            <span>{w.message}</span>
          </button>
        ) : (
          <div key={w.id} className={`cb-warning-pill ${w.severity}`}>
            {icon}
            <span>{w.message}</span>
          </div>
        );
      })}
    </div>
  );
}
