# Art style guide

Rules every office asset and every mascot frame follows. The source of truth is the art tool in `tools/pixel-art/` (art is code). The direction comes from `references/reference-1.png` to `reference-4.png`. The approved sample is `style-sample.png` (1×) and `style-sample@4x.png` in this folder.

Build: `npm run art` writes everything: the sample, `src/assets/office/` (tileset and map), `src/assets/sprites/` (the Claude mascot, the four other characters, indicators and chat bubbles, desk screens), `src/assets/agent-ramps.json`, and previews for comparing with the references: `docs/art/office-preview@2x.png` (the office with characters at work, drawn with the app's own depth rule), `docs/art/seating@4x.png` (every seat type and every armchair facing with someone on it), `docs/art/characters@4x.png` (every character in 4 facings and its main animations), `docs/art/signs@4x.png` (the signs), `docs/art/assets@4x.png` (the prompt-05 props and the rack in their 4 facings), `docs/art/walls@4x.png` (every wall theme with a joined run, a doorway and a corner, and the new floors), `docs/art/doors@4x.png` (every department's door shut and open on both wall sides, and the entrance door), and the close-ups `docs/art/corridor@4x.png` and `docs/art/reception@4x.png` (crops of the real map). The other characters follow `references/pixe-agent-bots (1).png` and `(2).png`.

## Browsing the art library

Run `python tools/pixel-art/export-library.py` with Python and Pillow 10.1 or newer. Open `art-library/index.html` to browse the character sheets, individual animation frames, office tiles, effects, and icons. Open `art-library/all-assets.png` for a single overview. The exporter reads from the current generated PNGs and metadata.

To export again, pass a new folder as an argument, such as `python tools/pixel-art/export-library.py art-library-new`. The exporter requires a new folder so it preserves any PNGs you have edited or added.

## My Office asset collection

The [collection sheet](office-collection@2x.png) shows ten additions per category. Read the column groups from left to right as Floors, Walls, Seating, Furniture, Decor, and Equipment. Each floor shows its interior, left, right, and double-edge tiles. Each wall and object shows SW, SE, NE, and NW. The wall preview uses window pieces. Plain walls, edges, and corners are also included in the atlas.

The [expansion sprite sheets](../../src/assets/office/sheets/) contain 25 designs per category and 25 matched sets of low partitions, low corners, and short doors. Each design has its own transparent PNG with SW, SE, NE, and NW columns. Cells are 64×80 px with the footprint's front corner at (32, 72). Read the row names and file paths in [the sheet index](../../src/assets/office/sheets/index.json).

- Floors have base, left, right, and both-edge rows. The sheets turn the material pattern in tile space. The My Office brush uses the SW pattern and adds the edges that fit the painted cell.
- Walls have plain, window, pilaster, and corner rows. The My Office wall brush chooses pieces and facings based on the wall run.
- In My Office, the Walls tab is an accordion with five groups: Wallpapers (the wall brush and its themes), Walls (partitions and half walls), Doors, Corners and Others. Every group starts open; clicking a heading opens or closes its cards, and the heading shows how many cards it holds. A wall piece goes in its group by its tileset family and fitting, or by its id for a full-height piece; anything else is Others. Hover a partition, door or corner to see the floor it is paired with. The low pieces follow the original partition height and cream trim. The sheets in `walls/low/` include base and joined partitions, corners, and closed and open doors.
- Earlier full-height doors and corners are available through Legacy. A full-height door facing SW on the top row or SE on the left column fits into the painted back wall. A full-height corner facing SW fits at their junction. Moving or removing the piece reveals the paint underneath, including after reopening an office.
- Seating, Furniture, Decor, and Equipment have a base row. Seats with foreground art have a second row. A transparent foreground cell means that view uses the base sprite alone.

Edit the designs in `tools/pixel-art/office-*.ts` and the wall finishes in `tools/pixel-art/furniture.ts`. Run `npm run art -- office-sheets` to regenerate the PNG sheets and their index. Run `npm run art` to also rebuild the tileset used by My Office.

