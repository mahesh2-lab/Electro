# CircuitBench editor design

This document describes the existing circuit editor at `/editor` for the
designers and developers who maintain it. It covers the editor workspace and
its directly rendered controls only; it does not define the dashboard, project
library, or other application pages.

## Design intent

Keep the circuit itself as the primary work surface. Use compact, neutral
controls around a flexible canvas so people can place parts, connect pins,
inspect values, and run a simulation without leaving the workspace.

The interface uses a light, low-decoration engineering-tool style:

- Keep tool groups compact and visually related.
- Use the blue accent to identify interactive and selected states.
- Reserve the dark primary button for simulation control.
- Keep component artwork and the dotted canvas grid legible against light
  neutral surfaces.
- Use labels, icons, and keyboard shortcuts together where space allows.

## Workspace layout

The editor fills the viewport. The top bar and toolbar stay above the main
workspace; the circuit canvas takes the remaining space, with the component
library docked on the right.

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Top bar: brand · project name · view tabs · sound · account          │
├─────────────────────────────────────────────────────────────────────┤
│ Toolbar: edit · undo/redo · transform · notes · wire · simulation    │
├───────────────────────────────────────────────────────┬─────────────┤
│                                                       │ Component   │
│ Circuit canvas                                       │ library     │
│                                                       │ 270 px      │
│  Inspector (when selected)                            │             │
│                                                       │             │
│ Zoom controls                         Simulation      │             │
│                                        warnings        │             │
└───────────────────────────────────────────────────────┴─────────────┘
```

The diagram shows the library expanded. The canvas is flexible and has a
minimum width of zero so it can share the workspace with the library. The
library is 270 pixels wide when expanded and collapses to zero width; its
toggle remains available at the canvas edge.

### Top bar

The 48-pixel top bar contains the CircuitBench mark, editable project name,
save status when available, workspace view tabs, sound-effects toggle, and
account link. The active view uses a white surface and a subtle border/shadow
inside a pale segmented control.

### Editing toolbar

The toolbar is at least 44 pixels high and can wrap when its contents need more
space. Group related actions:

- Copy, paste, and delete
- Undo and redo
- Rotate clockwise and counter-clockwise
- Add and show or hide notes
- Choose wire color and wire routing style
- Start or stop the simulation

Disable actions that cannot apply, such as paste with an empty clipboard or
component transforms without a component selection. Show the simulation
control as a dark button when stopped and a danger-colored button when running.

### Circuit canvas

The canvas occupies the remaining main area. Render the circuit on a light
gray surface with a subtle dotted grid. Circuit parts, pins, wires, notes,
selection, connection previews, and simulation feedback live on this surface.

Keep canvas controls as overlays so they do not consume drawing space:

- Place zoom out, zoom percentage, zoom in, and **Fit** at the bottom-left.
- Show the property inspector near the top-left only when a part or parts are
  selected. Use it for component name, editable properties, and selection
  actions.
- Place simulation warnings near the bottom-right. When a warning identifies
  components, make it actionable so selecting it focuses the affected parts.
- Anchor the context menu at the pointer and keep it inside the canvas bounds.

When the circuit is empty, show a short instruction in the center of the
canvas: drag a component from the library onto the grid, then select pins to
draw wires.

### Component library

The right-side library is a 270-pixel panel with a light neutral background.
Its header contains a category selector, grid/list toggle, and component
search. List components by category in a vertically scrollable region.

In grid view, use compact cards with device artwork and a short name. In list
view, show the artwork, name, reference prefix, pin count, and model. Allow
dragging a component onto the canvas or double-clicking it to place it.

Show explicit loading, registry-error, and no-results messages in the library.
When the registry fails, also show the workspace-level error banner with a
retry action.

## Visual tokens

The editor's shared visual tokens are defined in `src/styles/ui-primitives.css`.
Maintain these values when extending editor controls.

| Token | Value | Use |
|---|---|---|
| `--bg-app` | `#f4f4f5` | Canvas and application background |
| `--bg-surface` | `#ffffff` | Top bar, toolbar, and raised controls |
| `--bg-sidebar` | `#fafafa` | Component library and secondary surfaces |
| `--bg-hover` | `#ececef` | Hovered neutral controls |
| `--bg-active` | `#e7eef4` | Selected or active soft surface |
| `--border-subtle` | `#e4e4e7` | Default dividers and control borders |
| `--border-strong` | `#d4d4d8` | Emphasized neutral borders |
| `--text-primary` | `#18181b` | Main text and primary controls |
| `--text-secondary` | `#52525b` | Supporting labels and icons |
| `--text-muted` | `#71717a` | Secondary metadata |
| `--accent` | `#1e5a8a` | Focus, selection, and interactive emphasis |
| `--accent-hover` | `#17476e` | Hovered accent controls |
| `--accent-soft` | `#eef4f8` | Soft accent surface |
| `--sim-green` | `#166534` | Positive confirmation states |
| `--danger` | `#b42318` | Destructive and running-stop states |
| `--warning` | `#a16207` | Warning emphasis |

