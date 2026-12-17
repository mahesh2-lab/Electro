import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";

export function usePanelDrag() {
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<AbortController | null>(null);

  useEffect(() => () => drag.current?.abort(), []);

  function trackMove(move: (event: MouseEvent, stop: () => void) => void) {
    drag.current?.abort();
    const controller = new AbortController();
    drag.current = controller;
    const options = { signal: controller.signal };
    const stop = () => controller.abort();
    window.addEventListener("mousemove", event => move(event, stop), options);
    window.addEventListener("mouseup", stop, options);
    window.addEventListener("blur", stop, options);
  }

  function startOuterResize(event: ReactMouseEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    const layout = useWorkbenchLayoutStore.getState();
    const dock = layout.arduinoDock;
    const side = dock === "left" || dock === "right";
    const start = side ? layout.arduinoSideWidth : layout.arduinoBottomHeight;
    const resize = side ? layout.setArduinoSideWidth : layout.setArduinoBottomHeight;
    const direction = dock === "left" || dock === "top" ? 1 : -1;

    trackMove((move, stop) => {
      const delta = side ? move.clientX - event.clientX : move.clientY - event.clientY;
      const size = start + direction * delta;
      if (size < (side ? 180 : 110)) {
        stop();
        resize(start);
        useArduinoStore.getState().closePanel();
        return;
      }
      resize(size);
    });
  }

  function startInnerSplitResize(event: ReactMouseEvent, vertical: boolean) {
    const body = bodyRef.current;
    if (!body || event.button !== 0) return;
    event.preventDefault();
    const layout = useWorkbenchLayoutStore.getState();
    const editorFirst = layout.arduinoPaneOrder === "editor-first";
    const threshold = 76;

    trackMove((move, stop) => {
      const rect = body.getBoundingClientRect();
      const total = Math.max(1, vertical ? rect.height : rect.width);
      const first = vertical ? move.clientY - rect.top : move.clientX - rect.left;
      if (total >= threshold * 2.5 && Math.min(first, total - first) < threshold) {
        stop();
        layout.setArduinoSplitRatio(layout.arduinoSplitRatio);
        const hideEditor = (first < threshold) === editorFirst;
        if (hideEditor) layout.setEditorPaneVisible(false);
        else layout.setTerminalPaneVisible(false);
        return;
      }
      layout.setArduinoSplitRatio(first / total);
    });
  }

  function handleHeaderDragMouseDown(event: ReactMouseEvent) {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    if (event.target.closest("button, select, input, a")) return;
    trackMove((move, stop) => {
      if (Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 6) return;
      stop();
      useWorkbenchLayoutStore.getState().startPanelDrag("arduino");
    });
  }

  return { bodyRef, startOuterResize, startInnerSplitResize, handleHeaderDragMouseDown };
}
