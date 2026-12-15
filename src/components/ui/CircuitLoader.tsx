import * as React from "react";
import { CircuitBoard } from "lucide-react";
import { cn } from "../../lib/utils";

export type LoaderVariant = "interactive" | "sim" | "ink" | "inverse";

export interface CircuitLoaderProps {
  width?: number;
  height?: number;
  variant?: LoaderVariant;
  label?: string;
  decorative?: boolean;
  className?: string;
}

const VARIANT_CLASS: Record<LoaderVariant, string> = {
  interactive: "",
  sim: "cb-loader--sim",
  ink: "cb-loader--ink",
  inverse: "cb-loader--inverse",
};

function getA11yProps(decorative: boolean | undefined, label: string) {
  if (decorative) {
    return {
      "aria-hidden": true as const,
    };
  }
  return {
    role: "status" as const,
    "aria-label": label,
  };
}

/**
 * Full-page boot & canvas view transition loader (64x40 default).
 */
export function ClosedLoopLoader({
  width = 64,
  height = 40,
  variant = "interactive",
  label = "Loading workspace…",
  decorative = false,
  className,
}: CircuitLoaderProps) {
  const pathD =
    "M 10 17 V 8 H 20 L 22 4 L 26 12 L 30 4 L 34 12 L 38 4 L 42 12 L 44 8 H 54 V 32 H 10 V 22";

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 64 40"
      fill="none"
      className={cn("cb-loader", VARIANT_CLASS[variant], className)}
      {...getA11yProps(decorative, label)}
    >
      <path
        d={pathD}
        className="cb-trace-base"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={pathD}
        pathLength={100}
        className="cb-trace-pulse"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="6"
        y1="17"
        x2="14"
        y2="17"
        className="cb-battery"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <line
        x1="8"
        y1="22"
        x2="12"
        y2="22"
        className="cb-battery"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <circle cx="10" cy="8" r="2.2" className="cb-pad" strokeWidth="1.5" />
      <circle cx="54" cy="8" r="2.2" className="cb-pad" strokeWidth="1.5" />
      <circle cx="54" cy="32" r="2.2" className="cb-pad" strokeWidth="1.5" />
      <circle cx="10" cy="32" r="2.2" className="cb-pad" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Primary/secondary buttons & inline loading trace (28x12 default).
 */
export function ResistorTraceLoader({
  width = 28,
  height = 12,
  variant = "interactive",
  label = "Loading…",
  decorative = false,
  className,
}: CircuitLoaderProps) {
  const pathD =
    "M 6.2 8 H 10 L 12 4.5 L 15 11.5 L 18 4.5 L 21 11.5 L 24 4.5 L 26 8 H 29.8";

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 36 16"
      fill="none"
      className={cn("cb-loader", VARIANT_CLASS[variant], className)}
      {...getA11yProps(decorative, label)}
    >
      <path
        d={pathD}
        className="cb-trace-base"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={pathD}
        pathLength={100}
        className="cb-trace-pulse cb-trace-pulse--linear"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="4" cy="8" r="2.1" className="cb-pad" strokeWidth="1.5" />
      <circle cx="32" cy="8" r="2.1" className="cb-pad" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Square icon/toolbar button loader (18x18 default).
 */
export function PcbTraceLoader({
  width = 18,
  height = 18,
  variant = "interactive",
  label = "Processing…",
  decorative = false,
  className,
}: CircuitLoaderProps) {
  const pathD = "M 5 3 H 17 L 21 7 V 19 L 19 21 H 7 L 3 17 V 5 Z";

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("cb-loader", VARIANT_CLASS[variant], className)}
      {...getA11yProps(decorative, label)}
    >
      <rect
        x="8.5"
        y="8.5"
        width="7"
        height="7"
        rx="1"
        className="cb-pad"
        strokeWidth="1.5"
      />
      <path
        d={pathD}
        className="cb-trace-base"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={pathD}
        pathLength={100}
        className="cb-trace-pulse"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="5" cy="3" r="1.8" className="cb-pad" strokeWidth="1.4" />
      <circle cx="19" cy="21" r="1.8" className="cb-pad" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Status bar & simulation pill loader (28x12 default).
 */
export function ThreeNodeLoader({
  width = 28,
  height = 12,
  variant = "interactive",
  label = "Simulation running.",
  decorative = false,
  className,
}: CircuitLoaderProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 28 12"
      fill="none"
      className={cn("cb-loader", VARIANT_CLASS[variant], className)}
      {...getA11yProps(decorative, label)}
    >
      <line
        x1="4"
        y1="6"
        x2="24"
        y2="6"
        className="cb-trace-base"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="4"
        y1="6"
        x2="24"
        y2="6"
        pathLength={100}
        className="cb-trace-pulse cb-trace-pulse--linear"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle
        cx="4"
        cy="6"
        r="2.2"
        className="cb-node cb-node--1"
        strokeWidth="1.5"
      />
      <circle
        cx="14"
        cy="6"
        r="2.2"
        className="cb-node cb-node--2"
        strokeWidth="1.5"
      />
      <circle
        cx="24"
        cy="6"
        r="2.2"
        className="cb-node cb-node--3"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Completion transition icon in simulation/ready green (#166534).
 */
export function ReadyCheckIcon({
  width = 20,
  height = 20,
  variant = "sim",
  label = "Ready.",
  decorative = false,
  className,
}: CircuitLoaderProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 20 20"
      fill="none"
      className={cn("cb-loader", VARIANT_CLASS[variant], className)}
      {...getA11yProps(decorative, label)}
    >
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M 6.5 10.2 L 9 12.7 L 13.8 7.5"
        pathLength={100}
        className="cb-check"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: "sm" | "md" | "lg" | "full";
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 4px-aligned neutral skeleton placeholder block.
 */
export function Skeleton({
  width = "100%",
  height = 16,
  radius = "md",
  className,
  style,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn("cb-skeleton", `cb-skeleton--${radius}`, className)}
      style={{ width, height, ...style }}
    />
  );
}

export type PanelSkeletonVariant =
  | "sidebar-grid"
  | "sidebar-list"
  | "inspector"
  | "bom"
  | "cards"
  | "detail"
  | "dashboard";

export interface PanelSkeletonProps {
  variant: PanelSkeletonVariant;
  label?: string;
  count?: number;
  className?: string;
}

/**
 * Pre-composed 4px-grid skeleton placeholders for panels, lists, and cards.
 */
export function PanelSkeleton({
  variant,
  label = "Loading…",
  count = 6,
  className,
}: PanelSkeletonProps) {
  if (variant === "sidebar-grid") {
    return (
      <div
        className={cn("cb-panel-skeleton-sidebar-grid", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }, (_, idx) => (
          <div className="cb-panel-skeleton-card" key={idx}>
            <Skeleton width={48} height={36} radius="sm" />
            <Skeleton width="80%" height={12} radius="sm" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "sidebar-list") {
    return (
      <div
        className={cn("cb-panel-skeleton-sidebar-list", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }, (_, idx) => (
          <div className="cb-panel-skeleton-row" key={idx}>
            <Skeleton width={40} height={32} radius="sm" />
            <div style={{ flex: 1, display: "grid", gap: 8 }}>
              <Skeleton width="68%" height={12} radius="sm" />
              <Skeleton width="48%" height={10} radius="sm" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "inspector") {
    return (
      <div
        className={cn("cb-panel-skeleton-inspector", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        <Skeleton width="100%" height={32} radius="md" />
        <Skeleton width="45%" height={12} radius="sm" />
        <Skeleton width="100%" height={32} radius="md" />
        <Skeleton width="55%" height={12} radius="sm" />
        <Skeleton width="100%" height={32} radius="md" />
      </div>
    );
  }

  if (variant === "bom") {
    return (
      <div
        className={cn("cb-panel-skeleton-bom", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }, (_, idx) => (
          <div className="cb-panel-skeleton-bom-row" key={idx}>
            <Skeleton width={44} height={16} radius="sm" />
            <Skeleton width="72%" height={16} radius="sm" />
            <Skeleton width="64%" height={16} radius="sm" />
            <Skeleton width="84%" height={14} radius="sm" />
            <Skeleton width="70%" height={14} radius="sm" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div
        className={cn("cb-community-detail-skeleton", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        <span />
        <span />
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div
        className={cn("cb-content-card-grid", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }, (_, index) => (
          <div className="cb-template-skeleton" key={index}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    );
  }

  return (
    <section
      className={cn("cb-app-skeleton home", className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{label}</span>
      <div className="cb-app-skeleton-heading">
        <span />
        <span />
      </div>
      <div className="cb-app-skeleton-home">
        <div className="cb-app-skeleton-home-overview">
          <div className="cb-app-skeleton-resume">
            <span />
            <div>
              <span />
              <span />
              <span />
            </div>
          </div>
          <div className="cb-app-skeleton-home-shortcuts">
            <span />
            <span />
          </div>
        </div>
        <div className="cb-app-skeleton-home-section">
          <span className="cb-app-skeleton-section-title" />
          <div className="cb-app-skeleton-grid">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={`project-${index}`}>
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        </div>
        <div className="cb-app-skeleton-home-section">
          <span className="cb-app-skeleton-section-title" />
          <div className="cb-app-skeleton-template-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={`template-${index}`}>
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export interface FullPageLoaderProps {
  label?: string;
  detail?: string;
  className?: string;
}

/**
 * Full-page boot & route-level Suspense fallback.
 */
export function FullPageLoader({
  label = "Loading workspace…",
  detail,
  className,
}: FullPageLoaderProps) {
  return (
    <div
      className={cn("cb-fullpage-loader", className)}
      role="status"
      aria-live="polite"
    >
      <div className="cb-fullpage-loader-card">
        <div className="cb-fullpage-loader-brand">
          <span className="cb-fullpage-loader-mark" aria-hidden="true">
            <CircuitBoard size={14} strokeWidth={1.8} />
          </span>
          <span>CircuitBench</span>
        </div>
        <ClosedLoopLoader decorative variant="interactive" />
        <p className="cb-fullpage-loader-label">{label}</p>
        {detail && <p className="cb-fullpage-loader-detail">{detail}</p>}
      </div>
    </div>
  );
}

export interface CanvasLoadingOverlayProps {
  label?: string;
  detail?: string;
  className?: string;
}

/**
 * Workspace & canvas view-transition loading overlay.
 */
export function CanvasLoadingOverlay({
  label = "Loading circuit…",
  detail,
  className,
}: CanvasLoadingOverlayProps) {
  return (
    <div
      className={cn("cb-canvas-loading-overlay", className)}
      role="status"
      aria-live="polite"
    >
      <div className="cb-canvas-loading-card">
        <ClosedLoopLoader
          width={48}
          height={30}
          decorative
          variant="interactive"
        />
        <p className="cb-canvas-loading-label">{label}</p>
        {detail && <p className="cb-canvas-loading-detail">{detail}</p>}
      </div>
    </div>
  );
}

export interface LoadingButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  loaderVariant?: LoaderVariant;
  iconOnly?: boolean;
}

/**
 * Dimension-locked button that overlays a CircuitBench loader while busy.
 */
export const LoadingButton = React.forwardRef<
  HTMLButtonElement,
  LoadingButtonProps
>(
  (
    {
      loading = false,
      loadingLabel = "Loading…",
      loaderVariant = "interactive",
      iconOnly = false,
      disabled,
      className,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={Boolean(disabled || loading)}
        aria-busy={loading || undefined}
        className={cn(
          "cb-loading-btn",
          loading && "is-loading",
          className
        )}
        {...props}
      >
        <span
          className="cb-loading-btn-content"
          aria-hidden={loading || undefined}
        >
          {children}
        </span>
        {loading && (
          <span className="cb-loading-btn-overlay">
            {iconOnly ? (
              <PcbTraceLoader decorative variant={loaderVariant} />
            ) : (
              <ResistorTraceLoader decorative variant={loaderVariant} />
            )}
            <span className="sr-only">{loadingLabel}</span>
          </span>
        )}
      </button>
    );
  }
);
LoadingButton.displayName = "LoadingButton";
