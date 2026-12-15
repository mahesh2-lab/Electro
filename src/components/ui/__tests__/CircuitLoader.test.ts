import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CanvasLoadingOverlay,
  ClosedLoopLoader,
  FullPageLoader,
  LoadingButton,
  PanelSkeleton,
  PcbTraceLoader,
  ReadyCheckIcon,
  ResistorTraceLoader,
  Skeleton,
  ThreeNodeLoader,
} from "../CircuitLoader";

describe("CircuitLoader components", () => {
  it("renders ClosedLoopLoader with exact viewBox, pathLength=100, and accessibility attributes", () => {
    const html = renderToStaticMarkup(
      React.createElement(ClosedLoopLoader, { label: "Loading workspace…" })
    );
    expect(html).toContain('viewBox="0 0 64 40"');
    expect(html).toContain('width="64"');
    expect(html).toContain('height="40"');
    expect(html).toContain('pathLength="100"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Loading workspace…"');
    expect(html).toContain("cb-trace-pulse");
  });

  it("renders ResistorTraceLoader, PcbTraceLoader, ThreeNodeLoader, and ReadyCheckIcon variants", () => {
    const resistor = renderToStaticMarkup(
      React.createElement(ResistorTraceLoader, { variant: "inverse" })
    );
    expect(resistor).toContain('viewBox="0 0 36 16"');
    expect(resistor).toContain("cb-loader--inverse");
    expect(resistor).toContain("cb-trace-pulse--linear");
    expect(resistor).toContain('pathLength="100"');

    const pcb = renderToStaticMarkup(
      React.createElement(PcbTraceLoader, { variant: "ink" })
    );
    expect(pcb).toContain('viewBox="0 0 24 24"');
    expect(pcb).toContain("cb-loader--ink");
    expect(pcb).toContain('rx="1"');
    expect(pcb).toContain('pathLength="100"');

    const nodes = renderToStaticMarkup(
      React.createElement(ThreeNodeLoader, { variant: "sim", decorative: true })
    );
    expect(nodes).toContain('viewBox="0 0 28 12"');
    expect(nodes).toContain("cb-loader--sim");
    expect(nodes).toContain('aria-hidden="true"');
    expect(nodes).not.toContain('role="status"');
    expect(nodes).toContain("cb-node--1");
    expect(nodes).toContain("cb-node--2");
    expect(nodes).toContain("cb-node--3");

    const check = renderToStaticMarkup(React.createElement(ReadyCheckIcon));
    expect(check).toContain('viewBox="0 0 20 20"');
    expect(check).toContain("cb-loader--sim");
    expect(check).toContain('class="cb-check"');
    expect(check).toContain('pathLength="100"');
  });

  it("locks dimensions and sets aria-busy/disabled on LoadingButton", () => {
    const busyTextBtn = renderToStaticMarkup(
      React.createElement(
        LoadingButton,
        {
          loading: true,
          loadingLabel: "Saving project…",
          loaderVariant: "inverse",
        },
        "Save project"
      )
    );
    expect(busyTextBtn).toContain("disabled");
    expect(busyTextBtn).toContain('aria-busy="true"');
    expect(busyTextBtn).toContain("is-loading");
    expect(busyTextBtn).toContain("cb-loading-btn-content");
    expect(busyTextBtn).toContain("cb-loading-btn-overlay");
    expect(busyTextBtn).toContain("cb-trace-pulse--linear");
    expect(busyTextBtn).toContain("Saving project…");

    const busyIconBtn = renderToStaticMarkup(
      React.createElement(
        LoadingButton,
        {
          loading: true,
          iconOnly: true,
          loadingLabel: "Deleting…",
        },
        "X"
      )
    );
    expect(busyIconBtn).toContain('viewBox="0 0 24 24"');
    expect(busyIconBtn).toContain("Deleting…");
  });

  it("renders FullPageLoader, CanvasLoadingOverlay, Skeleton, and PanelSkeleton", () => {
    const full = renderToStaticMarkup(
      React.createElement(FullPageLoader, { label: "Loading workspace…" })
    );
    expect(full).toContain("cb-fullpage-loader");
    expect(full).toContain("cb-fullpage-loader-inner");
    expect(full).not.toContain("CircuitBench");
    expect(full).toContain('role="status"');
    expect(full).toContain("Loading workspace…");

    const overlay = renderToStaticMarkup(
      React.createElement(CanvasLoadingOverlay, { label: "Generating schematic…" })
    );
    expect(overlay).toContain("cb-canvas-loading-overlay");
    expect(overlay).toContain("Generating schematic…");
    expect(overlay).toContain('width="48"');
    expect(overlay).toContain('height="30"');

    const skel = renderToStaticMarkup(React.createElement(Skeleton, { width: 120, height: 16 }));
    expect(skel).toContain("cb-skeleton");
    expect(skel).toContain('aria-hidden="true"');

    const panel = renderToStaticMarkup(
      React.createElement(PanelSkeleton, {
        variant: "bom",
        count: 2,
        label: "Loading component list…",
      })
    );
    expect(panel).toContain('aria-busy="true"');
    expect(panel).toContain("Loading component list…");
  });
});
