"use client";

import { useEffect, useRef } from "react";
import { useArduinoStore } from "../store/useArduinoStore";
import {
  type PanelDockPosition,
  useWorkbenchLayoutStore,
} from "../store/useWorkbenchLayoutStore";
import { ArduinoCodePanel } from "./arduino/ArduinoCodePanel";
import { RightSidebar } from "./RightSidebar";
import { WorkspaceCanvas } from "./WorkspaceCanvas";

function detectStageDockZone(
  clientX: number,
  clientY: number,
  rect: DOMRect
): PanelDockPosition | null {
  if (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  ) {
    return null;
  }
  const rx = (clientX - rect.left) / Math.max(1, rect.width);
  const ry = (clientY - rect.top) / Math.max(1, rect.height);

  const distLeft = rx;
  const distRight = 1 - rx;
  const distTop = ry;
  const distBottom = 1 - ry;
  const minDist = Math.min(distLeft, distRight, distTop, distBottom);

  if (minDist === distLeft) return "left";
  if (minDist === distRight) return "right";
  if (minDist === distTop) return "top";
  return "bottom";
}

export function EditorWorkbench({ betaOptions, disabledBoardIds }: {
  betaOptions: string[];
  disabledBoardIds: string[];
}) {
  const workbenchRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const hydrateLayout = useWorkbenchLayoutStore((s) => s.hydrateLayout);
  const arduinoDock = useWorkbenchLayoutStore((s) => s.arduinoDock);
  const arduinoMaximized = useWorkbenchLayoutStore((s) => s.arduinoMaximized);
  const componentsDock = useWorkbenchLayoutStore((s) => s.componentsDock);
  const activeDragPanel = useWorkbenchLayoutStore((s) => s.activeDragPanel);
  const hoverDockZone = useWorkbenchLayoutStore((s) => s.hoverDockZone);
  const setHoverDockZone = useWorkbenchLayoutStore((s) => s.setHoverDockZone);
  const commitPanelDrop = useWorkbenchLayoutStore((s) => s.commitPanelDrop);

  const panelOpen = useArduinoStore((s) => s.panelOpen);

  useEffect(() => {
    hydrateLayout();
  }, [hydrateLayout]);

  useEffect(() => {
    if (!activeDragPanel) return;

    const onMouseMove = (e: MouseEvent) => {
      if (activeDragPanel === "components") {
        const rect = workbenchRef.current?.getBoundingClientRect();
        if (!rect) return;
        const zone: PanelDockPosition =
          e.clientX < rect.left + rect.width / 2 ? "left" : "right";
        setHoverDockZone(zone);
        return;
      }

      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      setHoverDockZone(detectStageDockZone(e.clientX, e.clientY, rect));
    };

    const onMouseUp = () => {
      const latestZone = useWorkbenchLayoutStore.getState().hoverDockZone;
      commitPanelDrop(latestZone);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        commitPanelDrop(null);
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeDragPanel, setHoverDockZone, commitPanelDrop]);

  const isHorizontalDock = arduinoDock === "left" || arduinoDock === "right";
  const arduinoBeforeCanvas =
    arduinoDock === "top" || arduinoDock === "left";
  const hideCanvas = panelOpen && arduinoMaximized;

  return (
    <div ref={workbenchRef} className="cb-workbench-root">
      <h1 className="sr-only">Circuit editor</h1>
      {componentsDock === "left" && <RightSidebar betaOptions={betaOptions} />}

      <div
        ref={stageRef}
        className={`cb-editor-stage ${isHorizontalDock ? "is-row" : "is-col"}`}
      >
        {panelOpen && arduinoBeforeCanvas && <ArduinoCodePanel disabledBoardIds={disabledBoardIds} />}
        <div
          className="cb-canvas-slot"
          style={hideCanvas ? { display: "none" } : undefined}
        >
          <WorkspaceCanvas />
        </div>
        {panelOpen && !arduinoBeforeCanvas && <ArduinoCodePanel disabledBoardIds={disabledBoardIds} />}

        {activeDragPanel === "arduino" && hoverDockZone && (
          <div
            className={`cb-dock-preview pos-${hoverDockZone}`}
            aria-hidden="true"
          >
            <span className="cb-dock-preview-label">
              Dock Arduino Panel {hoverDockZone.toUpperCase()}
            </span>
          </div>
        )}
      </div>

      {componentsDock === "right" && <RightSidebar betaOptions={betaOptions} />}

      {activeDragPanel === "components" &&
        (hoverDockZone === "left" || hoverDockZone === "right") && (
          <div
            className={`cb-dock-preview sidebar pos-${hoverDockZone}`}
            aria-hidden="true"
          >
            <span className="cb-dock-preview-label">
              Dock Components {hoverDockZone.toUpperCase()}
            </span>
          </div>
        )}
    </div>
  );
}
