# 0016. My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\`

- Status: accepted
- Date: 2026-11-27

## Context

prompt-08 asks for a second office the user builds: pick a size and a starting layout, then paint floors, back walls and furniture with a panel of the app's own art. It is not the live office. It must not show agents, it must let a user save more than one office, and a saved office must open in Tiled.

The live office is built from a Tiled map that only the art tool writes, and Settings treats every `.tmj` in `layouts\` as a walkable layout: it validates rooms, interaction points and reachability. A user-made office has no rooms and no agents to walk, so it cannot pass that check and must not be mixed with it.

## Decision

- My Office is a separate view with its own Pixi scene and its own zustand store. It never shows agents. The live office is unchanged apart from the shared `src/office/tileArt.ts` texture extraction.
- The office in memory holds the user's choices: a floor material per cell, a `WallPaint` per back-wall cell, and base asset ids. `src/sandbox/resolve.ts` alone derives the drawn tiles: floor edge variants, the wall corner, `_edge` pilasters and `_win` windows, `_join` pieces, the composite sofa halves, and door and piece twins. The same `OfficeDoc` feeds the scene and the saved file, so what is drawn is what is saved.
- Wall joins are found by the wall segment a piece draws on the shared tile edge, not by one guessed neighbour cell: a run continues on the next cell of the row or column or on the diagonal cell across the line, and only a piece of the same wall theme joins. A low half-wall corner is drawn turned to the facing whose arms meet the straight runs beside it; with no run on either arm, or a tie, it keeps the facing the user placed, and the placement ghost previews the turn. A T-junction where a run meets a corner's outer L on both sides is not supported and would need new corner art.
- A saved office is a Tiled `.tmj` file in the app data `offices\` folder; the file stem is the name. Map properties are `officeType` and `formatVersion` (1); furniture objects carry a `uid` property; `areas` and `interactions` are empty. A file with no `formatVersion` is read as version 1, which only a hand-made file can be. Saved offices are not Settings layouts: `loadOffice`, `parseLayout` and `validateLayout` never run on them, and they never appear in Settings. The office list does not hide starter names (`default-office` and `built-in-office` are allowed office names) and lists up to 500 files, so a saved office never drops off the list; names Windows keeps for its own devices (`CON`, `NUL`, `COM1`, `LPT1`) are refused, because there the save would write to a device instead of a file. The folder holds no tileset, so opening a saved office in Tiled needs `tiles.tsj` and `tiles.png` copied in from the layouts folder. The uninstaller keeps the folder unless the user ticks "Delete the application data".
- Customization uses existing art variants only (the user's ruling): floor materials, back-wall themes and windows, and asset families. There is no tint and there are no new tiles; `npm run art` is not involved.
- Placement rules and rotation: a footprint must lie inside the office; one asset per cell per layer (object, ground, wall); objects may stand on back-wall cells in front of the wall; wall signs only on a back-wall cell of their own side (sw on row 0, se on column 0, both on the corner); saved files are not checked for overlaps on load because My Office never writes one. Rotation turns clockwise with `ROTATE_CW`, skipping facings an asset lacks, and keeps the far corner `(tx, ty)` fixed; the pointer's cell is the ghost's far corner.
- **Amended by [0026](0026-wall-pieces-share-tiles-with-furniture.md): physical wall pieces collide in their own class, so furniture may share their tile and stand flush against them.**
- Panel rulings from the user: the asset panel is a fixed 240 px wide with no resize; legacy art is hidden behind a "Show legacy" switch; derived pieces (wall `_edge`, corners, `_join`, door `_open` twins, `*_front` overlays) never appear in the panel and are placed automatically.

## Consequences

- Easier: a new office is one dialog (name, size, starting layout). What is drawn is what is saved, so a saved file shows the same office it did in the app.
- Easier: a saved office opens in Tiled once `tiles.tsj` and `tiles.png` sit beside it (copy both from the layouts folder), and the size stays small: at most 48 tiles a side, at least 8.
- Harder: two pipelines to keep in step. `resolve.ts` picks the drawn tiles from the user's choices, and `fromTmj` reads them back from the file; a change to one must reach the other.
- Harder: a saved office cannot be validated as a walkable layout, so the sandbox never measures reachability. Overlaps and stray pieces are not repaired on load either.
- Harder: a file holds tiles, not intent, so one choice is lost on the way back. A window set on a back-wall cell whose run changes theme there is not kept: the tile becomes an `_edge` pilaster, and reading the file back gives that cell `window: false`.
- No undo. Saving has no history, and there is no delete or rename of a saved office: save under a new name, or overwrite the old one.
- What this replaces: nothing. It adds a second pipeline next to the live office's map loader, which ADR-0005 and ADR-0014 keep for the live office only.
