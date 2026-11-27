import type { BackTheme, WallTheme } from "./furniture.ts";
import type { MapSpec, TileSpec } from "./tiled.ts";

type Facing = "ne" | "nw" | "se" | "sw";
/** What a point is for: "look" (stand and search, at a bookshelf) or "read" (sit and read). */
type Role = "look" | "read";

/**
 * The Central Operations Hub: one cutaway floor, 40 x 26 tiles, laid out like the user's floor plan (plan view, x right,
 * y down):
 *
 *   ty 0      full-height back wall; the rear band sits behind it on ty 1-8:
 *             Research & Planning (x1-10, one open-plan room), Conference (x11-26), Architecture Lab (x27-39)
 *   ty 9      rear half wall, one doorway into each rear room
 *   ty 9-12   the main corridor across the full width: walkway floor with a dashed centre lane, nothing standing in it
 *   ty 13     front half wall, one doorway into each front room
 *   ty 13-21  front band: Lounge & Break (x1-9, one open-plan room), Engineering (x10-30, the largest room),
 *             QA & Testing (x31-39, one open-plan room)
 *   ty 22     one straight half wall across the floor, closing the front band
 *   ty 22-24  Reception (x13-27), a lobby with its own side doors, between two walkways (x1-12 and x28-39)
 *   ty 25     low front wall with the door tile at x20; a low wall also runs up the right edge (x39)
 *
 * Seven visual rooms on ten area ids: research and planning share one room, lounge and break share one, and
 * testing and review share one, so a shared room cannot show which id an agent is in. Area ids stay the ones
 * saved layouts use: conference = Meeting room, research = Library, entrance = Reception.
 *
 * prompt-05: every room has one floor that runs right up to its walls, and walls in its own theme (all with the same
 * cream trim). A wall piece that continues a run of the same theme is a `_join` piece, so runs read as one wall; doorway
 * jambs, run ends and theme changes keep their outline. Room dividers meet the outer walls, and the tall back walls
 * block their tile (the band in front of them is their footing). Furniture follows the floor plan: Research's shelves on
 * its back wall and two reading desks, one long conference table, the drafting stations in one row, an L-sofa lounge,
 * the QA server racks on the right wall, and the reception desk facing the door. Engineering keeps its 48 desk seats.
 * prompt-03: no glass and no potted plants on the floor (both tiles stay in the tileset for old layouts).
 */
export const W = 40;
export const H = 26;

type Rect = { tx: number; ty: number; w: number; h: number };
const AREAS: (Rect & { name: string; floor: string })[] = [
  { name: "research", tx: 1, ty: 1, w: 5, h: 8, floor: "carpet" },
  { name: "planning", tx: 6, ty: 1, w: 5, h: 8, floor: "carpet" },
  { name: "conference", tx: 11, ty: 1, w: 16, h: 8, floor: "navy" },
  { name: "architecture", tx: 27, ty: 1, w: 13, h: 8, floor: "slate" },
  { name: "lounge", tx: 1, ty: 13, w: 5, h: 9, floor: "cream" },
  { name: "break", tx: 6, ty: 13, w: 4, h: 9, floor: "cream" },
  { name: "engineering", tx: 10, ty: 13, w: 21, h: 9, floor: "wood" },
  { name: "testing", tx: 31, ty: 13, w: 4, h: 9, floor: "lab" },
  { name: "review", tx: 35, ty: 13, w: 5, h: 9, floor: "lab" },
  { name: "entrance", tx: 13, ty: 22, w: 15, h: 3, floor: "blue" },
];

/** The door the agents arrive and leave by: Reception's first interaction point, on the front-centre edge. */
export const DOOR = { tx: 20, ty: 24 } as const;
/** The corridor's middle row: its walkway tiles carry the dashed lane on their back edge, the corridor's centre line. */
export const LANE_ROW = 11;
/** The front walkways' middle row: its tiles carry the lane through their middle. */
export const WING_LANE_ROW = 23;

/** Back-wall themes along the ty = 0 wall (by tx) and the tx = 0 wall (by ty). */
const rowTheme = (tx: number): BackTheme => (tx <= 10 ? "research" : tx <= 26 ? "conference" : "architecture");
const colTheme = (ty: number): BackTheme => (ty <= 8 ? "research" : ty <= 12 ? "hall" : ty <= 21 ? "lounge" : "hall");
/** Windows in the back walls, spaced per room and never behind a sign, a shelf or a board. */
const ROW_WINDOWS = [9, 13, 24, 28, 35];
const COL_WINDOWS = [2, 11, 17, 20, 23];

/** Half-wall themes: a wall takes the theme of the room it encloses (of the room the camera sees, between two rooms). */
const rearTheme = (tx: number): WallTheme => rowTheme(tx);
const frontTheme = (tx: number): WallTheme => (tx <= 9 ? "lounge" : tx <= 30 ? "engineering" : "qa");
const lobbyTheme = (tx: number): WallTheme => (tx >= 13 && tx <= 27 ? "reception" : frontTheme(tx));