When opening a saved office in Tiled, put the current `tiles.tsj` and `tiles.png` from `src/assets/office/` beside the map as a pair. The atlas coordinates in the tileset match the image from the same build.

My Office uses pixel-art cursors on its canvas, controls, and dialogs. The canvas shows a diagonal arrow for selecting and placing, an open hand for panning, a closed hand during a pan, and a crosshair for brushes, erasing, and marking rooms. Windows contrast themes use system cursors. Run `npm run art -- cursors` to regenerate the PNGs from `tools/pixel-art/cursors.ts`.

## Projection

- 2:1 pixel isometric (dimetric). Floor lines go 2 px across for each 1 px down. All 4 references use it.
- Floor tile: 32×16 px diamond. Tile `(tx, ty)` → screen `x = (tx − ty) · 16`, `y = (tx + ty) · 8` (top corner of the diamond).
- World units in the tool: 16 per tile on each floor axis, height `z` in screen pixels (`tools/pixel-art/iso.ts`).
- Cutaway rooms: only the two back walls stand (48 px high, 3 tile heights). Front walls are cut low or left out, as in refs 1 and 4. The floor is a slab with a 4 px edge (refs 2–4).

## Palette

- One palette (`tools/pixel-art/palette.ts`). Every pixel uses a palette index. `Grid.set` throws on any other value.
- Colors come in **ramps of 4 shades**: light, base, shadow, outline.
- Environment ramps (18): void (navy background), floor wood, desk wood, cream wall, blue wall, blue tile, chair navy, screen glow, device plastic, metal, leaf, pot, paper, code green, carpet (sage), fabric (teal sofas), alert (error red), spark (attention yellow).
- Two moods from the references: warm (wood floors, orange desks, cream walls: ref 1, ref 4 desks, top of ref 3) and cool (blue-grey walls and tiles: refs 2 and 4, bottom of ref 3). Rooms pick one mood. Shared props (chairs, monitors, plants) look the same in both.
- Agent ramps (16), one per `AgentView.color`. The base colors match `src/ui/palette.ts` (index 0 is the Claude orange). Light mixes toward warm white, shadow toward the navy void, so shades shift in hue as in the references.
- Character ramps (8, after the agent ramps so older indices never move): the Codex cloud's dome, face and underside, the DeepSeek whale, a cool white (belly, prompt, eye whites), and Gemini's lavender, sky and deep blue. Sampled from `references/pixe-agent-bots (2).png`. They are never swapped.

## Light

- One light, from the upper left.
- Top faces: light. Left-front faces (facing +y): base. Right-front faces (facing +x): shadow. (`isoBox` in `iso.ts`.)
- Floors use base and light planks with shadow seams. No gradients, no dithering, no glow effects. Screens are bright colors only.

## Outline

- 1 px around each object's silhouette, in the darkest shade (outline) of the object's own ramp. Never pure black.
- Inner edges come from shade changes only, not from lines.
- Each object is drawn on its own layer and outlined once (`layer()` in `furniture.ts`), then stacked back to front.

## Characters

The character comes from the agent's model (`characterFor`, `src/office/characters/identity.ts`): Claude → the mascot, GPT/Codex → the terminal cloud, DeepSeek → the whale, Gemini → the sparkle, every other model → the Custom Agent robot. The app is only a hint when the model is unknown.

The app's default icon is the golden "A" of the Agentopia wordmark (ADR-0023): the single glyph from `LOGO.solo` in the golden palette, on the golden theme's gradient, in a rounded square with transparent corners. The art build writes the Windows icon and PNGs in `src-tauri/icons/` from the same composition as the runtime icon (ADR-0022): 14% padding, an 18% corner radius, whole-pixel glyph, no particles. The sidebar and browser tab use the 32 px PNG.

### The Claude mascot (unchanged)

- The Claude Code terminal mascot, exactly as the terminal prints it:

  ```
   ▐▛███▜▌
  ▝▜█████▛▘
    ▘▘ ▝▝
  ```

