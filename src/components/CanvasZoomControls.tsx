"use client";

import React from "react";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";

interface CanvasZoomControlsProps {
  zoom: number;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  stopMouseDown?: boolean;
}

export const CanvasZoomControls: React.FC<CanvasZoomControlsProps> = ({
  zoom,
  onZoomOut,
  onZoomIn,
  onFit,
  stopMouseDown = false,
}) => (
  <div
    className="cb-workspace-controls"
    onMouseDown={stopMouseDown ? (e) => e.stopPropagation() : undefined}
  >
    <button
      type="button"
      className="cb-zoom-btn"
      onClick={onZoomOut}
      title="Zoom Out (-)"
      aria-label="Zoom out"
    >
      <ZoomOut size={14} strokeWidth={1.75} />
    </button>
    <span className="cb-zoom-readout">{Math.round(zoom * 100)}%</span>
    <button
      type="button"
      className="cb-zoom-btn"
      onClick={onZoomIn}
      title="Zoom In (+)"
      aria-label="Zoom in"
    >
      <ZoomIn size={14} strokeWidth={1.75} />
    </button>
    <div className="cb-divider-v" style={{ height: 18 }} />
    <button
      type="button"
      className="cb-zoom-btn"
      onClick={onFit}
      title="Zoom to Fit (F)"
      aria-label="Zoom to fit"
    >
      <Maximize2 size={14} strokeWidth={1.75} />
      <span>Fit</span>
    </button>
  </div>
);
