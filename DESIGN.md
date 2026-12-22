# Cirkit Design System

This document defines the site-wide design system for **Cirkit**, covering every route under `src/app/(landing)` and `src/app/(app)` plus shared empty, loading, error, and not-found states.

> **Source of truth:** `src/styles/tokens.css` (imported by both `src/app/(landing)/layout.tsx` and `src/app/(app)/layout.tsx`).

---

## 1. One Identity, Three Levels

Every page shares the same green PCB color ramp, typography, spacing scale, buttons, forms, icons, and focus states. Decoration scales by context:

| Level | Routes | Feel | Decoration | Lenis |
| --- | --- | --- | --- | --- |
| **Playful** | `/`, `/about`, `/arduino-simulator`, `/breadboard-simulator`, `/circuit-design-software`, `/logic-gate-simulator`, `/schematic-editor`, `/electronics-tutorials/**` | Maker's graph-paper sketchbook, Fredoka headings | Blink mascot, story wire & purposeful doodles | **On** for `/` only |
| **Friendly** | `/login`, `/signup`, `/dashboard`, `/projects`, `/profile`, `/templates`, `/learn/**`, `/community/**`, `/gallery/**`, `/contact`, legal pages, error/empty/loading/404 | Warm green-paper chrome, Inter headings, calm bordered surfaces | Small spot illustrations only in empty, loading, and error states; **plain and readable on legal pages** | **Off** |
| **Focused** | `/editor`, `/schematic`, `/components` | Compact engineering tool, calm neutral `#f4f4f5` canvas | **Zero decoration on the canvas** | **Off** |

---

## 2. Color Tokens (`src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--bg-paper` / `--bg-app` | `#f6f8f6` | Main background for Playful & Friendly pages |
| `--bg-canvas` | `#f4f4f5` | Neutral canvas background for Focused editor |
| `--bg-surface` | `#ffffff` | Cards, panels, modals, top bar |
| `--bg-sidebar` | `#f0f4f1` | Secondary rails, subtle inset panels |
| `--bg-hover` | `#e6ede8` | Hovered neutral controls |
| `--bg-active` | `#dff3e9` | Selected / active soft surface |
| `--bg-note` | `#fef9c3` | Playful callouts and highlights |
| `--border-subtle` | `#dce5de` | Default hairlines and card borders |
| `--border-strong` | `#c2d0c6` | Emphasized borders and inputs |
| `--ink` / `--text-primary` | `#0b2e22` | Headings, brand ink, primary controls |
| `--text-secondary` | `#32483c` | Body text and labels (WCAG AA+) |
| `--text-muted` | `#4f6659` | Meta, captions, timestamps (WCAG AA+) |
| `--accent` | `#15803d` | Primary interactive accent, links, focus rings |
| `--accent-hover` | `#166534` | Hover/pressed accent state |
| `--accent-soft` | `#ecfdf5` | Soft green wash / confirmed state |
| `--mint` | `#6ee7b7` | Highlight fill on dark `#0b2e22` surfaces (use dark `#0b2e22` text) |
| `--danger` | `#b42318` | Errors, destructive actions, stop simulation |
| `--danger-vivid` | `#ef4444` | Overcurrent / LED red (lab & illustrations) |
| `--warning` | `#a16207` | Warnings and legal notices |
| `--led-yellow` | `#facc15` | Sparks, battery accents (lab & illustrations) |
| `--marker-blue` | `#2563eb` | Diagram annotations (playful callouts) |

---

## 3. Typography

Strictly **three** locally bundled font families (`src/app/fonts.ts`):

- `--font-display`: **Fredoka** (`500`, `600`) — Playful headings and brand wordmark.
- `--font-sans`: **Inter** (`400`, `500`, `600`) — UI controls, body copy, Friendly & Focused headings.
- `--font-mono`: **JetBrains Mono** (`400`, `500`, `600`) — Measurements, code, part counts, pin labels (`tabular-nums`).

Weights stay clean (`400`–`600`). Avoid `610`/`650`/`750` or negative tracking on small text. Sentence case is used across labels and headings.

---

## 4. Spacing, Radii, and Elevation

- **Spacing:** `4px` grid (`--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-10: 40px`, `--space-12: 48px`).
- **Radii:** Focused controls `4px`–`6px`; Friendly cards/buttons `6px`–`10px`; Playful sketchbook cards `10px`–`14px`.
- **Shadows:** Friendly & Focused use soft neutral elevation (`--shadow-sm`, `--shadow-md`, `--shadow-lg`). Playful cards use crisp offset ink shadows (`--shadow-ink-sm`, `--shadow-ink`).

---

## 5. Components & States

Every shared control supports: **default, hover, active, disabled, loading, and keyboard focus-visible**.