- Each quadrant block is a half cell. One half cell = 1 px wide × 2 px tall at 1× (terminal cells are about 1:2).
- Result: body 12 px wide (16 with the arms), 8 px tall, plus 4 legs of 1 px. The two notches in the top line are the eyes (filled with the outline shade). Drawn size 20×13 px with depth and outline.
- 3D: the body has 2 px of depth up and to the right along the iso axis. Front = base, top = light, right side = shadow, as the light rule says.
- Legs are drawn after the outline in the shadow shade, so the 1 px gaps between them stay open.
- Always drawn in agent ramp 0 (Claude orange); never redrawn or recoloured (prompt-02). Its sheet `mascot.png` is regenerated byte for byte (a test checks it).
- Frames are 24×28 px; the feet stand at pixel (11, 22) (the sprite pivot). The front art faces south-west, the back art (no eyes) faces north-west; south-east and north-east are mirrors.
- 21 animations (`tools/pixel-art/mascot.ts`): spawn, idle, walk, processing, coding, planning, architecting, reading, researching, executing, testing, debugging, reviewing, delegating, collaborating, waiting, permission, error, completed, resting, exit. Poses use 1–2 px arm lifts, bobs, hops, sways and a held paper; the glyph silhouette stays the same in every frame.

### The other characters

- Hand-drawn letter grids (`tools/pixel-art/character-*.ts`), one front view (faces south-west) and one back view (no face), redrawn at the mascot's scale from the references: main body 14–18 px wide, drawn 16–24 × 12–20 px with depth and outline.
- Same depth and outline rules as the mascot (`characters.ts`): 2 px up and to the right, light top, shadow right side, 1 px own-ramp outline.
- East facings mirror the design, like the mascot's. The Codex `>_` is never mirrored: it is redrawn as is on the mirrored side of the face.
- Codex: lavender dome, purple face with a white 3-step `>` and `_` bar, dark underside, two feet. Floats (hover 2 px). Its cursor blinks on action frames; resting leaves only the cursor.
- DeepSeek: blue whale facing left, light back stripe, eye with pupil, white belly, dark rear, raised tail. Floats (1 px); the tail flaps on action frames.
- Gemini: four-point star, lavender upper left, sky blue upper right, deep blue lower half, two eyes. Floats (1 px); the tips pulse on action frames.
- Custom Agent robot: mint antenna, dark visor with two light eyes, ear bumps, two legs. Drawn in agent ramp 0 and palette-swapped to the agent's colour. The antenna lights on action frames.
- The same 21 animations as the mascot, with the same pose lists and timing (`ANIMS`); an action frame (where the mascot lifts an arm or its first leg) shows the character's accent. 4 facings each: `<anim>_<sw|se|nw|ne>`.
- Frames are 32×32 px; the feet (or the floor under a floating character) are at pixel (15, 28). Sheet meta: `pivot`, `legRows` (px between the body and the floor), `hover`, `top` (head height above the feet).
- Floating characters bob one pixel at runtime (not baked), and not while seated.

### Facing coverage (prompt-03)

- Every character sheet carries all four isometric facings. The four hand-drawn characters have a tag per facing (`<anim>_<sw|se|nw|ne>`); the Claude mascot keeps its approved front and back art and mirrors for the two east facings at runtime (`tagFor` in `src/office/characters/sprites.ts`). A test asserts every activity's animation resolves to a real tag in all four facings.
- Furniture, props, signs and wall pieces have NE, SE, SW and NW tiles. In the tileset, the `asset` property groups the four views and `facing` identifies each one. New views turn the drawing on the floor grid and keep the camera and lighting fixed. NE and NW views show the backs of screens, shelves and signs. Symmetric pieces can share the same appearance across facings.

### Reference robots

