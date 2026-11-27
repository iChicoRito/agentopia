import type { BackTheme } from "./furniture.ts";
import type { MapSpec, TileSpec } from "./tiled.ts";

type Facing = "ne" | "nw" | "se" | "sw";
type Role = "look" | "read";

/**
 * The Default office (prompt-07): the first "Example" office (18 x 14), redesigned as a square 20 x 20 open-plan floor
 * with the same departments and kinds of furniture. Its own plan, unlike the Built-in office's bands: four quadrants
 * round a walkway cross (x9-10 and y9-10) (plan view, x right, y down):
 *
 *   back corner  (x1-8,  y1-8)   Library (y1-4) over the Lounge (y5-8), against both back walls
 *   back right   (x11-19, y1-8)  Engineering: 9 desks, 18 seats, the server racks on the right edge
 *   left         (x1-8,  y11-19) Meeting room (y11-14) over Planning (y15-19), against the left wall
 *   front corner (x11-19, y11-19) QA (y11-14: testing x11-14, review x15-19), then Architecture (x11-14) and
 *                                 Reception (x15-19) in the front corner, where agents arrive at (17,19)
 *
 * Open plan (user's choice): no half walls, no doors and no low front wall; each room has its own floor and the
 * walkway is plain tiles with no lane markings. Only the two back walls stand.
 *
 * Rules: every desk faces sw with its chairs on the row in front facing ne (the sitter sees the screens); a piece on
 * the back wall faces sw, on the left wall se, on the right edge nw; every seat point stands on a seat and every seat has
 * a free tile beside it; the walkway stays clear; no plants or glass. Area ids are the ones saved layouts use:
 * conference = Meeting room, research = Library, entrance = Reception. No break room: idle agents use the Lounge.
 */
export const W = 20;
export const H = 20;

type Rect = { tx: number; ty: number; w: number; h: number };
const AREAS: (Rect & { name: string; floor: string })[] = [
  { name: "research", tx: 1, ty: 1, w: 8, h: 4, floor: "carpet" },
  { name: "lounge", tx: 1, ty: 5, w: 8, h: 4, floor: "cream" },
  { name: "engineering", tx: 11, ty: 1, w: 9, h: 8, floor: "wood" },
  { name: "conference", tx: 1, ty: 11, w: 8, h: 4, floor: "navy" },
  { name: "planning", tx: 1, ty: 15, w: 8, h: 5, floor: "carpet" },
  { name: "testing", tx: 11, ty: 11, w: 4, h: 4, floor: "lab" },
  { name: "review", tx: 15, ty: 11, w: 5, h: 4, floor: "lab" },
  { name: "architecture", tx: 11, ty: 15, w: 4, h: 5, floor: "slate" },
  { name: "entrance", tx: 15, ty: 15, w: 5, h: 5, floor: "blue" },
];

/** Where agents arrive and leave: Reception's first interaction point, on the front corner's edge. */
export const DOOR = { tx: 17, ty: 19 } as const;

/** Back-wall themes along the ty = 0 wall (by tx) and the tx = 0 wall (by ty). */
const rowTheme = (tx: number): BackTheme => (tx <= 8 ? "research" : "hall");
const colTheme = (ty: number): BackTheme => (ty <= 4 ? "research" : ty <= 8 ? "lounge" : ty <= 10 ? "hall" : "conference");
/** Windows in the back walls, never behind a shelf, a board or a sign. */
const ROW_WINDOWS = [7, 14, 17];
const COL_WINDOWS = [4, 8, 14];