- **Buttons** (`src/styles/ui-primitives.css` `.cb-dash-button` and `src/components/ui/button.tsx`):
  - `primary`: `--ink` (`#0b2e22`) fill, `#ffffff` text, `--accent-hover` on hover.
  - `subtle` / `secondary`: `--bg-surface` fill, `--border-strong` border, `--bg-hover` on hover.
  - `confirmed`: `--accent` text, `--accent-soft` fill.
  - `danger`: `--danger` (`#b42318`) fill for destructive actions / running stop.
  - `focus-visible`: `2px solid var(--accent)`, `outline-offset: 2px`.
- **Forms / Inputs** (`src/components/ui/input.tsx`): `--border-strong` border, `--bg-surface` fill, focus ring `--accent`, error border `--danger`.
- **Feedback & States**:
  - `CircuitLoader` (`src/components/ui/CircuitLoader.tsx`)
  - `ErrorState` / `RouteError` (`src/components/ui/ErrorState.tsx`, `src/components/ui/RouteError.tsx`)
  - `CircuitNotFound` (`src/components/CircuitNotFound.tsx`)
  - `SmallScreenWarning` (`src/components/SmallScreenWarning.tsx`)
  - All empty/error states use `.cb-app-state` backed by shared tokens.

---

## 6. Focused Editor Layout (`/editor`, `/schematic`, `/components`)

- **Top bar** (`48px`): Cirkit mark, editable project name, save status, view tabs, sound toggle, account link.
- **Toolbar** (`>= 44px`, wraps gracefully): edit, undo/redo, transform, notes, wire color/routing, simulation start/stop (`--ink` when stopped, `--danger` when running).
- **Canvas** (`--bg-canvas` `#f4f4f5` with subtle dotted grid): zero decorative illustration, bottom-left zoom controls, top-left inspector (when selected), bottom-right actionable warnings.
- **Component library** (`270px` right panel, collapses to `0px`; overlays at `<= 860px`): category selector, grid/list toggle, search.

---

## 7. Illustration Rules

- Shared hand-drawn ink line-art style with flat green, red, and yellow accents (`public/landing/sketch/`).
- **Never** modify circuit component artwork (`public/art/`) or pin positions in `devices.json`.
- **No** decorative illustrations on legal pages or the editor canvas.

---

## 8. Motion Rules

- Shared easing `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` and durations `--dur-fast: 100ms`, `--dur-base: 160ms`, `--dur-sim: 180ms`.
- **Lenis smooth scroll** is enabled **only** on `/` (`LandingClient.tsx`). It must stay off on any page with independent scrolling panels or canvas gestures (`/editor`, `/schematic`, `/components`, `/dashboard`, etc.).
- Respect `prefers-reduced-motion: reduce` everywhere: disable Lenis, scroll pinning, parallax, looping pulses, and spark animations.

---

## 9. Responsive & Accessibility Rules

- Breakpoints: `<= 480px` (compact mobile), `<= 720px` (stacked legal/guide nav), `<= 860px` (editor library overlay), `<= 960px` (landing/friendly single column, zero scroll pinning).
- Zero horizontal overflow at `390px` and `1440px`.
- Contrast: `>= 4.5:1` for body and button text.
- Touch targets: `>= 44px` height on mobile controls.
- Full keyboard access, visible focus rings, semantic landmarks, and skip links.

---

## 10. Source Files (Verified Paths)

- Tokens: `src/styles/tokens.css`, `src/styles/ui-primitives.css`, `src/styles/tailwind.css`
- Editor & app styles: `src/styles/index.css`, `src/styles/loaders.css`
- Landing styles: `src/app/(landing)/landing.css`, `src/app/landing.module.css`
- Editor route: `src/app/(app)/(workspace)/(editor)/editor/page.tsx`
- Schematic route: `src/app/(app)/(workspace)/(editor)/schematic/page.tsx`
- Components route: `src/app/(app)/(workspace)/(editor)/components/page.tsx`
- Top bar: `src/components/TopBar.tsx`
- Toolbar: `src/components/Toolbar.tsx`
- Circuit canvas: `src/components/WorkspaceCanvas.tsx`
- Component library: `src/components/RightSidebar.tsx`
- Property inspector: `src/components/PropertyInspector.tsx`
- Canvas zoom controls: `src/components/CanvasZoomControls.tsx`
- Context menu: `src/components/WorkspaceContextMenu.tsx`
- Keyboard shortcuts dialog: `src/components/ShortcutsModal.tsx`
- Legal & SEO guides: `src/components/LegalPage.module.css`, `src/components/SeoGuidePage.module.css`
- Not-found & warnings: `src/components/CircuitNotFound.module.css`, `src/components/SmallScreenWarning.module.css`