- The 12 robots from `references/robot-sprite-sheets/` have editable pixel grids in `tools/pixel-art/reference-robot-art.ts`. Each grid uses the robot's sampled colors, with the outline and shading drawn into the grid.
- `npm run art -- robots` exports just these PNG and Aseprite JSON pairs to `src/assets/sprites/reference-robots/`. The full art build also exports them.
- Frames are 32×32 with pivot (15, 28). All 21 mascot animation timings are used for eight directions (`s`, `se`, `e`, `ne`, `n`, `nw`, `w`, `sw`). A tag such as `walk_sw` selects the animation and direction. Robot gestures use body movement and lifted feet.
- Every sub-agent is drawn as one of these robots, whatever its model (prompt-11); lead agents keep their model's character. `robotFor` in `src/office/characters/identity.ts` picks the robot from the sub-agent's type first (Claude's `Explore`, `Plan`; Codex's role), then its task title. First match wins: cat = debugging, goggles = testing, glasses = review, wizard = planning and architecture, antenna = web and docs research, astronaut = exploring code, hard-hat = building and editing code, bow-tie = docs and writing, terminal = shell commands, sprout = setup and scaffolding, headphones = monitoring. Anything else (general-purpose, unknown) is the plain orange robot. The robots keep their own colours; the floor ring under them carries the agent's colour.

### Indicators and chat bubbles

- Indicators above the head (`indicators.ts`): permission `!`, error, waiting dots, completed sparkle; each also hollow for inferred states.
- Chat bubbles (same sheet, tags `bubble_<kind>`): white balloon with a tail and an icon — talk `...`, handoff `>`, done check, ask `?` — with a one-frame pop-in. No text: the app never stores messages.

## Tiles and the map