export function defaultSpec(tiles: TileSpec[]): MapSpec {
  const gid = (name: string) => {
    const i = tiles.findIndex((t) => t.name === name);
    if (i < 0) throw new Error(`no tile ${name}`);
    return i + 1;
  };
  const inside = (r: Rect, tx: number, ty: number) => tx >= r.tx && ty >= r.ty && tx < r.tx + r.w && ty < r.ty + r.h;

  // Floors: each room its own, the wall band wood, the walkway cross plain walkway; slab edges on the last row and column.
  const floor = new Array<number>(W * H).fill(0);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const a = AREAS.find((r) => inside(r, tx, ty));
      const edge = (ty === H - 1 ? "l" : "") + (tx === W - 1 ? "r" : "");
      const kind = a?.floor ?? (tx === 0 || ty === 0 ? "wood" : "walk");
      floor[ty * W + tx] = gid(`floor_${kind}${edge ? "_" + edge : ""}`);
    }

  // Back walls, themed per room, with a pilaster (`_edge`) where a room's stretch starts.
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

  // Reception (front corner): the arrival point first, on the mat at the front edge; the desk faces it from two rows in,
  // with a standing place at each end of the desk and one either side of the mat; a bench and the water cooler at the
  // back of the lobby.
  spot("entrance", DOOR.tx, DOOR.ty, "ne", "spawn");
  for (const [tx, ty, facing] of [[15, 17, "se"], [18, 17, "nw"], [15, 18, "ne"], [18, 18, "ne"]] as const) spot("entrance", tx, ty, facing, "spawn");
  put("mat", 16, 19);
  put("reception_desk", 16, 17);
  put("waiting_bench", 17, 15);
  put("water_cooler", 15, 15);

  // Library (back corner, y1-4): six shelves on the back wall with a look spot in front of every other one, two reading
  // desks with a chair on each side, the room sign and the card catalogue on the left wall.
  put("sign_y_book", 0, 1);
  put("card_catalog_se", 0, 2);
  for (let tx = 1; tx <= 6; tx++) put("bookshelf", tx, 0);
  for (const tx of [1, 3, 5]) spot("research", tx, 1, "ne", "researching", "look");
  for (const tx of [2, 6]) {
    put("reading_desk", tx, 3);
    seat("research", "task_chair_sw", tx, 2, "sw", "reading", "read");
    seat("research", "task_chair_ne", tx + 1, 4, "ne", "reading", "read");
  }

  // Lounge (back corner, y5-8): the L-sofa against the left wall with a lamp where its arms meet and a low table as its
  // ottoman, one armchair group round a table, the coffee machine, and the room sign on the left wall.
  put("sign_y_cup", 0, 6);
  put("standing_lamp", 1, 5);
  seat("lounge", "sofa_sw_far", 2, 5, "sw", "resting");
  seat("lounge", "sofa_sw_near", 3, 5, "sw", "resting");
  seat("lounge", "sofa_se_far", 1, 6, "se", "resting");
  seat("lounge", "sofa_se_near", 1, 7, "se", "resting");
  put("coffee_table", 3, 7);
  put("coffee_table", 6, 7);
  seat("lounge", "armchair_sw", 6, 6, "sw", "resting");
  seat("lounge", "armchair_ne", 6, 8, "ne", "resting");
  seat("lounge", "armchair_se", 5, 7, "se", "resting");
  seat("lounge", "armchair_nw", 7, 7, "nw", "resting");
  put("coffee_machine", 8, 5);

  // Engineering (back right): three double workstations per desk row at x11, 14, 17 on ty 2, 4, 6, two chairs on the
  // row below each: 9 desks, 18 seats. The walkway, the aisles at x13 and x16 and row 8 reach every chair; the room sign
  // hangs on the back wall and the server racks stand on the right edge, fronts into the room.
  put("sign_x_code", 11, 0);
  for (const ty of [2, 4, 6])
    for (const tx of [11, 14, 17]) {
      put("workstation_oak", tx, ty);
      seat("engineering", "task_chair_ne", tx, ty + 1, "ne", "coding");
      seat("engineering", "task_chair_ne", tx + 1, ty + 1, "ne", "coding");
    }
  for (const ty of [6, 7, 8]) put("rack_nw", 19, ty);

  // Meeting room (left, y11-14): the room sign on the left wall and one table for eight, two chairs on each side and at
  // each end; columns x2 and x7 stay free.
  put("sign_y_board", 0, 12);
  put("meeting_table", 4, 12);
  for (const tx of [4, 5]) seat("conference", "task_chair_sw", tx, 11, "sw", "planning");
  for (const tx of [4, 5]) seat("conference", "task_chair_ne", tx, 14, "ne", "planning");
  for (const ty of [12, 13]) seat("conference", "task_chair_se", 3, ty, "se", "planning");
  for (const ty of [12, 13]) seat("conference", "task_chair_nw", 6, ty, "nw", "planning");

  // Planning (left, y15-19): the whiteboard on the left wall beside one table for six; row 15 stays free between the
  // two tables.
  put("whiteboard_se", 0, 17);
  put("meeting_table", 4, 17);
  for (const tx of [4, 5]) seat("planning", "task_chair_sw", tx, 16, "sw", "planning");
  for (const tx of [4, 5]) seat("planning", "task_chair_ne", tx, 19, "ne", "planning");
  for (const ty of [17, 18]) seat("planning", "task_chair_se", 3, ty, "se", "planning");

  // QA (front corner, y11-14): one row of workstations facing north-east like every desk in the office, test benches
  // (testing, x11-14) then review desks (review, x15-18); rows 11 and 14 stay free.
  for (const [area, anim, style, xs] of [["testing", "testing", "test", [11, 13]], ["review", "reviewing", "review", [15, 17]]] as const)
    for (const tx of xs) {
      put(`workstation_${style}`, tx, 12);
      seat(area, "task_chair_ne", tx, 13, "ne", anim);
      seat(area, "task_chair_ne", tx + 1, 13, "ne", anim);
    }

  // Architecture (front corner, x11-14, y15-19): the diagram board at the head of the room and two drafting tables in one
  // row with their chairs facing north-east; rows 16 and 19 stay free.
  put("diagram_board", 11, 15);
  for (const tx of [11, 13]) {
    put("drafting_table", tx, 17);
    seat("architecture", "task_chair_ne", tx, 18, "ne", "architecting");
    seat("architecture", "task_chair_ne", tx + 1, 18, "ne", "architecting");
  }

  // The walkway cross (x9-10 and y9-10) is kept clear: it is for walking.

  return { width: W, height: H, tileset: "tiles.tsj", floor, walls, furniture, areas: AREAS.map(({ name, tx, ty, w, h }) => ({ name, tx, ty, w, h })), interactions };
}
