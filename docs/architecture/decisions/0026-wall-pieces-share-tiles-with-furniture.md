# 0026. Wall pieces share tiles with furniture

- Status: accepted
- Date: 2026-12-01

## Context

prompt-16 says objects must be placeable against or next to physical walls whatever the wall's facing. Until now ADR-0016's rule "one asset per cell per layer" made a wall piece and any furniture collide whenever they shared a tile, so a desk could not stand flush against a half wall or a door. A wall piece stands on a tile's edge, not in its middle, so the two do not really need the same space.

## Decision

- Physical wall pieces, meaning every placeable asset in the Walls tab (half walls, doors and corners), collide in their own class (`src/sandbox/grid.ts`, `collisionOf`). Furniture of any facing and footprint may share a wall piece's tile and stand flush against it.
- Two wall pieces on one tile still collide, and two solid non-wall objects still collide. Signs keep their own layer, ground pieces still collide with nothing, and wallpapers (wall themes) are unchanged.
- Draw order follows the wall piece's facing (`src/sandbox/resolve.ts`, `wallFaceSide`; `src/sandbox/scene.ts`). A sw or se piece sits on the tile's back edges and draws behind furniture on that tile; ne and nw pieces sit on the front edges and draw over it. A corner spans two edges, and only the sw corner keeps both at the back. Front-wall, entrance-door and legacy door tiles already draw in front of everything on their tile.
- This amends the placement rule of ADR-0016 ("one asset per cell per layer"); the rest of that decision stands.

## Consequences

- Easier: furniture can be placed flush against any wall piece in any facing, which the user asked for.
- Easier: clicking a shared tile picks the furniture, so the piece in front stays reachable.
- Harder: the drawn order of a shared tile depends on the wall piece's facing, so a new wall family must say whether it sits on the back or front edge.
- A wall piece no longer blocks its tile, so the green/red placement mark alone no longer tells the user that a wall piece is already there.
