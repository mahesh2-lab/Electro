---
name: "CircuitBench Workbench"
description: "A crisp, engineering-grade light-mode design system for CircuitBench, pairing deep PCB-emerald accents with drafting-paper neutrals and clear typographic hierarchy."
---

## Overview

CircuitBench is a web-based circuit design and simulation platform built for hobbyists, makers, students, and educators. Matching the CircuitBench Editor specification (`#f4f4f5` app background, `#ffffff` raised surfaces, `#fafafa` sidebar, `#18181b` primary controls, and `#1e5a8a` blue focus/selection accent), the interface uses a light, low-decoration engineering-tool style that keeps circuit schematics and component artwork legible.

## Colors

The palette mirrors the shared tokens in `src/styles/ui-primitives.css` from the CircuitBench Editor: neutral zinc surfaces (`#f4f4f5`, `#ffffff`, `#fafafa`), crisp `#18181b` primary controls, `#1e5a8a` blue for interactive and selected states, and `#166534` simulation green for positive confirmation and live traces.

- **Primary & Primary Container:** `#18181B` (`--text-primary`) for primary CTAs (`+ New project`, `Resume project`, `Start Simulation`) and the CircuitBench brand mark.
- **Secondary (Interactive Accent):** `#1E5A8A` (`--accent`) with `#E7EEF4` (`--bg-active`) soft surface for focus outlines, active navigation, and selected states.
- **Surfaces:** `#F4F4F5` (`--bg-app`) application background, `#FFFFFF` (`--bg-surface`) cards and raised controls, `#FAFAFA` (`--bg-sidebar`) sidebar, `#ECECEF` (`--bg-hover`) hover surface, and `#E4E4E7` (`--border-subtle`) hairline borders.
- **Status & Semantic:** `#166534` (`--sim-green`) for simulation and auto-save confirmation, `#B42318` (`--danger`) for destructive/stop states, and `#A16207` (`--warning`) for simulation warnings.

```yaml
colors:
  success: "#166534"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#A16207"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  grid-paper: "#FFFFFF"
  light:
    primary: "#18181B"
    on-primary: "#FFFFFF"
    primary-container: "#18181B"
    on-primary-container: "#FFFFFF"
    secondary: "#1E5A8A"
    on-secondary: "#FFFFFF"
    secondary-container: "#E7EEF4"
    on-secondary-container: "#17476E"
    tertiary: "#166534"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#DCFCE7"
    on-tertiary-container: "#14532D"
    error: "#B42318"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F4F4F5"
    on-background: "#18181B"
    surface: "#F4F4F5"
    surface-dim: "#E4E4E7"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FAFAFA"
    surface-container: "#ECECEF"
    surface-container-high: "#E4E4E7"
    surface-container-highest: "#D4D4D8"
    on-surface: "#18181B"
    surface-variant: "#E7EEF4"
    on-surface-variant: "#52525B"
    outline: "#71717A"
    outline-variant: "#E4E4E7"
    inverse-surface: "#18181B"
    inverse-on-surface: "#FAFAFA"
    inverse-primary: "#E4E4E7"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#9AD2BE"
    on-primary: "#00382B"
    primary-container: "#1A5344"
    on-primary-container: "#FFFFFF"
    secondary: "#B5CCC2"
    on-secondary: "#21342E"
    secondary-container: "#394D46"
    on-secondary-container: "#E0F2EA"
    tertiary: "#FDB5A9"
    on-tertiary: "#50231C"
    tertiary-container: "#6F3C34"
    on-tertiary-container: "#FFFFFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#111413"
    on-background: "#E1E3E0"
    surface: "#111413"
    surface-dim: "#111413"
    surface-bright: "#373A38"
    surface-container-lowest: "#0C0F0E"
    surface-container-low: "#191C1B"
    surface-container: "#1D201F"
    surface-container-high: "#282B29"
    surface-container-highest: "#323534"
    on-surface: "#E1E3E0"
    surface-variant: "#404945"
    on-surface-variant: "#BFC9C3"
    outline: "#8A938E"
    outline-variant: "#404945"
    inverse-surface: "#E1E3E0"
    inverse-on-surface: "#2E312F"
    inverse-primary: "#316858"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

A crisp engineering type system pairs **Inter** for interface headings, labels, and body copy with **JetBrains Mono** for timestamps, voltage/current readouts, and component counts. All numeric readouts use `tabular-nums`.

```yaml
typography:
  display-md:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop-first application shell with a persistent `240px` left navigation sidebar and a fluid main workspace constrained to `max-w-7xl` (`1280px`). Below `lg` (`1024px`), the sidebar collapses behind a header menu toggle and multi-column grids stack cleanly. Spacing follows a strict `4px` / `8px` grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 32px
```

## Elevation & Depth

CircuitBench relies on **tonal surface layering** and **low-contrast hairline outlines** (`1px solid outline-variant`) rather than heavy drop shadows. Cards sit flat on `#F8FAF7` with crisp `#FFFFFF` fills and subtle hover border/elevation transitions. Only floating menus or active primary buttons use minimal ambient shadow.

## Shapes

Small, crisp radii matching the CircuitBench Editor (`2`, `3`, `4`, and `6` pixels): `6px` (`md`) for cards and panels, `4px` (`DEFAULT`) for buttons, inputs, segmented tracks, and navigation items, `3px` (`sm`) for inner active tabs and compact icon wells, and `9999px` (`full`) for circular avatars and status pills.

```yaml
rounded:
  sm: 3px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, immediate, and restrained—like snapping a component onto a breadboard. Hover and focus transitions resolve in `120ms`, while panel or drawer transitions take `200ms`. No decorative loops or layout-thrashing animations.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Clear, encouraging, and practical—written for makers and students without talking down or using marketing buzzwords.
- **Capitalisation:** Sentence case for headings, buttons, and labels (`Start from a template`, `Resume project`, `New project`).
- **Action labels:** Verb-led and outcome-specific (`Resume project`, `Open template`, `New project`, `Browse all`).
- **Metadata & timestamps:** Compact, scannable figures (`5 components`, `Updated 2h ago`, `Dec 14, 2026`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
