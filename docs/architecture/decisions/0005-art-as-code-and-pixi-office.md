# 0005. Office art is code; the office is drawn with PixiJS from the unified format only

- Status: accepted
- Date: 2026-11-24

## Context

Milestone 3 adds the isometric office and the agent mascots. The spec asks for professional, consistent pixel art that follows four reference images, the Claude Code terminal mascot in one colour per agent, no humanoid characters, sharp pixels, correct depth, A* movement, and states that never look more certain than the evidence. Aseprite and Tiled are not installed here, and the project adds no art dependencies.

## Decision

- All art is authored as code in `tools/pixel-art/` (Node 24 runs the TypeScript directly; no dependencies). One palette of 4-shade ramps, one light direction, one outline rule (`docs/art/style-guide.md`). `npm run art` writes PNG sheets with Aseprite-style JSON (`src/assets/sprites/`) and a Tiled tileset and map (`src/assets/office/tiles.tsj`, `office.tmj`), so Aseprite and Tiled can edit them later.
- The mascot is drawn in agent ramp 0; the app swaps that ramp for each agent's colour once at load.
- The office view (`src/office/`) uses PixiJS 8 and reads only `AgentView`. Pure modules hold the logic and are unit-tested: Tiled loader, A* (8 directions, no corner cutting), reservations of interaction points, depth sort, integer camera, the Phase 8 activity map, and the character controller (dwell, retarget at tile boundaries, no teleport).
- Inferred states look inferred: dotted floor ring, hollow indicators, "?" after the name.

## Consequences

- Every pixel can be regenerated and reviewed as a diff; changing the tile size or palette means re-running one command.
- Art quality depends on hand-written drawing code; complex shapes cost more code than in a paint program.
- The bundle grows by PixiJS (about 650 kB in total, loaded from disk).
- Pixi generates shader code with `new Function`; the app imports `pixi.js/unsafe-eval` so the strict CSP needs no `unsafe-eval`.
- The CSP also allows `media-src 'self' data:`: Vite inlines small sound files as `data:` URIs, so UI sounds play in the embedded release build.
