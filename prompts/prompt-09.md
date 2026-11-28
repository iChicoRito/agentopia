# Objective: My Office sandbox UI/UX enhancement

## Goal

Make the My Office sandbox look and feel like a polished, game-style office builder.

- Redesign the empty state.
- Replace the "Open office" modal with a visual picker that shows each saved office as a card with a thumbnail.
- Improve the builder layout, visual hierarchy and asset alignment.
- Add keyboard shortcuts, a guided tour, and canvas panning.
- Make custom offices selectable as an office layout.
- Improve the "New office" modal with a visual size preview.

## Success Criteria

- The empty state is centered in the page and has a stronger visual design.
- Saved offices appear as cards. Each card shows a thumbnail image of that office.
- Every asset in the Assets panel has its sprite and label centered in its cell, with consistent sizing.
- Every builder tool has a keyboard shortcut, including the eraser and deselecting a selected tile.
- A step-by-step tour covers every part of the sandbox. Each step spotlights the part it explains, like a game tutorial.
- The user can drag to pan the office canvas.
- A custom office, once created, appears in the Office layout selection.
- The "New office" modal shows a sprite thumbnail of the office at the chosen size.

## Context

- Screen: the **My Office** page in Agentopia.
- Current empty state: a dashed box at the top of the page with a grid icon, "Create your first office", a short description, and **New office** / **Load** buttons. The box is not vertically centered and leaves most of the page empty.

  ![](orca-paste-1795797204305-8474b01f-58ef-40f2-9e25-f0dc4b17a19c.png)

- Current "Open office" modal: a plain text list of saved office names, with **Cancel** and **Open** buttons.

  ![](orca-paste-1795797244090-355bf314-45d7-41be-bb37-e1633785d4ad.png)

- Current builder: a toolbar at the top (office name, New, Save, Duplicate, Open, Select tool), the isometric office canvas, zoom controls (−, 2×, +, fit) at the bottom right, and an **Assets** panel on the right. The panel has category tabs (Floors, Walls, Seating, Furniture, Decor, Equipment), a two-column asset grid, and a "Show legacy" switch.

  ![](orca-paste-1795797312273-b573ce7a-9141-4172-b3db-f64fa3e69e21.png)

- Current asset grid: each sprite and label is left-aligned in its cell, not centered. Long labels are cut off (for example "Walkway lane,...").

  ![](orca-paste-1795797355143-25aa61c0-36db-4879-ba51-c49fa6bcc542.png)

- Office layout selection: **Settings > Office layout**, a **Layout** dropdown (currently "Default") with an **Open layouts folder** button.

  ![](orca-paste-1795797504273-feb6d985-03bd-4501-835b-55913d1beb10.png)

- Current "New office" modal: a Name field, Size options (Small 12 × 12, Medium 20 × 20, Large 32 × 24, Custom), Type options (Blank, Startup, Corporate, Tech Lab, Creative Studio) as text-only radio cards, a warning when the name already exists, and **Cancel** / **Create office** buttons. Nothing shows what the chosen size looks like.

  ![](orca-paste-1795797518605-ce44790f-146d-486e-850c-6d3a6ae9b3f7.png)

## Tasks

### Empty state
- Redesign the empty state and center its content in the page.

### Load office
- Replace the "Open office" modal with a card view of saved offices, in a game-style layout.
- Show each office's thumbnail (an actual image of the office) on its card.

### Builder layout
- Improve the overall design, GUI layout, game-style look and visual hierarchy of the sandbox.
- Make all assets in the Assets panel consistent in size and centered in their cells.

### Controls
- Add keyboard shortcuts for all tools, including the eraser.
- Add a way to deselect a selected tile, with a keyboard shortcut.
- Add drag-to-pan for the office canvas.

### Tour
- Add a guided tour of every part of the sandbox.
- Each step spotlights the part it explains and dims the rest, like a game tutorial.

### Office layout
- Add custom offices to the Office layout selection after they are created.

### New office modal
- Show a sprite thumbnail of the office at the selected size, so the user can see how big it is.
- Improve the modal's overall UI/UX.

## Open Questions

- Which keys map to which tools? Is there a preferred scheme?
- Which input pans the canvas: left-drag with a pan tool, middle-mouse drag, Space + drag, or all of these?
- When does the tour start: automatically on first visit, from a help button, or both? Can the user skip or replay it?
- Should the "New office" preview also reflect the selected Type (floor style), or only the size?
- Is the thumbnail for saved offices a render of the saved map, generated on save, or something else?
- Where exactly should custom offices appear for layout selection: the Settings > Office layout dropdown only, or also elsewhere?
