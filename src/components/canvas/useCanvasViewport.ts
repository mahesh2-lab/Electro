import { useCallback, useEffect, useState, type RefObject } from "react";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { Point } from "../../types/circuit";
import { isEditableTarget } from "../../utils/dom";

interface UseCanvasViewportOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  svgRef: RefObject<SVGSVGElement | null>;
  onDismissMenu: () => void;
  onEscape: () => boolean;
  onEscapeIdle: () => void;
}

export function useCanvasViewport({
  containerRef,
  svgRef,
  onDismissMenu,
  onEscape,
  onEscapeIdle,
}: UseCanvasViewportOptions) {
  const viewport = useCircuitStore((s) => s.viewport);
  const setViewport = useCircuitStore((s) => s.setViewport);
  const zoomToFit = useCircuitStore((s) => s.zoomToFit);
  const [svgOrigin, setSvgOrigin] = useState<Point>({ x: 0, y: 0 });

  const adjustZoom = useCallback(
    (factor: number, centerClient?: Point) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const cx = centerClient
        ? centerClient.x - (rect?.left ?? 0)
        : (rect?.width ?? 800) / 2;
      const cy = centerClient
        ? centerClient.y - (rect?.top ?? 0)
        : (rect?.height ?? 600) / 2;
      setViewport((prev) => {
        const nextZoom = Math.min(10, Math.max(0.25, prev.zoom * factor));
        const scale = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          panX: cx - (cx - prev.panX) * scale,
          panY: cy - (cy - prev.panY) * scale,
        };
      });
    },
    [containerRef, setViewport]
  );

  const handleZoomToFit = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    zoomToFit(rect?.width ?? 1000, rect?.height ?? 700);
  }, [containerRef, zoomToFit]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const vp = useCircuitStore.getState().viewport;
      return {
        x: (clientX - rect.left - vp.panX) / vp.zoom,
        y: (clientY - rect.top - vp.panY) / vp.zoom,
      };
    },
    [svgRef]
  );

  useEffect(() => {
    const updateOrigin = () => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) {
        setSvgOrigin((prev) =>
          prev.x === rect.left && prev.y === rect.top
            ? prev
            : { x: rect.left, y: rect.top }
        );
      }
    };
    updateOrigin();
    window.addEventListener("resize", updateOrigin);
    const ro =
      typeof ResizeObserver !== "undefined" && svgRef.current
        ? new ResizeObserver(updateOrigin)
        : null;
    if (ro && svgRef.current) ro.observe(svgRef.current);
    return () => {
      window.removeEventListener("resize", updateOrigin);
      ro?.disconnect();
    };
  }, [svgRef]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isEditing = isEditableTarget(e.target);

      if (e.key === "Escape") {
        if (onEscape()) return;
        if (!isEditing) onEscapeIdle();
        return;
      }

      if (isEditing) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (!mod && key === "f") {
        e.preventDefault();
        handleZoomToFit();
        return;
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        adjustZoom(1.15);
        return;
      }

      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        adjustZoom(1 / 1.15);
        return;
      }

      if (e.key === "0") {
        e.preventDefault();
        setViewport({ panX: 0, panY: 0, zoom: 1 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [adjustZoom, handleZoomToFit, onEscape, onEscapeIdle, setViewport]);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      onDismissMenu();
      if ((e.target as Element | null)?.closest?.('[data-dial-control="true"]')) {
        return;
      }
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      adjustZoom(factor, { x: e.clientX, y: e.clientY });
    },
    [adjustZoom, onDismissMenu]
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, [handleWheel, svgRef]);

  return {
    viewport,
    setViewport,
    svgOrigin,
    adjustZoom,
    handleZoomToFit,
    clientToWorld,
  };
}
