# 0014. Floor-plan office: continuous themed walls, walkways and room props

- Status: accepted
- Date: 2026-11-27

## Context

prompt-05 asks for a more consistent isometric office that follows the user's floor plan (`prompts/orca-paste-1795707901891-….png`) and keeps the room positions of ADR-0013. A review of the office after milestone 9 found these problems:

- Every wall tile had its own 1 px outline, so each back wall, half wall and low wall showed a dark seam at every tile.
- The walls were only cream or blue. They did not show which department they belong to.
- The corridor floor was the same stone as the QA zone. Two rooms had two floors each: Planning was navy inside Research & Planning, and QA mixed stone with carpet.
- The front rooms and Reception started one row after their walls, so a stone strip ran inside them.
- The room dividers stopped one tile short of the back walls. The back-wall tiles do not block (`blocks: false`), so in the app A* could route an agent along the wall band and around a divider's end.
- The left front edge had a low wall and the right front edge had none.
- Furniture did not match the floor plan. The Library shelves stood on the side wall. The Conference room had two small tables left of centre. The drafting tables were scattered. The QA racks stood right behind a desk. The bottom third of Lounge & Break and of QA & Testing was empty.
- The NE and NW views of the server rack showed a blank box.

The user chose to follow the floor plan's shape and keep today's seat counts, to give each room its own wall colour with one shared trim, and to add twelve props tied to the rooms' work.

## Decision

### The floor plan's shape, the same seats

| Band | Rows | Rooms |
|---|---|---|
| Rear | `ty 1-8` | Research & Planning `x1-10`; Conference Room `x11-26`; Architecture Lab `x27-39` (unchanged) |
| Corridor | `ty 9-12` | Public walkway, full width, nothing standing in it |
| Front | `ty 13-21` | Lounge & Break `x1-9`; Engineering `x10-30`; QA & Testing `x31-39` |
| Lobby | `ty 22-24` | Reception `x13-27`, between two public walkways (`x1-12` and `x28-39`) |

- The front rooms now start on row 13, right behind their wall, and all end on row 21. One straight half wall at row 22 closes the front band.
- Reception is a lobby centred on the door, as on the floor plan. It has its own side walls with side doors at row 23. The walkways connect it to Lounge & Break, Engineering and QA & Testing.
- Engineering is 189 tiles. It is still the largest room, with the same 48 desk seats.
- The area ids, `REQUIRED_AREAS`, the fallbacks, the activity table and the door point `(20,24)` do not change. Every room keeps its seat count.

### Walls are continuous

- A wall piece that continues a run of the same theme is a `_join` piece. The art tool draws it with a ghost of the previous piece, so the outline at the end it shares with that piece takes the wall's own colours. The next piece covers the far end's outline.
- Doorway jambs, run starts and theme changes keep their outline, so room edges stay readable.
- Every room divider and every half-wall run meets an outer wall. A low wall now also runs up the right front edge, so both front edges of the cutaway are closed.

### Walls show their department

- Every half wall keeps the 14 px body and the cream cap. Every back wall keeps the 48 px height, the cream crown, the chair rail and the skirting. Only the face changes per room:

| Theme | Face |
|---|---|
| research | dark wood panels; back wall: wood wainscot, sage above |
| conference | blue over a navy wainscot |
| architecture | drafting grey with a blueprint rule; back wall: slate wainscot, faint blue grid above |
| lounge | terracotta with cream stripes; back wall: terracotta wainscot, cream with terracotta stripes above |
| engineering | cream |
| qa | teal lab tile |
| reception | navy with a gold line |
| hall | cream (the corridor and walkway back wall) |

- A wall between two rooms takes the theme of the room the camera sees. A wall facing the corridor or a walkway takes the theme of the room it encloses.
- A room's stretch of back wall starts at a cream pilaster, in line with the divider that meets it there.
- No new palette ramp: every colour comes from an existing ramp.

### The wall band is solid

- The new back-wall tiles block their tile. The band in front of a tall wall is the wall's footing, not floor. Shelves, boards and the card catalogue stand in it.
- Old tiles keep `blocks: false`, so old layouts behave as before.

### Floors and walkways

- Each visual room has one floor up to its walls: Research & Planning carpet, Conference navy, Architecture slate (new), Lounge & Break cream, Engineering wood, QA & Testing lab tile (new), Reception blue.
- Every public tile is the new walkway floor: light-grey hall tiles, one per floor tile. The corridor has the floor plan's dashed lane on its centre line. Each front walkway has a lane through its middle row.
- `floor_stone` stays in the tileset unused, so old layouts still load.

### Twelve new props in four facings

- `card_catalog`, `globe`, `filing_cabinet`, `credenza`, `plan_cabinet`, `model_table`, `vending_machine`, `standing_lamp`, `printer`, `device_rack`, `bug_board`, `waiting_bench`: 48 sprites.
- Each prop is drawn once, and `withFacings` adds the other three views. The NE and NW views draw the prop's back.
- Each prop stands in the room whose work it serves, with its front open to that room. A prop against a wall faces away from that wall. All twelve block their tile, and none is a seat.
- The server rack's NE and NW views now show its back (fans, a cable bundle and port lights).

### Tiles are append-only

- 208 tiles are appended in one group after every earlier tile, from gid 249. The first 248 tiles keep their gids, names and atlas places. The only pixels that change are in `rack_ne` and `rack_nw`.
- The map and tileset are rebuilt by `npm run art`, never hand-edited.

## Consequences

**Easier:**

- Walls read as solid, continuous structures, and each room is recognisable from its walls and floor.
- The corridor and walkways read as paths, distinct from every room floor.
- Agents can no longer slip around a divider's end along the wall band.
- The office follows the floor plan's arrangement without losing a seat.

**Harder, and limits we accept:**

- The tileset grows from 248 to 456 tiles (the atlas from 512×666 to 512×1219), most of them other views of walls.
- The walkways are open floor. They are for walking, so they hold no furniture.
- Props against a right or front wall face away from the camera, so their back view shows.
- The lanes need two floor variants: a dash on the tile's back edge for the four-row corridor, and one through the middle for the three-row walkways.

## What this replaces

This ADR replaces these parts of ADR-0013: the Reception strip, the front rooms reaching row 24, the stone corridor floor and the missing right-edge wall. ADR-0013 is not edited. ADR-0013's three bands, seven visual rooms on ten area ids, 48 Engineering seats, door position and clear corridor stand. This ADR does not change ADR-0012's half-wall height, Library visit, follow camera or collapsible helpers.