- Each tile image is drawn with the world origin at its footprint's top corner and records where the footprint's front corner falls in the image (`ax`, `ay` tile properties). The app places every image by that point.
- Footprints are at most 2 tiles long, so the depth sort stays correct. Seats are 1×1 (sofas come as a far half and a near half).
- New tiles are only appended to the tileset: saved layouts store tiles by position. A test pins the first 43 names.
- For the 40×26 office, 14 tiles are appended at gid 90 to 103: `tv`, `game_console`, `lava_lamp`, `bean_bag`, `arcade`, the wall signs `sign_x_flask`, `sign_x_magnifier`, `sign_x_compass` and the same three with `sign_y_`, and the freestanding post signs `sign_stand_flask`, `sign_stand_magnifier`, `sign_stand_cup`.
- The Central Operations Hub appends one tile: `door_x_cream`, at the end of the tileset. It is the same door frame drawn with the floor axes swapped (`Origin.swap`), with `layer: "front"`, because the old door tile only frames a tile's +x edge. No other tile is added for this floor plan; the generated map and tileset are rebuilt by `npm run art`, never hand-edited.
- Tile properties: `blocks`; `seat` (someone can sit there); `edges` (sides, by the facing you cross them in, that cannot be crossed: sofa backs and arms, half walls); `front` (the tile drawn over a seated agent: a backrest or arm on the viewer's side); `layer` (`ground`: under every agent, like rugs and the mat; `front`: over agents on its tile, like low front walls and the door frame); `screens` (a workstation's monitor offsets); `open` (a door's open tile, shown while someone goes through); `door` (the side of the tile the door's wall is on, by facing).
- Seats: task chairs (seat top at 7 px, backrest only 4 px higher and 6 units wide, so the sitter stays visible), sofa halves (seat at 7 px, with back and arms blocking their edges), armchairs and the bean bag (a squashed dome whose crown is flattened to the 7 px seat height). Sofa halves and armchairs draw any near arm or backrest in front of the sitter. NE and SW sofa halves run along x. NW and SE halves run along y. Chairs, armchairs and the bean bag block no edges, so an agent can slide in from any open side.
- Seat fronts are always drawn, empty or occupied. Copy-style fronts (the legacy `chair_ne/nw` and every collection/expansion seat) copy the base tile's own pixels inside the occluder silhouette, so an empty seat is pixel-identical and every front pixel is a subset of its base. Split-style fronts (task chairs, sofa halves, armchairs) hold the near arm or backrest that the base leaves out; the away-facing armchairs put the near arm and the backrest in the front and keep only the seat and far arm in the base. The wingback, swivel-pod and banquette backrests are capped (top z 18, 10 and 14) so a seated sitter's head stays visible.
- New angled tiles are appended, with footprints and blocked edges turned to match the art. Existing tiles keep their IDs and names. The built-in office chooses the facing for each placement, such as `card_catalog_se` on the Library's left wall or `rack_nw` on QA's right wall. Floor patterns and screen-space indicators keep their own formats.
- prompt-05 appends 208 tiles in one group after `door_x_cream`'s, from gid 249 (ADR-0014). The first 248 tiles keep their gids, names and atlas places. The group holds the new floors, the themed walls, the low wall's join and twelve props, each with its other three views.
- Departments (40×26): one floor in three bands and **seven visual rooms on ten area ids**, laid out like the user's floor plan. A full-width central corridor runs at `ty 9-12`; the rear and front rooms all open onto it. Reception sits at the front between two walkways.
  - Rear band (`ty 1-8`): Research & Planning on the left (`x1-10`), one open-plan room carrying `research` and `planning`: six bookshelves on the back wall with 3 look spots, two reading desks side by side with 4 reading seats (where codebase exploration happens), the card catalogue and the globe, and 6 planning seats round a table. Conference Room in the middle (`x11-26`, `conference`): navy carpet, one long table (`x15-22`) with 4 chairs on each side and one at each end (10 seats), the whiteboard centred on the back wall, the credenza and a video screen at the table's head. Architecture Lab on the right (`x27-39`, `architecture`): slate carpet, the diagram board and blueprint cabinet on the back wall, three drafting stations in one row (6 seats) and the building model.
  - Front band (`ty 13-21`): Lounge & Break on the left (`x1-9`), one open-plan room carrying `lounge` and `break`: cream tiles, an L-sofa with a lamp in its corner, a reading armchair with a lamp and an armchair group (8 seats), then the TV and console, the vending and coffee machines and three bean bags, and a four-chair table (7 seats). Engineering in the middle (`x10-30`, `engineering`), the largest room: wood, 6 double workstations × 4 desk rows = 48 desk seats in three team pods of two desk columns (oak `x12-16`, white `x18-22`, slate `x24-28`), row 13 as its top aisle, aisles at `x10, 11, 14, 17, 20, 23, 26, 29, 30`, and the printer and a filing cabinet backed onto the QA wall. QA & Testing on the right (`x31-39`), one open-plan room carrying `testing` and `review`: lab tile, the flask post, device rack and bug board along the top, a clear aisle, two columns of workstations facing NE (test benches for the 4 testing seats, cream review desks for the 4 review seats), and three server racks on the right wall.
  - Reception (`entrance`, `x13-27`, `ty 22-24`): a lobby centred on the door, with blue tiles, the desk facing the door from one row in, the mat inside the door, a waiting bench on each side, the water cooler, 8 standing spots and the door at (20,24). It has side doors at row 23. The low front wall on row 25 holds `door_x_cream` at (20,25).
  - Three of the seven rooms are open-plan: Research & Planning, Lounge & Break and QA & Testing each carry two ids. One continuous floor per visual room, told apart by furniture zones, not by a partition inside the room.
