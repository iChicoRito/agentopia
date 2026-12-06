# Trailer offices (prompt-22)

Ten office layouts for the launch trailer, in the app's own saved-office format. Status: **waiting for the user's approval**. No trailer scene uses them until the user approves them.

- Format: the Tiled `.tmj` that My Office saves (`toTmj(officeToDoc(office))`, `src/sandbox/format.ts`, ADR-0017). Five layers (floor, walls, furniture, areas, interactions), tileset `tiles.tsj`, the office type and the background pattern in the map properties.
- Source: `tools/trailer-offices/offices.ts` builds each office with the builder's own code (`newOffice`, the asset catalog, the builder's placement check). Only existing app assets are used.
- Checks: `tools/trailer-offices/offices.test.ts` (71 tests). For each office: every asset passes the builder's placement check, rooms do not overlap, the live office accepts the file (`parseLayout`: the five required rooms, spots on free cells, all reachable from Reception), every free cell is reachable (no walled-off pockets), every spot is reached from Reception without crossing another seat (the route the app's agents take), and the file loads back into the builder unchanged.
- Rewrite the files after a change: `npx vitest run tools/trailer-offices -u` (from the repository root).
- Use one in the app: copy the `.tmj` into `%APPDATA%\com.agenticoffice.desktop\offices\`. My Office lists it on its start screen; "Use as live office" makes it the live office.

## Screenshots

`screenshots/<name>.png`, 1920×1080. Each one is the app's own UI (the Vite build of `src/`) in headless Chromium, with the office loaded as the live office and the Activity panel collapsed. A small stand-in for the Rust backend, kept outside the repository, serves the office file and a fixed set of synthetic agents: lead agents drawn as Claude, Codex, Gemini and DeepSeek, and sub-agents drawn as the app's reference robots (chosen by task, as in the app). The agents walked to their rooms with the app's own movement code for about 15 seconds before the capture.

Not checked: the screenshots come from Chromium, not from the installed app's WebView2 window.

## The offices

| Office | Size | Rooms | One-line description |
|---|---|---|---|
| [Garage Startup](screenshots/Garage%20Startup.png) | 10×10 | 5 | A cosy 10×10 garage startup: brick walls, two oak desks, a sofa corner with an arcade, and the roll-up door as Reception. |
| [Corner Cafe](screenshots/Corner%20Cafe.png) | 12×10 | 5 | A 12×10 cafe-style office: an espresso bar and round tables in the Lounge, white desks by the windows, and a reading nook. |
| [Design Studio](screenshots/Design%20Studio.png) | 14×12 | 6 | A 14×12 design studio: drafting tables in Architecture, white desks, a critique table and a small gallery at Reception. |
| [Research Library](screenshots/Research%20Library.png) | 16×14 | 5 | A 16×14 research library: walls of shelves, reading desks and a shelf divider, with a quiet Lounge and a marble Reception. |
| [QA Test Lab](screenshots/QA%20Test%20Lab.png) | 16×16 | 7 | A 16×16 tiled test lab: Testing benches with scopes, QA review desks with a Kanban board, and a hazard-striped corridor. |
| [Server Ops](screenshots/Server%20Ops.png) | 18×14 | 5 | An 18×14 night-shift operations floor: rows of server racks, two banks of dark desks, and a vending-machine Lounge. |
| [Corporate HQ](screenshots/Corporate%20HQ.png) | 24×20 | 7 | A 24×20 headquarters: three rows of oak desks, glass-walled Planning and boardroom, a break room and a grand marble Reception. |
| [Open Bullpen](screenshots/Open%20Bullpen.png) | 28×20 | 6 | A 28×20 open-plan floor for a big team: four banks of back-to-back desks, walkways, a coffee hub and a long boardroom table. |
| [Maker Workshop](screenshots/Maker%20Workshop.png) | 16×12 | 6 | A 16×12 hardware maker space: test benches with a laser cutter and 3D printer, plain desks, and a cork-floored Lounge. |
| [Zen Retreat](screenshots/Zen%20Retreat.png) | 14×14 | 5 | A 14×14 calm retreat: tatami and bamboo floors, floor cushions at low desks, a sand-garden Lounge and lantern-lit paths. |

| Office | Type | Background (pattern / tint / motion) | Objects | Interaction spots |
|---|---|---|---:|---:|
| Garage Startup | Startup | Bricks / Ember / Slow | 31 | 15 |
| Corner Cafe | Startup | Dots / Sand / Slow | 35 | 20 |
| Design Studio | Studio | Blueprint / Ocean / Slow | 38 | 25 |
| Research Library | Corporate | Stripes / Wine / Slow | 58 | 42 |
| QA Test Lab | Lab | Circuit / Teal / Slow | 68 | 45 |
| Server Ops | Lab | Terminal / Black / Normal | 60 | 31 |
| Corporate HQ | Corporate | Skyline / Night / Slow | 138 | 73 |
| Open Bullpen | Startup | Metro / Graphite / Slow | 152 | 103 |
| Maker Workshop | Lab | Honeycomb / Gold / Slow | 42 | 24 |
| Zen Retreat | Studio | Grove / Sage / Slow | 33 | 21 |

The Default office and the built-in presets are unchanged.
