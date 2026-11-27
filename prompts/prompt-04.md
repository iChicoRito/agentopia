# Objective: Pixel-art redesign of the Agentic Office desktop GUI

## Goal

Redesign the full desktop GUI as a flat, 2D pixel-art utility with a consistent look across buttons, text, borders, icons, forms, and panels. Users should be able to see which agents are active, what they’re doing, and where to find details at a glance.

## Success Criteria

- Review every screen in the running app. Check small and large windows, compact mode, and Windows display scaling at 100%, 125%, and 150%.
- Check that text stays readable with long file paths, many active agents, and a replay in progress.
- Capture before-and-after screenshots. Run the existing UI tests and build.

## Constraints

- Change only the app-owned GUI. Preserve the isometric office map, sprites, animations, camera, and interactions.
- Preserve existing workflows, shortcuts, settings, and data connections, including how zoom, compact mode, and replay work.
- Use flat, opaque fills and clear dividers. Omit gradients, glow, glass effects, oversized headings, pill badges, decorative numbering, and filler copy. Give each panel a clear purpose.

## Context

The existing desktop interface uses React. The isometric office runs inside a viewport within that interface.

## Tasks

### Establish the visual style

- Inventory the existing screens and controls before editing. Reuse existing components and share CSS tokens for color, type, spacing, and borders.
- Use deep navy surfaces, blue-grey panels, and warm off-white text. Reserve amber for items that need attention, keep agent identity colors recognizable, and pair status colors with readable text or shapes.
- Use square corners, crisp pixel borders, and stepped details where they clarify a control. Give buttons a one-pixel highlight on the top and left and a darker bottom edge. Reverse the edge treatment when pressed. Draw icons on a shared pixel grid and give them click targets larger than the artwork. Keep controls keyboard-accessible with a distinct focus outline.
- Use a legible pixel typeface for navigation, buttons, headings, and short status labels. Keep logs, paths, commands, and longer descriptions readable and selectable. Use tabular numerals for timestamps and counts. Use direct labels such as “Pause,” “Stop replay,” and “Open layouts folder.”

### Apply the style throughout the GUI

- **Navigation and shell** — Office, History, Integrations, and Settings navigation, plus the connection indicator, zoom controls, and compact-window control.
- **Live monitoring** — Workspace and agent tree, agent details, activity feed, panel toggles, and state indicators. Make “Observed” and “Inferred” distinguishable without color.
- **History and replay** — Workspace filter, session rows, timestamps, playback controls, and a clearly visible replay indicator.
- **Integrations and Settings** — Setup steps, hook previews and confirmations, settings groups, checkboxes, dropdowns, and text inputs.
- **Shared states** — Hover, focus, selected, loading, empty, error, and disabled states. Restyle existing tooltips and inline feedback.