- Default office (20×20, prompt-07, ADR-0015; `tools/pixel-art/default.ts`, preview `docs/art/default-preview@2x.png`): the first "Example" office redesigned with the same tiles on its own plan: four quadrants round a walkway cross (`x9-10`, `y9-10`), not the Built-in office's bands. It is open plan: no half walls, doors or low front wall; each room has its own floor, the walkway is plain `floor_walk` with no lane, and only the two back walls stand (themed per room behind them).
  - Back corner (`x1-8`, `y1-8`): Library (`y1-4`: six shelves on the back wall with 3 look spots, two reading desks with 4 read seats, the sign and card catalogue on the left wall) over the Lounge (`y5-8`: one 2×1 sofa at the back with a lamp beside it, both seats entered from the room side, and an armchair group, 6 seats, the coffee machine).
  - Back right (`x11-19`, `y1-8`): Engineering, 9 oak workstations in 3 columns × 3 rows, 18 seats, the `</>` sign on the back wall and three server racks on the right edge.
  - Left (`x1-8`, `y11-19`): Meeting room (`y11-14`, one table for eight) over Planning (`y15-19`, the whiteboard on the left wall beside a table for six).
  - Front corner (`x11-19`, `y11-19`): QA (`y11-14`: 2 test benches and 2 review desks in one row, 8 seats), then Architecture (`x11-14`, the diagram board and two drafting tables, 4 seats) and Reception (`x15-19`: the desk facing the arrival point `(17,19)` on the mat at the front edge, a bench and the water cooler).
  - Same rules as the Built-in office: desks face sw with their chairs in front facing ne; back-wall pieces face sw, left-wall pieces se, right-edge pieces nw; every seat has a free tile beside it; no plants or glass; no Break room (idle agents use the Lounge). `tools/pixel-art/default.test.ts` checks them.
