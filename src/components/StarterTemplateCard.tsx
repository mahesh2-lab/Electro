import { ArrowRight } from "lucide-react";
import type { CircuitTemplate } from "../content/templates";
import type { DeviceDefinition } from "../types/circuit";
import { CircuitPreview } from "./CircuitPreview";
import { Button } from "./ui/button";
import { ResistorTraceLoader } from "./ui/CircuitLoader";

interface StarterTemplateCardProps {
  template: CircuitTemplate;
  devices: DeviceDefinition[];
  disabled: boolean;
  busy: boolean;
  onUse: (template: CircuitTemplate) => void;
}

export function StarterTemplateCard({ template, devices, disabled, busy, onUse }: StarterTemplateCardProps) {
  const voltage = template.project.parts.find((part) => part.deviceId === "power-supply")?.properties.voltage;
  const audience = template.level === "Getting started" ? "Beginner" :
    template.category === "Voltage and resistance" ? "Analog" : "Intermediate";
  const partCount = template.project.parts.length;

  return (
    <article className="cb-home-template-card" data-disabled={disabled || busy} aria-busy={busy || undefined}>
      <div className="cb-home-template-preview" aria-hidden="true">
        <CircuitPreview project={template.project} devices={devices} compact />
      </div>
      <div className="cb-home-template-copy">
        <span className="cb-home-template-category">{audience}</span>
        <strong>{template.title}</strong>
        <p className="cb-home-template-summary">{template.summary}</p>
        <div className="cb-home-template-footer">
          <span className="cb-home-template-specs">
            {typeof voltage === "number" && <span>{voltage} V DC</span>}
            <span>{partCount} {partCount === 1 ? "part" : "parts"}</span>
          </span>
          <Button
            type="button"
            variant="circuitbench"
            size="auto"
            className="cb-dash-button subtle cb-home-template-action"
            aria-label={busy ? `Opening ${template.title}` : `Use template: ${template.title}`}
            disabled={disabled || busy}
            onClick={() => onUse(template)}
          >
            {busy ? <><ResistorTraceLoader decorative width={22} height={10} />Opening</> :
              <>Use template <ArrowRight size={14} aria-hidden="true" /></>}
          </Button>
        </div>
      </div>
    </article>
  );
}
