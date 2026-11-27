# 0013. Central Operations Hub: one floor, three bands, a central corridor

- Status: accepted
- Date: 2026-11-26

## Context

The office is 40×26 tiles on one floor with ten departments, each in its own room. The rooms hold the work, but the floor has no shared circulation: no wide path crosses it, and the departments stand apart instead of reading as one office. The brief asks for a Central Operations Hub. One floor in three bands: rear for planning and coordination, middle for central operations, front for execution and support. A wide corridor through the middle, a compact rectangular plan, Engineering as the largest room, and every room on the corridor. The pixel-art style, tile size and asset quality must not change, and neither may the projection, the camera or the depth sorting.

## Decision

### One floor, same projection

- The office keeps **40×26 tiles** on **one floor**, with 32×16 tiles and the same 2:1 dimetric projection: `x=(tx−ty)·16`, `y=(tx+ty)·8`.
- The camera stays fixed and orthographic, zoom stays an integer from 1 to 6, and depth sorting is unchanged. No projection, camera, sprite or character change.
- 2:1 gives an angle of 26.6°, not a literal 30°. A literal 30° axis would mean redrawing every tile and sprite, which the brief rules out.

### Three bands and a central corridor

| Band | Rows | Rooms |
|---|---|---|
| Rear | `ty 1-8` | Research & Planning `x1-10` (one open-plan room, ids `research` and `planning`); Conference Room `x11-26` (id `conference`); Architecture Lab `x27-39` (id `architecture`) |
| Middle | `ty 10-12` | Public stone corridor, full width |
| Front | `ty 14-24` | Lounge & Break `x1-9` (one room, ids `lounge` and `break`); Engineering `x10-30` (id `engineering`); QA & Testing `x31-39` (one room, ids `testing` and `review`) |

- Reception `x10-30`, `ty 23-24` (id `entrance`) is a two-row strip behind a half wall at row 22, with the low front wall on row 25.

### Seven visual rooms on ten area ids

- Area ids, `REQUIRED_AREAS` (the five), the fallbacks and the activity table are untouched, so old layouts keep loading.
- Cost: a shared open-plan room cannot show which of its two ids an agent is in. Only the activity and the seat tell.

### Engineering is the largest room

- Engineering is the largest functional area at 168 tiles: 6 double workstations × 4 desk rows = 48 desk seats, at least the 40 the milestone needs, with aisles at `x10, 11, 14, 17, 20, 23, 26, 29, 30`.

### The entrance moves to the front-centre edge

- `DOOR = (20,24)` is Reception's first interaction point.
- A new appended tile `door_x_cream` sits in the low front wall at `(20,25)`. It is the same door frame drawn with the floor axes swapped, with `layer: "front"`.

### The central corridor is a clear run

- The corridor at `ty10-12` is **one continuous stone floor run**. The navy landmark platform of the first draft, its two consoles and its four chairs were all removed at the user's request, so nothing stands in the corridor and agents walk straight through.
- It has no area id and no interaction points.
- Cost: the floor has no visual centrepiece; the three bands and the corridor itself are what read as the plan.

### Half walls and doorways

- Half walls (14 px) bound every room, and doorway gaps keep every interaction point reachable without walking over a seat. The front wall run gets one doorway per Engineering aisle plus one for each front room.

### Seats

| Room | Seats |
|---|---|
| Engineering | 48 desk seats |
| Conference | 10 |
| Library | 3 look spots + 4 reading seats |
| Planning | 6 |
| Architecture | 6 |
| Lounge | 8 |
| Break | 7 |
| QA lab | 4 |
| Review | 4 |
| Reception | 8 standing spots plus the door |

### Tiles are append-only

- Tiles are appended only. The generated map and tileset are rebuilt by `npm run art`, never hand-edited.

## Consequences

**Easier:**

- One corridor reaches every room, so the floor reads as one office with shared circulation.
- Engineering holds 48 seats, so a busy machine still gives every working agent a desk.
- The floor plan is a compact rectangle in three bands, which is easy to read at any zoom.
- The projection, camera and art stay exactly as they were, so no tile or sprite is redrawn.

**Harder, and limits we accept:**

- A shared open-plan room hides which of its two area ids an agent is in; the activity and the seat are the only clues.
- Research and Planning share one room, Lounge and Break share one, and QA and Testing share one, so those pairs never look like separate departments.
- The central corridor is decor-free. No activity is tied to it beyond walking across.
- Reception is a two-row strip, so it is a shallow lobby, and its counter must stay clear of the door lane.

## What this replaces

This ADR replaces the room positions, the door position and the seat count of ADR-0011. ADR-0011 is not edited. It does not change ADR-0012's half walls, Library visit, follow camera or collapsible helpers. It does not change ADR-0010's characters or codenames.