Use Inter for interface text and JetBrains Mono for numeric readouts and
engineering values. The shared type scale is compact: controls and metadata
typically range from 10.5 to 13.5 pixels, while the brand is 14.5 pixels.

Use small radii for controls and panels: 2, 3, 4, and 6 pixels. Use shadows
sparingly to separate overlays such as the inspector, context menu, and zoom
control from the canvas.

## Interaction and feedback

Keep feedback immediate and tied to the action:

- Hover changes the surface or border; press feedback is brief.
- Use a visible blue focus outline for keyboard focus.
- Use disabled styling and a not-allowed cursor when an action is unavailable.
- Show copy confirmation briefly, and show the saved timestamp when the editor
  has one.
- While simulation runs, disable editing actions that cannot safely change the
  circuit. Use status colors and targeted warnings to show simulation results.
- Respect `prefers-reduced-motion` by removing nonessential transitions and
  animations.

The editor provides a keyboard-shortcuts dialog with `?`. Keep shortcut labels
consistent with the actions in the toolbar and canvas. The project name can be
renamed in place; Enter commits the edit and Escape exits it.

## Responsive behavior

The toolbar wraps rather than introducing a separate editor layout. At widths
of 860 pixels and below, the component library overlays the right edge of the
workspace and the saved-time label is hidden. At widths of 680 pixels and
below, the top bar reduces the spacing between right-side controls.

Preserve access to the project name, workspace controls, and library toggle at
narrow widths. The editor styles do not define a separate mobile navigation or
a mobile-specific canvas interaction model.

## Accessibility

Keep visible focus indicators and accessible names on icon-only controls.
Preserve the toolbar role and label, the canvas accessible name, the current
view indication, and the library's accessible name. Context menus support
Escape and arrow-key navigation; dialogs expose a title and modal semantics.

The component cards currently rely on drag and double-click placement. When
changing this interaction, provide a keyboard-accessible way to place a
component as well.

## Source files

The editor design is implemented by these files:

- [Editor route](src/app/(workspace)/editor/page.tsx)
- [Workspace shell](src/components/WorkspaceShell.tsx)
- [Top bar](src/components/TopBar.tsx)
- [Toolbar](src/components/Toolbar.tsx)
- [Circuit canvas](src/components/WorkspaceCanvas.tsx)
- [Component library](src/components/RightSidebar.tsx)
- [Property inspector](src/components/PropertyInspector.tsx)
- [Canvas zoom controls](src/components/CanvasZoomControls.tsx)
- [Context menu](src/components/WorkspaceContextMenu.tsx)
- [Keyboard shortcuts dialog](src/components/ShortcutsModal.tsx)
- [Shared editor styles and tokens](src/styles/index.css)
