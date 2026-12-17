import { PanelBottom, PanelLeft, PanelRight, PanelTop } from "lucide-react";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";

const positions = [
  { side: "left", label: "Dock Left", Icon: PanelLeft },
  { side: "bottom", label: "Dock Bottom", Icon: PanelBottom },
  { side: "right", label: "Dock Right", Icon: PanelRight },
  { side: "top", label: "Dock Top", Icon: PanelTop },
] as const;

export function ArduinoDockButtons({ onSelect }: { onSelect?: () => void }) {
  const dock = useWorkbenchLayoutStore(s => s.arduinoDock);
  const setDock = useWorkbenchLayoutStore(s => s.setArduinoDock);
  return (
    <div className="cb-view-seg" role="group" aria-label="Arduino Code dock position">
      {positions.map(({ side, label, Icon }) => (
        <button
          key={side}
          type="button"
          className={`cb-view-seg-btn icon-only ${dock === side ? "active" : ""}`}
          aria-pressed={dock === side}
          aria-label={label}
          title={label}
          onClick={() => {
            setDock(side);
            onSelect?.();
          }}
        >
          <Icon size={13} strokeWidth={1.85} />
        </button>
      ))}
    </div>
  );
}
