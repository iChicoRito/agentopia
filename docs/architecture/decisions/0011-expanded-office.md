# 0011. A larger office with ten departments and forty desks

- Status: accepted
- Date: 2026-11-26

## Context

ADR-0010 set the office to 24×18 tiles, five rooms and 16 desk seats in Engineering. That fits a quiet machine, not this one. More sessions run at once on this machine than 16 desks can hold, so the extra agents have no desk: they stand in the Meeting room or the Lounge, and the room they are in no longer matches what they do.

Planning, architecture work, tests and reviews also shared two rooms with everything else, so a room did not tell those states apart. And rest was one room, the Lounge, so every idle and finished agent crowded into it.

Growing the office was the user's choice. Their reason: "too many agents cannot get on a computer".

## Decision

### Size, floor and desks

- The office is **40×26 tiles**, up from 24×18: 1,040 floor tiles instead of 432.
- **One floor.** No second floor, stairs or lift. The office stays the single cutaway floor it has always been.
- Engineering has **40 desk seats**, up from 16: five double workstations in each of four rows.

### Ten departments

| Department | Area id | What happens there |
|---|---|---|
| Reception | `entrance` | Arriving and leaving, by the door |
| Engineering | `engineering` | All computer work, 40 desks, and the server alcove |
| Planning | `planning` | Plan mode |
| Architecture | `architecture` | Architecture and design work |
| QA lab | `testing` | Running tests |
| Review | `review` | Reviewing changes |
| Meeting room | `conference` | Meetings and handing work to helpers |
| Library | `research` | Web and docs research |
| Lounge | `lounge` | Rest, first choice |
| Break room | `break` | Rest, second choice |

- The ten area ids are the five old ones (`entrance`, `engineering`, `conference`, `research`, `lounge`) plus `planning`, `architecture`, `testing`, `review` and the new `break`.
- `break` is new. `planning`, `architecture`, `testing` and `review` were already legal ids in the layout format and old layouts use them, but no room in the shipped office used them until now.
- State routing: `planning` → Planning, `architecting` → Architecture, `testing` → QA lab, `reviewing` → Review. Computer work stays in Engineering, meetings and helpers in the Meeting room, research in the Library.
- The **server alcove** is not a department. It is a decor-only part of Engineering: server racks behind glass. The layout format still accepts the legacy `server` area id that old layouts use, but the shipped office has no room for it.

### Required rooms and fallback

- `REQUIRED_AREAS` stays the five: `entrance`, `engineering`, `conference`, `research`, `lounge`.
- A layout without one of the new rooms still loads and still passes every layout check.
- A state whose room is missing goes to a fallback room instead:

| State | Room | Fallback |
|---|---|---|
| `planning` | Planning | Meeting room (`conference`) |
| `architecting` | Architecture | Meeting room (`conference`) |
| `testing` | QA lab (`testing`) | Engineering (`engineering`) |
| `reviewing` | Review | Engineering (`engineering`) |
| `idle`, `completed` | Lounge or Break room | Lounge |

- If the fallback is missing too, the agent stays where it is. The five required rooms always include every fallback, so this only happens in a layout that drops a required room.

### Rest split

- Idle and completed agents split between the Lounge and the Break room.
- The choice is stable for the whole session: it comes from a hash of the agent key, so an agent never moves between the two rooms.
- In a layout without a `break` room, both states go to the Lounge.

### Walking speed

- 3.5 → **4.5 tiles/s**. Walks across the new floor are up to about 60 tiles, and the old speed made them look stalled.

### Fourteen appended tiles

The tileset had 89 tiles, so the 14 new ones take **gid 90 to 103**, in this order:

- `tv`, `game_console`, `lava_lamp`, `bean_bag`, `arcade` (5);
- wall signs `sign_x_flask`, `sign_x_magnifier`, `sign_x_compass` and the same three with `sign_y_` (6);
- freestanding post signs `sign_stand_flask`, `sign_stand_magnifier`, `sign_stand_cup` (3).

- **`bean_bag` is a seat**, entered from any open side and with no blocking edges. Its crown is at 7 px, the same height as a chair cushion, so a seated agent rests on it and is not covered.
- **The sign stand exists because of the drawn walls.** Only the ty = 0 and tx = 0 edges have walls. A room in the middle of the floor has nowhere to hang a wall sign, so it gets a post with the same plaque face instead.

### What this replaces

This ADR replaces the size and department parts of ADR-0010: the 24×18 line and the "Five departments" section.

Everything else in ADR-0010 stands: one character per model, codenames, agents that sit, the 4-way walk with a turn cost, and the layered rendering. ADR-0010 is not edited.

## Consequences

**Easier:**

- 40 agents can read or code at a desk at the same time, which was the point of the change.
- Each kind of work has its own room, so a room now tells planning from tests from review, and rest spreads over two rooms.
- Old layouts still load. Only five areas are required, no tile id moved, and the fallbacks keep every state with a destination.

**Harder, and limits we accept:**

- **Fit at 1×.** The whole office is 1056×600 art px, and the office pane is about 684 px wide with both side panels open. At 100% Windows scaling the map does not fit the default 1280×800 window at 1×. The app opens at the fit zoom, which is 1× here, and the user pans and zooms. At 200% scaling the office fits at 1×.
- Integer zoom and the 1..6 range are unchanged. That keeps the pixel grid sharp, but the 1× view of the larger office is small. Name tags still show at zoom 2 and up (4 and up above 10 agents on screen).
- The tile atlas grows from 89 to 103 tiles, and the map draws about 2.4× as many ground tiles. The office costs more sprites and more draw work per frame.
- The append-only rule is now longer to keep: a test still pins the first 43 names, and the tileset holds 103 names, so a future tile must go after gid 103 and none may move.
- A custom layout without the new rooms shows planning and tests in shared rooms, so those states lose their own room there.
- Which rest room an agent got is not visible in its state, its details panel or its name tag.