- Floors: each visual room has one floor right up to its walls. Every public tile (the corridor, the two front walkways `x1-12` and `x28-39` on `ty 22-24`, and the strip under the front wall) is the walkway: light-grey hall tiles, one per floor tile, with a shadow joint and a lit bevel. The floor plan's dashed white lane runs along the corridor's centre line (`floor_walk_lane`, the dash on the back edge of row 11's tiles) and through each walkway's middle row (`floor_walk_lane_mid`, row 23). `floor_slate` (Architecture) and `floor_lab` (QA & Testing) are new; `floor_stone` stays in the tileset for old layouts.
- The central corridor and the walkways are not departments and not landmarks: no furniture and no interaction points. Agents walk straight through them.
- Area ids: `entrance`, `engineering`, `planning`, `architecture`, `testing`, `review`, `conference`, `research`, `lounge`, `break`. `break` is new. `planning`, `architecture`, `testing` and `review` were already legal ids that old layouts use, but the 24×18 office had no room for them.
- Only five areas are required: `entrance`, `engineering`, `conference`, `research` and `lounge`. An old layout still loads, and a missing new room falls back: Planning and Architecture to the Conference Room, QA lab and Review to Engineering, rest to the Lounge.
- Glass partitions stand on a tile's back or left edge: light posts and rails, no fill, no dark outline, one pale streak. Doorways are gaps. **prompt-03: no glass is placed and no potted plant stands in the office.** Both sets of tiles stay in the tileset so saved layouts that use them keep loading.
- Half walls bound every room: a waist-high solid partition (14 px, a third of the 48 px back wall) on a tile's back (`half_wall_x_*`) or left (`half_wall_y_*`) edge, with a light cap course. They block the edge they stand on, the way the glass did. Every room boundary is a continuous run with doorway gaps, and the front wall run carries one doorway per Engineering aisle plus one for each front room. A piece of furniture never stands on a partition tile.
- Walls are continuous (prompt-05). A piece that continues a run of the same theme is a `_join` piece: the art tool draws it with a ghost of the previous piece, so its outline at the shared end takes the wall's own colours, and the next piece covers its far end's outline. The cream cap keeps one unbroken top outline across a join: its joined-end repaint stops at the cap's back edge, so it never paints over that outline and leaves a 1 px tooth. Doorway jambs, run starts and theme changes keep their outline. My Office finds a join by the wall segment each piece draws on the shared tile edge, so the next piece in the row or column and the diagonal cell across the line both continue the run; only the same wall theme joins. A half wall corner (`half_wall_corner_<theme>_<facing>`, placed from the Walls tab) is one L-shaped piece under one cap, so no outline crosses the turn; a piece that continues one of its arms is a `_join` piece. A low corner is drawn turned to the facing whose arms meet the straight runs beside it, so both joins line up with those runs; with no run on either arm, or a tie, it keeps the facing the user placed, and the placement ghost previews the turn. A T-junction where a run meets a corner's outer L on both sides is not supported and would need new corner art. Where a sw and a se half wall of the same theme meet end to end from two cells (the outer `v`, or the side `<` and `>` corners), each takes an end piece (`half_wall_<theme>_end_<low><high>_{sw,se}`): its cap runs one unit past that end and it borrows its neighbours as the ghost, so the caps meet square and no outline crosses the joint. `src/sandbox/resolve.ts` picks them. Every divider and run meets an outer wall, and low walls close both front edges (row 25 and column 39).
- Walls show their department. Every half wall keeps the 14 px body and the cream cap (`half_wall_{x,y}_<theme>`, `_join`). Every back wall keeps the 48 px height, the cream crown, a cream chair rail at 16 px and the skirting (`wall_{x,y}_<theme>`, `_win`, `_edge`, `wall_corner_<theme>`). The faces: research dark wood panels (back wall: wood wainscot, sage above); conference blue over navy; architecture drafting grey with a blueprint rule (back wall: slate wainscot, faint blue grid); lounge terracotta with cream stripes (back wall: cream with terracotta stripes); engineering cream; qa teal lab tile; reception navy with a gold line; hall cream (the corridor and walkway back wall). A wall between two rooms takes the theme of the room the camera sees; a wall facing the corridor or a walkway takes the theme of the room it encloses. A room's stretch of back wall starts with an `_edge` piece: a cream pilaster in line with the divider that meets the wall. Face patterns repeat within 16 units and lines stop half a unit short of a piece's ends, so runs line up and closed ends stay clean.
- The new back walls block their tile: the band in front of a tall wall is the wall's footing, where shelves, boards and the card catalogue stand. Old wall tiles keep `blocks: false`.
- prompt-05 props, each in 4 facings, each blocking its tile, none a seat: `card_catalog`, `globe`, `filing_cabinet`, `credenza`, `plan_cabinet`, `model_table`, `vending_machine`, `standing_lamp`, `printer`, `device_rack`, `bug_board` (the board drawn with kanban columns) and `waiting_bench`. Each stands in the room whose work it serves, with its front open to that room. A prop against a wall faces away from it, so a prop backed onto a right-hand wall shows its back view. The rack's back views show fans, a cable bundle and port lights.
- A room's sign hangs on a back wall (`</>`, board, book, cup) when the room touches the ty = 0 or tx = 0 edge, since only those two edges have drawn walls. A room inside the floor gets a freestanding post sign instead: a metal post with the same plaque face at the top. Reception's sign stands on its desk.
- Workstation monitors are dark; what they show is a separate screen overlay (`screens.png`: off, thinking, code, reading, diff, terminal, tests, errors).
- Doors: every doorway holds a door in its wall's theme (`room_door_{x,y}_<theme>`, with an `_open` twin), and the main entrance's frame holds a glass double door (`entrance_door`, `entrance_door_open`, layer `front`). A door has two cream jambs at the half walls' cap height and a 13 px leaf in the department's style: panelled wood with a brass knob (research), blue over a navy kick panel with a window (conference), drafting grey with a blueprint glass strip (architecture), terracotta with cream stripes (lounge), cream with a wooden kick plate and a narrow window (engineering), teal with a ringed vision window and a push plate (qa), navy with a gold line and a glass panel (reception). Open, the leaf has swung 90 degrees into the doorway tile about its back or left jamb, so it lies along the tile's side and the way through stays clear; the entrance's two glass leaves swing inward against the frame. The map places every door shut. The app shows a door's open tile while an agent is on the door's tile or the tile across its wall (`door`), and for 400 ms after (`src/office/doors.ts`); the previews use the same rule. Doors block nothing and block no edge.
- PC desks come in one style per department (`workstation_<style>`, appended after the prompt-05 group): `oak`, `white` and `slate` for Engineering's three team pods, `test` for QA testing (a light metal bench on a dark frame with a shelf, a device dock with phones on charge, and green and red status beacons on the monitors) and `review` for QA review (a cream desk with a checklist and a red pen). Each has a keyboard per seat and a few low things of its own: a mug and papers (oak), a pencil cup and a notebook (white), a rubber duck and a mug (slate). Every style keeps `darkWorkstation`'s two monitors in the same place, so its `screens` offsets are the same and the screen overlay lands the same way. Nothing in front of a monitor stands more than 3 px high, so nothing reaches into the screen the overlay covers. The plain `workstation_dark` stays in the tileset for old layouts.

## Rendering

- Nearest-neighbour filtering only. Integer zoom only (1× to 6×; buttons, `+` `−` `0`, wheel). `roundPixels` on. No rotation or sub-pixel scaling of sprites.
- Selecting an agent (in the sidebar or by clicking its mascot) centres the camera on it at 2× or closer and follows it while it walks. Dragging the view stops the follow until the agent is selected again; zooming while following keeps the agent centred.
- Depth: draw back to front by the front-most tile of each footprint (`depthOf`); inside one depth: furniture, screens, characters, then seat front parts. Ground tiles (floors, walls, rugs) come first; indicators, bubbles and name tags last.
- Walking uses the 4 grid moves only (the 4 screen diagonals), so the facing always matches the step; paths prefer the fewest turns. Routes never cross another seat.
- A seated agent is lifted by `7 − legRows` px so its body rests one pixel into the cushion.

## My Office effects and backgrounds (prompt-10)

- Smoke puff (`tools/pixel-art/effects.ts`, `npm run art -- effects`, sheet `src/assets/sprites/effects.png` with tag `smoke`, preview [smoke@4x.png](smoke@4x.png)): six 27×16 frames at 80 ms, drawn in the paper ramp with its own outline and lit from the upper left. Round puffs swell, split into three and thin out; no gradients, no dithering. My Office stands a puff's bottom centre on the footprint's left, front and right corners of an asset that was just placed or moved, and moves each one a few whole art pixels outward and up while it plays.
- Pop (`popFrames` in the same file and sheet, tag `pop`, third row of the preview): eight 31×31 frames at 60 ms. A spark-ramp flash and shockwave ring, a comic "POP!" in a 3×5 pixel font (spark light over base, outlined) that bounces in above the burst, rises and is gone on the last frame (particles never land under it), then twelve particles at uneven angles (spark crosses, paper chips, spark dots) that burst out fast, slow down, fall a little under gravity, shrink, and thin to half on the last frame. My Office centres it 10 art pixels above the middle of an asset's footprint when the asset is removed (eraser, Delete, the placement bar), with a slightly darker smoke (tag `darkSmoke`, `smokeFrames(true)`: the same puff in the grey metal ramp, second row of the preview) at the footprint's corners. The same burst without the text (tag `sparks`, `popFrames(false)`) plays there with the smoke when an asset is placed or moved.
- Backgrounds (`src/office/backgrounds.ts`, drawn by `src/office/backdrop.ts` in My Office and in the live office): twenty-five small tiles that repeat seamlessly, drawn at run time because they are a pattern × tint × frame product, not tileset art. Each of the fourteen tints is one palette ramp's dark shade as the line, the same colour darkened to 62% and 80% as the two grounds (40% and 70% for Black, from the dark device plastic), and a lighter shade of that ramp as the accent, so the office stays the brightest thing on screen. The scene draws them at whole device pixels per art pixel (2 CSS px at 100% scaling) and moves them in whole device pixels, so they stay crisp.

## Observed and inferred

- Observed state: a solid floor ring under the character and solid indicators.
- Inferred state: a dotted ring, indicators drawn in outline only, and a small `?` next to the name tag.
- The ring is always the agent's own colour (taken from the colour copies of the mascot sheet), under every character; seated, it lifts with the body.
- A parent and a helper differ only by ring size (the helper's ring is smaller) and by the name tag.
- Name tags are crisp text above the art, not pixel art, tinted in the agent's colour. They show at zoom 2 and up (zoom 4 and up when more than 10 characters are on screen); the selected agent's tag always shows, with its activity. Following a selected agent therefore also keeps its tag readable at the usual follow zoom of 2 and up.
