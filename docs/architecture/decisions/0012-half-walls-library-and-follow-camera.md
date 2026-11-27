# 0012. Half walls, a library visit for exploration, and a follow camera

- Status: accepted
- Date: 2026-11-26

## Context

The 40×26 office bounded every room with glass partitions. They were light and unobtrusive, but at 1× they nearly vanish, so the departments stopped reading as rooms. Potted plants filled the plaza between the rooms; they were decor, and the user asked for them gone from the floor.

Three other things did not match how the office is used:

- A codebase exploration had no home of its own. Searching files was "reading" and happened at a desk, so an agent sent to look through a repository sat still in Engineering.
- Selecting an agent moved nothing: the camera stayed wherever it was, so a selected agent was often off screen while it walked.
- A parent agent with many helpers showed every helper at once. With twenty helpers the list pushed every other agent off screen.

prompt-03 asked for all four changes, plus consistent furniture placement and full facing coverage.

## Decision

### Half walls replace glass

- **No glass partition is placed in the office.** The `glass_x` and `glass_y` tiles stay in the tileset, so a saved layout that uses them still loads and draws them.
- Every room boundary is a **half wall**: `half_wall_x_*` on a tile's back edge, `half_wall_y_*` on its left edge. It is 14 px tall, a third of the 48 px back wall, with a light cap course, and blocks the edge it stands on the way glass did.
- Half walls keep the **same doorway gaps** the glass runs had, so every route and every interaction point stays reachable through the same doorway.
- Furniture never stands in a partition tile: a piece always sits one tile clear of a wall row.

### No potted plants on the floor

- **No `plant` or `plant_tall` is placed.** Both tiles stay defined, so layouts that place them keep working, and the palette's leaf and pot ramps are unchanged for the trees and the sofas' fabric.

### The Library is the exploration room

- `researching` sends an agent to the Library and, on arrival at a bookshelf, plays the research animation while it "looks for a book".
- `reading` by a **helper** (the app's exploration agents: an Explore subagent starts in Reading) plays the same Library visit: walk to a shelf, look, then walk to a reading seat and sit with the reading animation. A lead agent's `reading` stays at its own desk, because writing and reading alternate all the time during work and a walk across the office on every switch would look broken.
- The map marks the two kinds of place with a **role**: `look` spots stand in front of a shelf, `read` spots are the seats. An interaction point without a role keeps the old behaviour, so no older layout changes.
- The controller takes the look spot first, pauses, then claims a reading seat in the same room. Reservations remember the two roles separately, so a crowded Library still seats its readers, and an area with no point of the requested role falls back to a free tile instead of failing.

### The camera follows the selected agent

- Selecting an agent, from the sidebar or by clicking its mascot, centres the camera on it at 2× or closer and keeps it centred while it walks.
- The camera eases toward the agent and stays on whole screen pixels; a zoom change lands at once.
- Dragging the view stops the follow; selecting the agent again resumes it. Zooming while following keeps the agent centred instead of anchoring on the cursor, which would push it off screen.
- The office moves the camera before it draws, so a followed agent's name tag never trails its body by a frame.

### Collapsible helpers in the sidebar

- A parent with helpers gets an expand/collapse button; helpers stay nested under their parent.
- Parents start expanded, so a new helper is never hidden. Folding or unfolding a parent also works from the keyboard (left and right arrows), and the arrow keys skip folded rows.
- A helper selected from anywhere (the office, the details panel) expands its parents.

### Facing coverage

- Every character sheet already carries all four facings. The Claude mascot keeps its approved front and back art and mirrors the east facings at runtime; a test asserts every activity resolves to a real tag in all four.
- Furniture covers both planes the camera sees. A `_se` variant is the same drawing with the floor axes exchanged (drawn by `Origin.swap`), so `bookshelf_se`, `whiteboard_se` and `diagram_board_se` face a left wall's room instead of the wall.
- Armchairs now exist in **all four facings** and look at their own table; they block no edges, like task chairs, so a chair that faces its table can still be entered.
- Signs and posts stand clear of the partition rows and face their rooms.

### Tiles appended

- `half_wall_x_cream`, `half_wall_x_blue`, `half_wall_y_cream`, `half_wall_y_blue`, `bookshelf_se`, `whiteboard_se`, `diagram_board_se`, `armchair_ne`, `armchair_nw`, `armchair_ne_front`, `armchair_nw_front`.
- **Append only.** Nothing before them moves, so saved layouts keep their tiles.

## Consequences

**Easier:**

- The departments read as rooms at every zoom, and every piece faces into the room it stands in.
- Exploration is visible as a place and a behaviour, not a state alone.
- A selected agent stays on screen wherever it walks.
- A parent with twenty helpers costs one row until it is expanded.

**Harder, and limits we accept:**

- The half walls are shorter than the back walls on purpose: a taller partition would hide the characters behind it at 1×, but the shorter one shows less of the room boundary from far away.
- The Library visit adds one leg to a walk, so an exploring helper takes a couple of seconds longer to settle.
- Follow keeps the camera on the agent and can park the map edge in the background near the office's border; there is no clamping.
- A lead agent's file reads still happen at its desk, so a single reading state looks different depending on whether the agent is a helper. The sidebar's helper nesting and the role of the agent are what tell them apart.
- Glass and plant tiles keep their slots forever, because old layouts store tiles by position.

## What this replaces

Nothing is reversed. ADR-0011's size, departments and routing stand; this ADR adds half walls in place of the glass, the Library visit, the follow camera and the collapsible tree, and it notes that glass and plants are no longer placed.