export function officeSpec(tiles: TileSpec[]): MapSpec {
  const gid = (name: string) => {
    const i = tiles.findIndex((t) => t.name === name);
    if (i < 0) throw new Error(`no tile ${name}`);
    return i + 1;
  };
  const inside = (r: Rect, tx: number, ty: number) => tx >= r.tx && ty >= r.ty && tx < r.tx + r.w && ty < r.ty + r.h;

  // Floors: each room its own, right up to its walls; the wall band wood; every public tile (the corridor, the two
  // front walkways and the strip under the front wall) the walkway, with the floor plan's dashed lane along the middle
  // of the corridor and of each front walkway.
  // Slab edges on the last row and the last column.
  const floor = new Array<number>(W * H).fill(0);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const a = AREAS.find((r) => inside(r, tx, ty));
      const edge = (ty === H - 1 ? "l" : "") + (tx === W - 1 ? "r" : "");
      const kind = a?.floor ?? (tx === 0 || ty === 0 ? "wood" : ty === LANE_ROW ? "walk_lane" : ty === WING_LANE_ROW ? "walk_lane_mid" : "walk");
      floor[ty * W + tx] = gid(`floor_${kind}${edge ? "_" + edge : ""}`);
    }

  // Back walls, themed per room. A room's stretch starts at a cream pilaster (`_edge`), in line with the divider that
  // meets the wall there; every other piece joins the one before it. The corner belongs to Research & Planning.
  const walls = new Array<number>(W * H).fill(0);
  for (let tx = 1; tx < W; tx++) {
    const t = rowTheme(tx);
    walls[tx] = gid(`wall_x_${t}${rowTheme(tx - 1) !== t ? "_edge" : ROW_WINDOWS.includes(tx) ? "_win" : ""}`);
  }
  for (let ty = 1; ty < H; ty++) {
    const t = colTheme(ty);
    walls[ty * W] = gid(`wall_y_${t}${colTheme(ty - 1) !== t ? "_edge" : COL_WINDOWS.includes(ty) ? "_win" : ""}`);
  }
  walls[0] = gid("wall_corner_research");

  const furniture: MapSpec["furniture"] = [];
  const interactions: MapSpec["interactions"] = [];
  const put = (name: string, tx: number, ty: number) => {
    const t = tiles[gid(name) - 1];
    furniture.push({ gid: gid(name), tx, ty, w: t.footprint[0], h: t.footprint[1] });
  };
  const spot = (area: string, tx: number, ty: number, facing: Facing, anim: string, role?: Role) =>
    interactions.push({ area, tx, ty, facing, anim, ...(role ? { role } : {}) });
  const seat = (area: string, chair: string, tx: number, ty: number, facing: Facing, anim: string, role?: Role) => {
    put(chair, tx, ty);
    spot(area, tx, ty, facing, anim, role);
  };

  // Reception: the door first (agents arrive and leave there), then eight standing places round the desk. The desk faces
  // the door from one row in, as on the floor plan; the mat lies inside the door; a waiting bench stands on each side,
  // mirrored round the door; the side doors at (13,23) and (27,23) and the Engineering doorways stay clear.
  spot("entrance", DOOR.tx, DOOR.ty, "ne", "spawn");
  for (const [tx, ty, facing] of [[18, 23, "se"], [21, 23, "nw"], [17, 23, "se"], [22, 23, "nw"], [18, 24, "ne"], [21, 24, "ne"], [17, 24, "ne"], [22, 24, "ne"]] as const) spot("entrance", tx, ty, facing, "spawn");
  put("mat", 19, 24);
  put("reception_desk", 19, 23);
  put("waiting_bench", 15, 23);
  put("waiting_bench", 23, 23);
  put("water_cooler", 27, 24);

  // Research half of the open-plan room: six shelves along the back wall with a look spot in front of every other one,
  // two reading desks side by side with a chair on each side (the floor plan's study desks), the card catalogue on the
  // left wall and the globe in the corner by it. The room sign hangs on the left wall. Column x3 stays free as the aisle
  // from the row-9 doorway.
  put("sign_y_book", 0, 4);
  for (let tx = 1; tx <= 6; tx++) put("bookshelf", tx, 0);
  for (const tx of [1, 3, 5]) spot("research", tx, 1, "ne", "researching", "look");
  for (const tx of [1, 4]) {
    put("reading_desk", tx, 4);
    seat("research", "task_chair_sw", tx, 3, "sw", "reading", "read");
    seat("research", "task_chair_ne", tx + 1, 5, "ne", "reading", "read");
  }
  put("card_catalog_se", 0, 6);
  put("globe", 1, 7);

  // Planning half: one table for six with the room sign above it, and a filing cabinet with its back to the divider.
  // Column x6 stays free as the aisle between the reading desks and the planning table.
  put("sign_x_board", 8, 0);
  put("meeting_table", 8, 3);
  seat("planning", "task_chair_sw", 8, 2, "sw", "planning");
  seat("planning", "task_chair_sw", 9, 2, "sw", "planning");
  seat("planning", "task_chair_ne", 8, 5, "ne", "planning");
  seat("planning", "task_chair_ne", 9, 5, "ne", "planning");
  seat("planning", "task_chair_se", 7, 3, "se", "planning");
  seat("planning", "task_chair_nw", 10, 4, "nw", "planning");
  put("filing_cabinet_nw", 10, 1);

  // Conference: one long table in the middle of the room (four 2x2 tables, x15-22) with four chairs along each side,
  // spaced as on the floor plan, and one at each end; the whiteboard centred on the back wall, the room sign and the
  // credenza either side of it, and the video screen at the table's head. Row 1 stays free so the wall-side chairs are
  // reachable, and rows 6-8 free for the doorways at x15 and x22.
  put("sign_x_board", 15, 0);
  put("whiteboard", 18, 0);
  put("credenza", 21, 0);
  for (const tx of [15, 17, 19, 21]) put("meeting_table", tx, 3);
  for (const tx of [15, 17, 20, 22]) seat("conference", "task_chair_sw", tx, 2, "sw", "planning");
  for (const tx of [15, 17, 20, 22]) seat("conference", "task_chair_ne", tx, 5, "ne", "planning");
  seat("conference", "task_chair_se", 14, 3, "se", "planning");
  seat("conference", "task_chair_nw", 23, 3, "nw", "planning");
  put("tv_se", 12, 3);

  // Architecture Lab: the diagram board, the blueprint cabinet and the compass sign on the back wall, the three drafting
  // stations in one row with their chairs facing north-east, and the building model on show in front of them. The gap
  // at x31 is the aisle from the row-9 doorway.
  put("diagram_board", 29, 0);
  put("plan_cabinet", 32, 0);
  put("sign_x_compass", 37, 0);
  for (const tx of [29, 32, 35]) {
    put("drafting_table", tx, 3);
    seat("architecture", "task_chair_ne", tx, 4, "ne", "architecting");
    seat("architecture", "task_chair_ne", tx + 1, 4, "ne", "architecting");
  }
  put("model_table", 33, 6);

  // Engineering: six double workstations per desk row at x12,15,18,21,24,27 on ty 14,16,18,20, with two chairs on
  // the row below each (ty 15,17,19,21) facing it: 24 desks, 48 seats. The desks form three team pods of two columns,
  // each in its own style: oak (x12-16), white (x18-22) and slate (x24-28). Row 13 is the top aisle, and the aisles at
  // x10,11,14,17,20,23,26,29,30 and the doorways stay free; the shared printer and a filing cabinet stand at the head of
  // the double aisle on the right, backs to the QA wall and fronts to the desks; x29 stays open in front of them.
  for (const ty of [14, 16, 18, 20])
    for (const tx of [12, 15, 18, 21, 24, 27]) {
      put(`workstation_${tx <= 15 ? "oak" : tx <= 21 ? "white" : "slate"}`, tx, ty);
      seat("engineering", "task_chair_ne", tx, ty + 1, "ne", "coding");
      seat("engineering", "task_chair_ne", tx + 1, ty + 1, "ne", "coding");
    }
  put("printer_nw", 30, 14);
  put("filing_cabinet_nw", 30, 15);

  // Lounge half of the open-plan room: the floor plan's L-sofa in the back corner, a lamp where its arms meet and a low
  // table as its ottoman; a reading armchair with its own lamp on the left wall; one armchair group round a table.
  put("sign_y_cup", 0, 15);
  put("standing_lamp", 1, 14);
  seat("lounge", "sofa_sw_far", 2, 14, "sw", "resting");
  seat("lounge", "sofa_sw_near", 3, 14, "sw", "resting");
  seat("lounge", "sofa_se_far", 1, 15, "se", "resting");
  seat("lounge", "sofa_se_near", 1, 16, "se", "resting");
  put("coffee_table", 3, 16);
  seat("lounge", "armchair_se", 1, 18, "se", "resting");
  put("standing_lamp", 1, 19);
  put("coffee_table", 3, 20);
  seat("lounge", "armchair_sw", 3, 19, "sw", "resting");
  seat("lounge", "armchair_se", 2, 20, "se", "resting");
  seat("lounge", "armchair_nw", 4, 20, "nw", "resting");

  // Break half: the TV with the console in front of it and the refreshment wall beside it (vending machine and coffee
  // machine), three bean bags facing the TV, and a four-chair table. (9,17) stays free for the doorway to Engineering.
  put("tv", 6, 14);
  put("vending_machine", 8, 14);
  put("coffee_machine", 9, 14);
  put("game_console", 6, 15);
  for (const tx of [6, 7, 8]) seat("break", "bean_bag", tx, 17, "ne", "resting");
  put("coffee_table", 7, 20);
  seat("break", "armchair_sw", 7, 19, "sw", "resting");
  seat("break", "armchair_ne", 7, 21, "ne", "resting");
  seat("break", "armchair_se", 6, 20, "se", "resting");
  seat("break", "armchair_nw", 8, 20, "nw", "resting");

  // QA & Testing: the wall items along the top (the room's flask post by the first doorway, the device rack and the bug
  // board by the review desks), then a clear aisle on row 15, then two columns of workstations facing north-east like
  // every desk in the office: test benches with a device dock and status beacons (x32-33 testing) and cream review
  // desks with checklists (x35-36 review). The three server racks stand on
  // the right wall as on the floor plan, fronts into the room. (32,18) stays free for the doorway to Engineering.
  put("sign_stand_flask", 33, 14);
  put("device_rack", 34, 14);
  put("bug_board", 37, 14);
  for (const [area, tx, anim, style] of [["testing", 32, "testing", "test"], ["review", 35, "reviewing", "review"]] as const)
    for (const ty of [16, 19]) {
      put(`workstation_${style}`, tx, ty);
      seat(area, "task_chair_ne", tx, ty + 1, "ne", anim);
      seat(area, "task_chair_ne", tx + 1, ty + 1, "ne", anim);
    }
  for (const ty of [16, 17, 18]) put("rack_nw", 39, ty);

  // The corridor and the two front walkways are kept clear: they are for walking.

  // Half walls, themed by the room they enclose. Each run starts with a closed piece; a piece that continues a run of
  // the same theme is a `_join` piece. Runs meet the outer walls (x0 and row 0), and every room has a doorway. Every
  // doorway holds a door in the same theme as its wall: closed in the map, opened by the app while someone goes through.
  const pieces: { side: "x" | "y"; tx: number; ty: number; theme: WallTheme }[] = [];
  const doorways: typeof pieces = [];
  const run = (side: "x" | "y", fixed: number, from: number, to: number, gaps: number[], theme: (n: number) => WallTheme) => {
    for (let n = from; n <= to; n++) (gaps.includes(n) ? doorways : pieces).push(side === "x" ? { side, tx: n, ty: fixed, theme: theme(n) } : { side, tx: fixed, ty: n, theme: theme(n) });
  };
  run("x", 9, 0, 39, [3, 8, 15, 22, 31], rearTheme); // rear band | corridor
  run("y", 11, 0, 8, [], () => "conference"); // Research & Planning | Conference
  run("y", 27, 0, 8, [], () => "architecture"); // Conference | Architecture
  run("x", 13, 0, 39, [5, 11, 20, 29, 32, 36], frontTheme); // corridor | front band
  run("y", 10, 13, 21, [17], () => "engineering"); // Lounge & Break | Engineering
  run("y", 31, 13, 21, [18], () => "qa"); // Engineering | QA & Testing
  run("x", 22, 0, 39, [5, 11, 17, 23, 29, 34], lobbyTheme); // front band | walkways and Reception
  run("y", 13, 22, 24, [23], () => "reception"); // left walkway | Reception
  run("y", 28, 22, 24, [23], () => "reception"); // Reception | right walkway
  for (const p of pieces) {
    const joins = pieces.some((q) => q.side === p.side && q.theme === p.theme && (p.side === "x" ? q.tx === p.tx - 1 && q.ty === p.ty : q.tx === p.tx && q.ty === p.ty - 1));
    put(`half_wall_${p.side}_${p.theme}${joins ? "_join" : ""}`, p.tx, p.ty);
  }
  for (const d of doorways) put(`room_door_${d.side}_${d.theme}`, d.tx, d.ty);

  // Low front wall on row 25 with the door tile at x20, and a low wall up the right edge: both meet the back walls, and
  // each run joins seamlessly except at its start and beside the door.
  for (let tx = 0; tx < W; tx++) put(tx === DOOR.tx ? "door_x_cream" : `front_wall_x_cream${tx === 0 || tx === DOOR.tx + 1 ? "" : "_join"}`, tx, H - 1);
  for (let ty = 0; ty < H; ty++) put(`front_wall_y_cream${ty === 0 ? "" : "_join"}`, W - 1, ty);
  // The main entrance's glass double door stands in the door frame.
  put("entrance_door", DOOR.tx, H - 1);

  return { width: W, height: H, tileset: "tiles.tsj", floor, walls, furniture, areas: AREAS.map(({ name, tx, ty, w, h }) => ({ name, tx, ty, w, h })), interactions };
}
