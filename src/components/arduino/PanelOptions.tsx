import { useRef, useState } from "react";
import {
  ArrowLeftRight, Columns2, Maximize2, Minimize2, MoreHorizontal,
  RotateCcw, Rows2, Terminal,
} from "lucide-react";
import { ControlPopover } from "../ui/ControlPopover";
import { ArduinoDockButtons } from "./ArduinoDockButtons";
import { getExamplesForBoard } from "../../simulation/microcontrollers/arduino/sketch";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";
import { useCircuitStore } from "../../store/useCircuitStore";

interface PanelOptionsProps {
  partId: string | null;
  boardId?: string;
  bothPanesVisible: boolean;
  isVerticalSplit: boolean;
}

export function PanelOptions({ partId, boardId, bothPanesVisible, isVerticalSplit }: PanelOptionsProps) {
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const layoutTrigger = useRef<HTMLButtonElement>(null);
  const applySketchExample = useArduinoStore((s) => s.applySketchExample);
  const showTerminalPane = useWorkbenchLayoutStore((s) => s.showTerminalPane);
  const toggleArduinoMaximized = useWorkbenchLayoutStore(
    (s) => s.toggleArduinoMaximized
  );
  const cycleArduinoSplitDirection = useWorkbenchLayoutStore(
    (s) => s.cycleArduinoSplitDirection
  );
  const swapArduinoPanes = useWorkbenchLayoutStore((s) => s.swapArduinoPanes);
  const toggleTerminalPane = useWorkbenchLayoutStore(
    (s) => s.toggleTerminalPane
  );
  const resetLayout = useWorkbenchLayoutStore((s) => s.resetLayout);
  const arduinoMaximized = useWorkbenchLayoutStore(s => s.arduinoMaximized);
  const isSimulating = useCircuitStore(s => s.isSimulating);

  return (
    <div className="cb-layout-cluster">
      <button
        type="button"
        className={`cb-tool-btn cb-slick-tip ${showTerminalPane ? "active" : ""}`}
        onClick={toggleTerminalPane}
        data-tooltip={showTerminalPane ? "Hide Serial Monitor" : "Show Serial Monitor"}
        aria-label={showTerminalPane ? "Hide Serial Monitor" : "Show Serial Monitor"}
      >
        <Terminal size={14} />
      </button>

      <button
        type="button"
        className={`cb-tool-btn cb-slick-tip ${layoutMenuOpen ? "active" : ""}`}
        onClick={() => setLayoutMenuOpen((v) => !v)}
        data-tooltip="Panel options"
        ref={layoutTrigger}
        aria-label="Dock and panel options"
        aria-expanded={layoutMenuOpen}
      >
        <MoreHorizontal size={15} />
      </button>

      {layoutMenuOpen && (
        <ControlPopover className="cb-layout-popover" label="Dock and panel options" trigger={layoutTrigger} setOpen={setLayoutMenuOpen}>
          {partId && !isSimulating && (
            <>
              <div className="cb-view-section-label">Sketch</div>
              <select
                className="cb-arduino-select cb-arduino-menu-select"
                aria-label="Load starter sketch example"
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    applySketchExample(partId, e.target.value);
                    setLayoutMenuOpen(false);
                  }
                }}
              >
                <option value="">Load example…</option>
                {getExamplesForBoard(boardId).map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.label}
                  </option>
                ))}
              </select>
              <div className="cb-context-divider" />
            </>
          )}
          <div className="cb-view-section-label">Dock Position</div>
          <ArduinoDockButtons onSelect={() => setLayoutMenuOpen(false)} />

          {bothPanesVisible && (
            <>
              <div className="cb-context-divider" />
              <button
                type="button"
                className="cb-view-row"
                onClick={() => {
                  cycleArduinoSplitDirection();
                  setLayoutMenuOpen(false);
                }}
              >
                <span className="cb-view-row-left">
                  {isVerticalSplit ? (
                    <Columns2 size={14} className="cb-view-icon" />
                  ) : (
                    <Rows2 size={14} className="cb-view-icon" />
                  )}
                  <span>
                    {isVerticalSplit ? "Side-by-Side Split" : "Stacked Split"}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="cb-view-row"
                onClick={() => {
                  swapArduinoPanes();
                  setLayoutMenuOpen(false);
                }}
              >
                <span className="cb-view-row-left">
                  <ArrowLeftRight size={14} className="cb-view-icon" />
                  <span>Swap Code &amp; Serial</span>
                </span>
              </button>
            </>
          )}

          <div className="cb-context-divider" />
          <button
            type="button"
            className="cb-view-row"
            onClick={() => {
              toggleArduinoMaximized();
              setLayoutMenuOpen(false);
            }}
          >
            <span className="cb-view-row-left">
              {arduinoMaximized ? (
                <Minimize2 size={14} className="cb-view-icon" />
              ) : (
                <Maximize2 size={14} className="cb-view-icon" />
              )}
              <span>{arduinoMaximized ? "Restore Size" : "Maximize Panel"}</span>
            </span>
          </button>
          <button
            type="button"
            className="cb-view-row"
            onClick={() => {
              resetLayout();
              setLayoutMenuOpen(false);
            }}
          >
            <span className="cb-view-row-left">
              <RotateCcw size={14} className="cb-view-icon" />
              <span>Reset Layout</span>
            </span>
          </button>
        </ControlPopover>
      )}
    </div>
  );
}
