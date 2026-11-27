# 0017. My Office rooms; a saved office can be the live office

- Status: accepted
- Date: 2026-11-28

## Context

prompt-09 asks that an office built in My Office can be picked as the office layout, so agents work in it. ADR-0016 kept saved offices out of Settings: their `areas` and `interactions` layers were empty, so they could not pass `validateLayout`. The live office needs the five required rooms (Reception, Engineering, Meeting room, Library, Lounge), each with at least one interaction point, all reachable from the entrance.

The user chose a Rooms tool (2026-11-28) over guessing rooms from the furniture: the user marks the rooms, and the app works out where agents sit or stand.

## Decision

- **Rooms are rectangles the user marks.** My Office has a Rooms tool (key M): pick a room, then drag on the floor. A room is one rectangle per area id; drawing it again moves it. Two rooms never share a cell, because the live office must know which room a spot is in; an overlapping rectangle is refused with "Overlaps Lounge". The offered rooms are the five required ones plus Planning, Architecture, Testing, Review and Break room. There is no Server room: no agent state goes there.
- **Spots are derived, never drawn by hand.** `src/sandbox/rooms.ts` (`spotsFor`) turns the rooms and the furniture into interaction points:
  - Every seat tile in a room becomes a spot. It faces the way the seat faces and plays the room's anim, the same anims `tools/pixel-art/default.ts` uses (coding, planning, reading, resting, architecting, testing, reviewing). Library seats get the `read` role.
  - A bookshelf or card catalogue whose front cell lies in the Library gives a `look` spot there, facing the shelf.
  - Reception gets up to four free cells, front-most first, with the `spawn` anim. Its first spot is the door.
  - Blocked cells, a second spot on one cell and cells outside the rooms are skipped, as `validateLayout` requires.
- **The saved file carries both.** `toTmj` writes the rooms to the `areas` layer (Tiled rectangles in tileheight units, as the art tool writes them) and `spotsFor` to `interactions`. So `loadOffice` and `parseLayout` read a saved office like any layout, and the live office stays unchanged. `fromTmj` reads the rooms back and refuses an unknown room, a room outside the map, a room marked twice, and two overlapping rooms. It never reads interactions back: the rooms are the truth, and the spots are made again on every save.
- **`formatVersion` stays 1.** Rooms are additive. An older build ignores the `areas` layer, so it still opens a newer office, but it drops the rooms if it saves that office again.
- **Ready means the live office's own check.** The Rooms view, the "Use as live office" button and the picker's "Ready for agents" badge all run `parseLayout(toTmj(doc), DEFAULT_TSJ)`, the check Settings runs.
- **Selecting a saved office.** The `office.layout` setting may now be `@office:<name>`: the prefix, then a valid office name (`settings.rs` `known_layout`). Settings lists saved offices under "My offices". My Office has a "Use as live office" button: it checks the rooms, saves unsaved changes, sets the setting and reloads the live office. When the live office's file is saved again, the live office reloads from it. A failed check falls back to the Default office with the reason, as for a broken layout.
- **Both Pixi apps are destroyed without releasing global resources.** My Office and the live office are mounted at the same time, so either can be destroyed while the other draws. `app.destroy(true)` also calls Pixi's `GlobalResourceRegistry.release()`, which frees the batch pools every renderer shares, and the other office's canvas then goes blank. Both scenes call `destroy({ removeView: true }, { children: true })`.

## Consequences

- Easier: an office built in My Office becomes the live office in one click, with no Tiled and no hand-placed interaction points. Moving a chair moves its spot.
- Easier: what Settings accepts and what the builder shows as ready cannot drift, because it is the same function.
- Harder: spot rules live in two places, the art tool's hand-written maps and `spotsFor`. A new seat kind or anim must reach both.
- Harder: a room is a single rectangle, so an L-shaped room needs two rooms or a smaller rectangle. A rectangle that includes the back-wall row gets no spots on the wall cells.
- Harder: saving the live office with a room removed moves the agents back to the Default office until the room is marked again. Settings shows why.
- What this replaces: ADR-0016's rulings that saved offices have empty `areas` and `interactions`, are never validated, and never appear in Settings. The rest of ADR-0016 stands.
