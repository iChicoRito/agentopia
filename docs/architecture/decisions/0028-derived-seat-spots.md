# 0028. Seat spots are derived from placed seat tiles

- Status: accepted
- Date: 2026-12-02

## Context

ADR-0017 makes a saved My Office office the live office: the user marks rooms, and the seats and shelves inside them become interaction points (`spotsFor`, `src/sandbox/rooms.ts`). That rule misses seats the user can still place: seats in Reception (its points are standing spots), and seats outside every marked room. Those seats were never sittable, and because a saved office is loaded like any layout, a point the file did not carry stayed missing.

A tileset tile says whether it is a seat, which sides block a step (`edges`) and which way it faces; `loadOffice` already builds `tiles`, `furniture`, `areas`, `isBlocked`, `areaAt` and `crosses` from the map. The bundled `default.tmj` already has a stored point on every seat it means to be used.

## Decision

- **One pure derivation, shared by both doors.** `deriveSeatSpots(map: SeatSource, stored: readonly Interaction[]): Interaction[]` in `src/office/seats.ts` adds one interaction for every seat furniture footprint tile that has no stored point at its `tx,ty`:
  - `area` from the map's areas; a seat outside every area is skipped (an interaction needs an area);
  - `facing` from the seat tile's own facing, `"sw"` when it has none;
  - `anim: "resting"` and no role: derivation does not invent `look` or `read`;
  - skipped when the seat tile itself is blocked, and when no adjacent inside, non-blocked tile is a legal approach under the tile's `edges`/`crosses` rule; and, when the stored points include an entrance point (the door), also skipped when it is walled off from the door — a 4-way flood fill of walkable cells using the same `isBlocked`/`crosses` rules must reach the seat's tile or one of its legal approach tiles. With no stored entrance point there is no start to flood from, so the local side check stands alone.
  - Stored points win: they are only read, never moved or duplicated. `SeatSource` is a structural subset of `OfficeMap` (`width`, `height`, `furniture`, `tiles`, `areaAt`, `isBlocked`, `crosses`), so the builder passes its own adapter and nothing imports the store, Pixi or a catalog.
- **Load-time path.** `loadOffice` parses the stored `interactions` first and then appends `deriveSeatSpots(map, map.interactions)`. Every map goes through it, so a saved office or a layout with an uncovered seat gains that seat's point without editing any file. It runs the same door-reachability gate, so it never appends a point the layout check would refuse. The bundled `default.tmj` produces exactly the same 17 points as before: the three seat tiles it leaves uncovered sit on the blocked wall column and are skipped as blocked.
- **Builder save.** `toTmj(doc)` keeps `spotsFor(doc)` exactly (desk `coding`, Library `reading` and `read`, shelf `look`, Reception's standing spots) and appends the same helper's points for seat tiles those miss, passing the room spots as stored. Dedupe is by `tx,ty`, so a room point is never doubled. `seatSourceOf(doc)` in `src/sandbox/rooms.ts` adapts an `OfficeDoc` with the same blocked-cell and edge rules `loadOffice` uses, and a `tiles` map built from `tileMeta`/`faceOfGid` for the used gids; `TileMeta` gained `edges`. No hardcoded asset list. `fromTmj` still never reads interactions back: the rooms remain the truth, and the loader derives whatever a saved file lacks.

## Consequences

- Easier: a placed seat is sittable in the live office whether or not the saved file already carries its point, and the next save stores it too.
- Easier: the loader and the builder share one rule, so what a saved office saves and what the live office shows cannot drift.
- Harder: furniture in no marked area stays decoration; a seat without an area gets no point (by design).
- Harder: derivation now gates on door reachability, so a derived point can never make `validateLayout`'s entrance check fail; a hand-placed (stored) Reception point still must pass it, and an unreachable one can still refuse a layout.
- Harder: derivation knows no roles or room anims, so every derived point is `resting`; only room spots keep `coding`/`reading`/`look`.
- Harder: because every walkable seat in an area now has a point, `Reservations`' overflow for the `read` role no longer reuses a seat that has only a resting point; the reader stands on a free tile instead. The one test fixture adapted for this is `controller.test.ts`'s intentionally uncovered sofa (its approach sides are walled so it still tests overflow).
- No `formatVersion` change: `interactions` were already written and were already ignored on read, and an older build keeps ignoring the extra points.
