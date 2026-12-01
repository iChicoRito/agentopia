import * as F from "./furniture.ts";
import { seats, furniture, decor, equipment, drawModel, type Part } from "./collection-models.ts";
import { Grid } from "./grid.ts";
import { TILE, toScreen, type Origin, type Turn } from "./iso.ts";
import { expansionDecor } from "./office-decor.ts";
import { expansionEquipment } from "./office-equipment.ts";
import { expansionFloors, floorPattern } from "./office-floors.ts";
import { expansionFurniture } from "./office-furniture.ts";
import { expansionSeats } from "./office-seats.ts";
import { C, outlineOf } from "./palette.ts";
import { offsetsFor, screenOffsets, TEST_BENCH_MONITORS, TEST_BENCH_SCREENS, WORKSTATION_MONITORS_DESC } from "./screens.ts";
import { appendOnly } from "./tile-order.ts";
import type { TileSpec } from "./tiled.ts";

const SCRATCH = 192;

/**
 * Draws one tile on a scratch grid with the world origin at the footprint's top corner, outlines it,
 * and crops it. ax/ay: where the footprint's front corner falls inside the image (the app anchors there).
 */
/** The origin moved so local point (dx, dy) lands where (0, 0) was: the tile `dx, dy` units away, in the same facing. */
function shifted(o: Origin, dx: number, dy: number): Origin {
  const [ax, ay] = toScreen(o, 0, 0);
  const [bx, by] = toScreen(o, dx, dy);
  return { ...o, ox: o.ox + bx - ax, oy: o.oy + by - ay };
}

function render(
  w: number,
  h: number,
  draw: (g: Grid, o: Origin) => void,
  outline = true,
  swap = false,
  turn: Turn = 0,
  join?: "x" | "y",
  ghost?: (g: Grid, o: Origin) => void,
  joinEnds: "back" | "front" | "both" = "back",
  after?: (g: Grid, o: Origin) => void,
) {
  const fx = SCRATCH / 2;
  const fy = SCRATCH * 0.75;
  const o: Origin = { ox: fx - (w - h) * TILE, oy: fy - ((w + h) * TILE) / 2, swap };
  if (turn) o.rotation = { turn, w: (turn % 2 ? h : w) * TILE, h: (turn % 2 ? w : h) * TILE };
  const g = new Grid(SCRATCH, SCRATCH);
  draw(g, o);
  if (outline) g.outline(outlineOf);
  if (join) {
    // The neighbour along `join` that sits behind on screen is the piece a run continues from; the other side is the one
    // ahead. A turned piece's local -x may point to world +x, so the screen order decides. `joinEnds` says which ends a
    // wall may continue into: back (the original join), front (the piece ahead) or both.
    const step = (s: number) => shifted(o, join === "x" ? s : 0, join === "y" ? s : 0);
    const a = step(-TILE);
    const b = step(TILE);
    const back = a.oy < b.oy ? a : b;
    const front = back === a ? b : a;
    const ends = joinEnds === "both" ? [back, front] : joinEnds === "front" ? [front] : [back];
    seamless(g, draw, o, (pair) => {
      for (const end of ends) draw(pair, end);
    }, outline);
  }
  if (ghost) seamless(g, draw, o, ghost, outline);
  // A joined cap repaints its joining ends after outlining, so no baked end outline crosses the wall it meets.
  if (after) after(g, o);
  let [x0, y0, x1, y1] = [SCRATCH, SCRATCH, -1, -1];
  for (let y = 0; y < SCRATCH; y++)
    for (let x = 0; x < SCRATCH; x++)
      if (g.get(x, y) !== -1) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  if (x1 < 0) throw new Error("empty tile");
  const out = new Grid(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.px[(y - y0) * out.width + (x - x0)] = g.get(x, y);
  return { grid: out, ax: fx - x0, ay: fy - y0, origin: o };
}

/**
 * prompt-05: a wall piece that continues a run loses the outline at its joining end, so a run reads as one wall. The run's
 * previous piece (one tile back along `join`) is drawn first as a ghost, then this piece; this piece's own pixels and outline
 * ring take the pair's colours, so where the outline met the previous piece the wall face carries on. The far end keeps its
 * outline: the next piece in the run is drawn after it and covers it.
 */
function seamless(g: Grid, draw: (g: Grid, o: Origin) => void, o: Origin, ghost: (g: Grid, o: Origin) => void, outline: boolean): void {
  const pair = new Grid(g.width, g.height);
  ghost(pair, o);
  draw(pair, o);
  if (outline) pair.outline(outlineOf);
  for (let i = 0; i < g.px.length; i++) if (g.px[i] !== -1) g.px[i] = pair.px[i];
}

/**
 * Tile properties the app reads besides footprint and blocks: `seat` (someone can sit here), `edges` (tile sides,
 * by the facing you cross them in, that cannot be crossed: backrests, sofa arms, half walls), `front` (name of the tile
 * drawn over a seated agent), `layer` ("ground": under every agent; "front": over agents on its tile), `screens`
 * (workstation: "dx,dy;dx,dy" of each monitor's screen from the anchor).
 */
type Def = { name: string; fp: [number, number]; blocks: boolean; draw: (g: Grid, o: Origin) => void; outline?: boolean; props?: Record<string, string | boolean>; swap?: boolean; turn?: Turn; join?: "x" | "y"; joinEnds?: "back" | "front" | "both"; ghost?: (g: Grid, o: Origin) => void; after?: (g: Grid, o: Origin) => void };
export const FACINGS = ["sw", "se", "ne", "nw"] as const;

const FLOORS = { wood: [F.WOOD, C.floorWood], blue: [F.BLUE_TILE, C.blueTile], carpet: [F.CARPET, C.carpet] } as const;
const WALLS = { blue: C.blueWall, cream: C.cream } as const;

function defs(): Def[] {
  const d: Def[] = [];
  for (const [kind, [pattern, ramp]] of Object.entries(FLOORS))
    for (const [suffix, left, right] of [["", false, false], ["_l", true, false], ["_r", false, true], ["_lr", true, true]] as const)
      d.push({ name: `floor_${kind}${suffix}`, fp: [1, 1], blocks: false, outline: false, draw: (g, o) => F.floorTile(g, o, pattern, ramp, { left, right }) });
  for (const [color, ramp] of Object.entries(WALLS)) {
    for (const side of ["x", "y"] as const)
      for (const win of [false, true]) d.push({ name: `wall_${side}_${color}${win ? "_win" : ""}`, fp: [1, 1], blocks: false, draw: (g, o) => F.wall(g, o, side, ramp, win) });
    d.push({
      name: `wall_corner_${color}`, fp: [1, 1], blocks: false,
      draw: (g, o) => {
        // In SE the y segment moves in front of the x segment.
        const order = o.rotation?.turn === 1 ? ["x", "y"] as const : ["y", "x"] as const;
        for (const side of order) F.wall(g, o, side, ramp, false);
      },
    });
  }
  d.push(
    { name: "workstation", fp: [2, 1], blocks: true, draw: (g, o) => { F.desk(g, o, 0, 0); F.monitor(g, o, 3, 4, 13); F.monitor(g, o, 17, 4, 13); } },
    { name: "test_bench", fp: [1, 2], blocks: true, draw: (g, o) => { F.desk(g, o, 0, 0, "y"); F.monitor(g, o, 4, 3, 13, "y"); F.monitor(g, o, 4, 17, 13, "y", 11, C.code); }, props: { screens: TEST_BENCH_SCREENS.map(([x, y]) => `${x},${y}`).join(";") } },
    { name: "review_desk", fp: [2, 1], blocks: true, draw: (g, o) => { F.desk(g, o, 0, 0); F.monitor(g, o, 6, 4, 13, "x", 20); } },
    { name: "reading_desk", fp: [2, 1], blocks: true, draw: (g, o) => { F.desk(g, o, 0, 0); F.coffeeTable(g, o, 2, 0); } },
    { name: "rack", fp: [1, 1], blocks: true, draw: (g, o) => F.rack(g, o, 0, 0) },
    { name: "whiteboard", fp: [2, 1], blocks: true, draw: (g, o) => F.board(g, o, 0, 0, "whiteboard") },
    { name: "diagram_board", fp: [2, 1], blocks: true, draw: (g, o) => F.board(g, o, 0, 0, "diagram") },
    { name: "drafting_table", fp: [2, 1], blocks: true, draw: (g, o) => F.draftingTable(g, o, 0, 0) },
    { name: "bookshelf", fp: [1, 1], blocks: true, draw: (g, o) => F.bookshelf(g, o, 0, 0) },
    { name: "meeting_table", fp: [2, 2], blocks: true, draw: (g, o) => F.meetingTable(g, o, 0, 0) },
    { name: "sofa", fp: [2, 1], blocks: false, draw: (g, o) => F.sofa(g, o, 0, 0) },
    { name: "coffee_table", fp: [1, 1], blocks: true, draw: (g, o) => F.coffeeTable(g, o, 0, 0) },
    { name: "coffee_machine", fp: [1, 1], blocks: true, draw: (g, o) => F.coffeeMachine(g, o, 0, 0) },
    { name: "water_cooler", fp: [1, 1], blocks: true, draw: (g, o) => F.waterCooler(g, o, 0, 0) },
    { name: "plant", fp: [1, 1], blocks: true, draw: (g, o) => F.plant(g, o, 0, 0) },
    { name: "plant_tall", fp: [1, 1], blocks: true, draw: (g, o) => F.plant(g, o, 0, 0, true) },
    { name: "mat", fp: [2, 1], blocks: false, draw: (g, o) => F.mat(g, o, 0, 0), props: { layer: "ground" } },
  );
  // Chairs are entered from any open side (also from behind, as at a desk); only sofas, armchairs and glass block edges.
  // The high backrest stands between the sitter and the viewer in NE and NW, so it is redrawn over the sitter there
  // (the chair_*_front tiles, appended last so every saved gid is unchanged).
  for (const f of ["ne", "nw", "sw", "se"] as const) {
    const towardViewer = F.BEHIND[f] === "sw" || F.BEHIND[f] === "se";
    d.push({ name: `chair_${f}`, fp: [1, 1], blocks: false, draw: (g, o) => F.chair(g, o, 3, 3, f), props: { seat: true, ...(towardViewer ? { front: `chair_${f}_front` } : {}) } });
  }
  // ---- Everything below was added for prompt-02. Only ever append: saved layouts store tiles by position. ----
  const NEW_FLOORS = { stone: [F.STONE, C.metal], navy: [F.NAVY, C.chair], cream: [F.CREAM, C.cream] } as const;
  for (const [kind, [pattern, ramp]] of Object.entries(NEW_FLOORS))
    for (const [suffix, left, right] of [["", false, false], ["_l", true, false], ["_r", false, true], ["_lr", true, true]] as const)
      d.push({ name: `floor_${kind}${suffix}`, fp: [1, 1], blocks: false, outline: false, draw: (g, o) => F.floorTile(g, o, pattern, ramp, { left, right }) });
  for (const f of ["ne", "nw", "sw", "se"] as const) {
    const towardViewer = F.BEHIND[f] === "sw" || F.BEHIND[f] === "se";
    d.push({ name: `task_chair_${f}`, fp: [1, 1], blocks: false, draw: (g, o) => F.taskChair(g, o, f, "base"), props: { seat: true, ...(towardViewer ? { front: `task_chair_${f}_front` } : {}) } });
  }
  for (const f of ["ne", "nw"] as const) d.push({ name: `task_chair_${f}_front`, fp: [1, 1], blocks: false, draw: (g, o) => F.taskChair(g, o, f, "front"), props: { layer: "front" } });
  // Sofa halves and armchairs face the viewer; the near-end arm is drawn over the sitter.
  const SOFA_EDGES = { sw: { far: "ne,nw", near: "ne,se" }, se: { far: "nw,ne", near: "nw,sw" } } as const;
  for (const f of ["sw", "se"] as const) {
    for (const piece of ["far", "near"] as const)
      d.push({ name: `sofa_${f}_${piece}`, fp: [1, 1], blocks: false, draw: (g, o) => F.sofaPiece(g, o, f, piece, "base"), props: { seat: true, edges: SOFA_EDGES[f][piece], ...(piece === "near" ? { front: `sofa_${f}_near_front` } : {}) } });
    d.push({ name: `sofa_${f}_near_front`, fp: [1, 1], blocks: false, draw: (g, o) => F.sofaPiece(g, o, f, "near", "front"), props: { layer: "front" } });
  }
  d.push(
    { name: "glass_x", fp: [1, 1], blocks: false, outline: false, draw: (g, o) => F.glass(g, o, "x"), props: { edges: "ne" } },
    { name: "glass_y", fp: [1, 1], blocks: false, outline: false, draw: (g, o) => F.glass(g, o, "y"), props: { edges: "nw" } },
  );
  for (const [color, ramp] of Object.entries(WALLS)) {
    for (const side of ["x", "y"] as const) d.push({ name: `front_wall_${side}_${color}`, fp: [1, 1], blocks: false, draw: (g, o) => F.lowWall(g, o, side, ramp), props: { layer: "front" } });
    d.push({ name: `door_${color}`, fp: [1, 1], blocks: false, draw: (g, o) => F.doorFrame(g, o, ramp), props: { layer: "front" } });
  }
  d.push({ name: "reception_desk", fp: [2, 1], blocks: true, draw: (g, o) => F.receptionDesk(g, o) });
  for (const side of ["x", "y"] as const)
    for (const icon of ["code", "board", "book", "cup"] as const) d.push({ name: `sign_${side}_${icon}`, fp: [1, 1], blocks: false, draw: (g, o) => F.sign(g, o, side, icon) });
  const scr = screenOffsets().map(([x, y]) => `${x},${y}`).join(";");
  d.push({ name: "workstation_dark", fp: [2, 1], blocks: true, draw: (g, o) => F.darkWorkstation(g, o), props: { screens: scr } });
  // ---- Added for the 40x26 office (planned rooms and break room). Append only: gid 90 onwards. ----
  d.push(
    { name: "tv", fp: [2, 1], blocks: true, draw: (g, o) => F.tv(g, o, 0, 0) },
    { name: "game_console", fp: [2, 1], blocks: true, draw: (g, o) => F.console(g, o, 0, 0) },
    { name: "lava_lamp", fp: [1, 1], blocks: true, draw: (g, o) => F.lavaLamp(g, o, 0, 0) },
    // A seat entered from any side: no edges, and the crown is low enough that the sitter is never covered.
    { name: "bean_bag", fp: [1, 1], blocks: false, draw: (g, o) => F.beanBag(g, o, 0, 0), props: { seat: true } },
    { name: "arcade", fp: [1, 1], blocks: true, draw: (g, o) => F.arcade(g, o, 0, 0) },
  );
  // Wall signs per department: the ty = 0 wall ("x") and the tx = 0 wall ("y").
  for (const side of ["x", "y"] as const)
    for (const icon of ["flask", "magnifier", "compass"] as const)
      d.push({ name: `sign_${side}_${icon}`, fp: [1, 1], blocks: false, draw: (g, o) => F.sign(g, o, side, icon) });
  // Post signs for rooms with no drawn wall (a room in the middle of the floor cannot hang a wall sign).
  for (const icon of ["flask", "magnifier", "cup"] as const)
    d.push({ name: `sign_stand_${icon}`, fp: [1, 1], blocks: true, draw: (g, o) => F.signStand(g, o, icon) });
  // ---- Added for prompt-03: half walls replace the glass, and the pieces that face one way get the other visible plane.
  // Append only (gid 104 onwards): saved layouts store tiles by position. Glass stays defined for old layouts.
  for (const [color, ramp] of Object.entries(WALLS))
    for (const side of ["x", "y"] as const)
      d.push({ name: `half_wall_${side}_${color}`, fp: [1, 1], blocks: false, draw: (g, o) => F.halfWall(g, o, side, ramp), props: { edges: side === "x" ? "ne" : "nw" } });
  // The same front, facing +x instead of +y: bookshelves on a left wall, boards on a side wall.
  d.push(
    { name: "bookshelf_se", fp: [1, 1], blocks: true, swap: true, draw: (g, o) => F.bookshelf(g, o, 0, 0) },
    { name: "whiteboard_se", fp: [1, 2], blocks: true, swap: true, draw: (g, o) => F.board(g, o, 0, 0, "whiteboard") },
    { name: "diagram_board_se", fp: [1, 2], blocks: true, swap: true, draw: (g, o) => F.board(g, o, 0, 0, "diagram") },
  );
  // Armchairs in all four facings (prompt-03). Like the task chairs, they block no edges: an armchair that looks at its
  // own table would otherwise have only its table-side tile left, and could never be entered. The backrest is drawn
  // over the sitter's back, and the front part over their front, so the chair still reads as a solid piece.
  for (const f of ["ne", "nw", "sw", "se"] as const) {
    d.push({ name: `armchair_${f}`, fp: [1, 1], blocks: false, draw: (g, o) => F.armchair(g, o, f, "base", C.pot), props: { seat: true, front: `armchair_${f}_front` } });
    d.push({ name: `armchair_${f}_front`, fp: [1, 1], blocks: false, draw: (g, o) => F.armchair(g, o, f, "front", C.pot), props: { layer: "front" } });
  }
  // A sofa facing away has a backrest in front of each sitter, including the far half.
  const rearArms = { ne: { far: "nw", near: "se" }, nw: { far: "ne", near: "sw" } } as const;
  for (const f of ["ne", "nw"] as const) {
    for (const piece of ["far", "near"] as const) {
      const name = `sofa_${f}_${piece}`;
      d.push({ name, fp: [1, 1], blocks: false, draw: (g, o) => F.sofaPiece(g, o, f, piece, "base"), props: { seat: true, edges: `${F.BEHIND[f]},${rearArms[f][piece]}`, front: `${name}_front` } });
      d.push({ name: `${name}_front`, fp: [1, 1], blocks: false, draw: (g, o) => F.sofaPiece(g, o, f, piece, "front"), props: { layer: "front" } });
    }
  }
  return d;
}

/**
 * Tiles added after a milestone's own set. They are generated *after* every facing of the tiles above, so appending a
 * tile never moves an earlier gid: saved layouts store tiles by position, and `withFacings` adds the missing facings at
 * the end of the list it is given.
 */
function appended(): Def[] {
  return withFacings([
    // Added for the Central Operations Hub (milestone 9): the entrance moves to the front-centre edge, and doorFrame
    // only frames a tile's +x edge, so the same frame is drawn with the floor axes swapped for the +y edge.
    { name: "door_x_cream", fp: [1, 1], blocks: false, swap: true, draw: (g, o) => F.doorFrame(g, o, C.cream), props: { layer: "front" } },
  ]);
}

/** The twelve prompt-05 room props, in tile order; each also has `_se`, `_ne` and `_nw` views. */
export const PROMPT05_PROPS = ["card_catalog", "globe", "filing_cabinet", "credenza", "plan_cabinet", "model_table", "vending_machine", "standing_lamp", "printer", "device_rack", "bug_board", "waiting_bench"] as const;

/** Slab-edge variants of a floor: none, front-left (+y map edge), front-right (+x map edge), both. */
const EDGES = [["", false, false], ["_l", true, false], ["_r", false, true], ["_lr", true, true]] as const;

/**
 * prompt-05 tiles, appended after every earlier tile (gid 249 onwards) so no saved gid moves: the walkway, lane, slate and
 * lab floors; each department's back and half walls, as a closed piece that starts a run and a `join` piece that continues
 * one seamlessly (back walls start at a cream pilaster instead, and block their tile: the band in front of a tall wall is
 * its footing, not floor); the low front wall's join; and twelve room props. `withFacings` adds every asset's other three
 * views at the end of this group.
 */
function prompt05(): Def[] {
  const d: Def[] = [];
  const floors = { walk: [F.WALK, C.metal], walk_lane: [F.WALK_LANE, C.metal], walk_lane_mid: [F.WALK_LANE_MID, C.metal], slate: [F.SLATE, C.blueTile], lab: [F.LAB, C.device] } as const;
  for (const [kind, [pattern, ramp]] of Object.entries(floors))
    for (const [suffix, left, right] of EDGES) d.push({ name: `floor_${kind}${suffix}`, fp: [1, 1], blocks: false, outline: false, draw: (g, o) => F.floorTile(g, o, pattern, ramp, { left, right }) });
  for (const theme of F.BACK_THEMES) {
    for (const side of ["x", "y"] as const) {
      const wall = (opts: { window?: boolean; pilaster?: boolean }) => (g: Grid, o: Origin) => F.themedWall(g, o, side, theme, opts);
      d.push(
        { name: `wall_${side}_${theme}`, fp: [1, 1], blocks: true, join: side, draw: wall({}) },
        { name: `wall_${side}_${theme}_win`, fp: [1, 1], blocks: true, join: side, draw: wall({ window: true }) },
        { name: `wall_${side}_${theme}_edge`, fp: [1, 1], blocks: true, draw: wall({ pilaster: true }) },
      );
    }
    d.push({ name: `wall_corner_${theme}`, fp: [1, 1], blocks: true, draw: (g, o) => F.themedCorner(g, o, theme) });
  }
  for (const theme of F.HALF_THEMES)
    for (const side of ["x", "y"] as const) {
      const draw = (g: Grid, o: Origin) => F.themedHalfWall(g, o, side, theme);
      // A join variant runs its cap 1 unit past each joining end, so the union with the piece there is convex: no
      // cap-outline notch is left where the end piece's cap outline used to meet the run (prompt-16 follow-up 3).
      const joinExt = (o: Origin, behind: boolean, front: boolean) => {
        const high = F.faceMirrored(o, side);
        return { lo: (behind && !high) || (front && high) || undefined, hi: (behind && high) || (front && !high) || undefined };
      };
      const drawJoin = (behind: boolean, front: boolean) => (g: Grid, o: Origin) =>
        F.themedHalfWall(g, o, side, theme, joinExt(o, behind, front));
      const afterJoin = (behind: boolean, front: boolean) => (g: Grid, o: Origin) =>
        F.repaintHalfWallCap(g, o, side, joinExt(o, behind, front));
      const edges = side === "x" ? "ne" : "nw";
      d.push(
        { name: `half_wall_${side}_${theme}`, fp: [1, 1], blocks: false, draw, props: { edges } },
        { name: `half_wall_${side}_${theme}_join`, fp: [1, 1], blocks: false, join: side, draw: drawJoin(true, false), after: afterJoin(true, false), props: { edges } },
        { name: `half_wall_${side}_${theme}_joinf`, fp: [1, 1], blocks: false, join: side, joinEnds: "front", draw: drawJoin(false, true), after: afterJoin(false, true), props: { edges } },
        { name: `half_wall_${side}_${theme}_joinb`, fp: [1, 1], blocks: false, join: side, joinEnds: "both", draw: drawJoin(true, true), after: afterJoin(true, true), props: { edges } },
      );
    }
  for (const side of ["x", "y"] as const) d.push({ name: `front_wall_${side}_cream_join`, fp: [1, 1], blocks: false, join: side, draw: (g, o) => F.lowWall(g, o, side, C.cream), props: { layer: "front" } });
  d.push(
    { name: "card_catalog", fp: [1, 1], blocks: true, draw: F.cardCatalog },
    { name: "globe", fp: [1, 1], blocks: true, draw: F.globe },
    { name: "filing_cabinet", fp: [1, 1], blocks: true, draw: F.filingCabinet },
    { name: "credenza", fp: [2, 1], blocks: true, draw: F.credenza },
    { name: "plan_cabinet", fp: [2, 1], blocks: true, draw: F.planCabinet },
    { name: "model_table", fp: [1, 1], blocks: true, draw: F.modelTable },
    { name: "vending_machine", fp: [1, 1], blocks: true, draw: F.vendingMachine },
    { name: "standing_lamp", fp: [1, 1], blocks: true, draw: F.standingLamp },
    { name: "printer", fp: [1, 1], blocks: true, draw: F.printer },
    { name: "device_rack", fp: [1, 1], blocks: true, draw: F.deviceRack },
    { name: "bug_board", fp: [2, 1], blocks: true, draw: (g, o) => F.board(g, o, 0, 0, "kanban") },
    { name: "waiting_bench", fp: [2, 1], blocks: true, draw: F.waitingBench },
  );
  return withFacings(d);
}

/**
 * Each department's own PC desk (`workstation_<style>`), appended after the prompt-05 group so no earlier gid moves.
 * Every style keeps `darkWorkstation`'s two monitors where they were, so its screen offsets are the same.
 */
export const DESK_TILES = F.DESK_STYLES.map((style) => `workstation_${style}`);
function deskStyles(): Def[] {
  const scr = screenOffsets().map(([x, y]) => `${x},${y}`).join(";");
  return withFacings(F.DESK_STYLES.map((style): Def => ({ name: `workstation_${style}`, fp: [2, 1], blocks: true, draw: (g, o) => F.pcWorkstation(g, o, style), props: { screens: scr } })));
}

/**
 * Doors, appended after the desk styles: for each department a closed and an open door on a tile's back ("x") or left
 * ("y") edge, and the main entrance's glass double door with its open twin. `open` names the tile to show while someone
 * goes through; `door` is the side of the tile the door's wall is on, so the tile across it also opens the door.
 */
function doors(): Def[] {
  const d: Def[] = [];
  for (const theme of F.HALF_THEMES)
    for (const side of ["x", "y"] as const) {
      const name = `room_door_${side}_${theme}`;
      const door = side === "x" ? "ne" : "nw";
      d.push(
        { name, fp: [1, 1], blocks: false, draw: (g, o) => F.roomDoor(g, o, side, theme, false), props: { door, open: `${name}_open` } },
        { name: `${name}_open`, fp: [1, 1], blocks: false, draw: (g, o) => F.roomDoor(g, o, side, theme, true), props: { door } },
      );
    }
  d.push(
    { name: "entrance_door", fp: [1, 1], blocks: false, draw: (g, o) => F.entranceDoor(g, o, false), props: { layer: "front", door: "ne", open: "entrance_door_open" } },
    { name: "entrance_door_open", fp: [1, 1], blocks: false, draw: (g, o) => F.entranceDoor(g, o, true), props: { layer: "front", door: "ne" } },
  );
  return withFacings(d);
}

/** The 14 new half-wall and other-facing tiles of prompt-03, appended after the 40x26 office's 14 (gid 104 onwards). */
export type Prompt03Tile = "half_wall_x_cream" | "half_wall_y_cream" | "half_wall_x_blue" | "half_wall_y_blue" | "bookshelf_se" | "whiteboard_se" | "diagram_board_se";


/** Match the tiles that already use an axis or facing in their saved name. */
function assetFacing(name: string): [string, F.Facing] {
  const sofa = /^sofa_(sw|se|ne|nw)_(far|near)$/.exec(name);
  if (sofa) return [`sofa_${sofa[2]}`, sofa[1] as F.Facing];
  const faced = /^(.*)_(sw|se|ne|nw)$/.exec(name);
  if (faced) return [faced[1], faced[2] as F.Facing];
  const axis = /^(glass|wall|front_wall|half_wall|sign|room_door)_(x|y)(.*)$/.exec(name);
  if (axis) return [axis[1] + axis[3], axis[2] === "x" ? "sw" : "se"];
  return [name, name === "test_bench" || name.startsWith("door_") ? "se" : "sw"];
}

function withFacings(tiles: Def[]): Def[] {
  const byAsset = new Map<string, Map<F.Facing, Def>>();
  for (const tile of tiles) {
    if (tile.name.startsWith("floor_") || tile.name.endsWith("_front")) continue;
    const [asset, facing] = assetFacing(tile.name);
    tile.props = { ...tile.props, asset, facing };
    const facings = byAsset.get(asset) ?? new Map();
    facings.set(facing, tile);
    byAsset.set(asset, facings);
  }
  for (const [asset, facings] of byAsset) {
    const base = facings.get("sw") ?? facings.get("se")!;
    const start = FACINGS.indexOf(base.props!.facing as F.Facing);
    for (const [index, facing] of FACINGS.entries()) {
      if (facings.has(facing)) continue;
      const turn = ((index - start + 4) % 4) as Turn;
      const fp: Def["fp"] = turn % 2 ? [base.fp[1], base.fp[0]] : base.fp;
      const props: NonNullable<Def["props"]> = { ...base.props, facing };
      if (typeof props.edges === "string") {
        props.edges = props.edges.split(",").map((e) => FACINGS[(FACINGS.indexOf(e as F.Facing) + turn) % 4]).join(",");
      }
      // A door's side turns with the art, and its open state is the open asset's view in the same facing.
      if (typeof props.door === "string") props.door = FACINGS[(FACINGS.indexOf(props.door as F.Facing) + turn) % 4];
      if (typeof props.open === "string") props.open = `${assetFacing(props.open)[0]}_${facing}`;
      // Screen offsets are recomputed below for the new viewer-facing desks.
      delete props.screens;
      tiles.push({ ...base, name: `${asset}_${facing}`, fp, props, turn });
    }
  }
  return tiles;
}

function collection(): Def[] {
  const tiles: Def[] = [];
  type Floor = [keyof typeof C, (x: number, y: number) => number];
  // Return a shade (0 = light, 1 = body, 2 = shadow) in a repeating 16-unit cell.
  const floors: Record<string, Floor> = {
    herringbone_parquet: ["floorWood",(x,y)=>(Math.floor((x+y)/4)%2 ? x : y)%8<1 ? 2 : (Math.floor((x+y)/4)%2)],
    cork: ["deskWood",(x,y)=>(x*5+y*3+x*y)%13<2 ? 2 : 1],
    terrazzo: ["paper",(x,y)=>(x*7+y*3+x*y)%17<3 ? 2 : (x+3*y)%7===0 ? 1 : 0],
    checkerboard: ["blueTile",(x,y)=>(Math.floor(x/8)+Math.floor(y/8))%2*2],
    running_bond_brick: ["pot",(x,y)=>y%4===0 || (x+4*Math.floor(y/4))%8===0 ? 2 : 1],
    penny_tile: ["fabric",(x,y)=>(x%4-1.5)**2+(y%4-1.5)**2>3 ? 2 : 0],
    ribbed_rubber: ["device",(x)=>x%4===0 ? 0 : x%4===1 ? 2 : 1],
    crosshatch_carpet: ["carpet",(x,y)=>x%4===0 ? 2 : y%4===0 ? 0 : 1],
    basketweave_wood: ["deskWood",(x,y)=>((x>>3)^(y>>3) ? x : y)%4===0 ? 2 : (x>>3)^(y>>3)],
    diamond_plate: ["metal",(x,y)=>((x+y)%8===0 && x%8<4 || (x-y+16)%8===0 && x%8>=4) ? 0 : 1],
  };
  for (const [id,[ink,shade]] of Object.entries(floors))
    for (const [suffix,left,right] of EDGES) {
      const ramp = C[ink];
      tiles.push({name: `floor_${id}${suffix}`, fp:[1,1], blocks:false, outline:false,
        props:suffix ? {} : {material:id}, draw:(g,o)=>F.floorTile(g,o,(x,y)=>[ramp.light,ramp.base,ramp.shadow][shade(Math.floor(x),Math.floor(y))],ramp,{left,right})});
    }
  return [
    ...tiles,
    ...collectionWallTiles(Object.keys(F.collectionWalls) as (keyof typeof F.collectionWalls)[]),
    ...collectionObjectTiles({ seating: seats, furniture, decor, equipment }),
  ];
}

function collectionWallTiles(themes: (keyof typeof F.collectionWalls | keyof typeof F.expansionWalls)[]): Def[] {
  const tiles: Def[] = [];
  for (const theme of themes) {
    for (const kind of ["plain","win","edge","corner"] as const) {
      for (const [index,facing] of FACINGS.entries()) {
        const side = index%2 ? "y" : "x";
        tiles.push({name:`wall_${theme}_${kind}_${facing}`,fp:[1,1],blocks:true,
          turn:(kind==="corner" ? index : index>=2 ? 2 : 0) as Turn,
          join: kind==="plain" || kind==="win" ? side : undefined,
          props:{theme, piece:kind, facing, asset:`wall_${theme}_${kind}`},
          draw:(g,o)=>kind==="corner" ? F.themedCorner(g,o,theme) : F.themedWall(g,o,side,theme,{window:kind==="win",pilaster:kind==="edge"})});
      }
    }
  }
  return tiles;
}

function collectionObjectTiles(modelsByCategory: Record<string, Record<string, Part[]>>): Def[] {
  const tiles: Def[] = [];
  for (const [category, models] of Object.entries(modelsByCategory)) {
    for (const [asset,parts] of Object.entries(models)) for (const [index,facing] of FACINGS.entries()) {
      const seat = category==="seating";
      const name = `${asset}_${facing}`;
      const nearArm = index===0 || index===3 ? "right" : "left";
      const overlay = parts.filter(part => (index >= 2 && part.back) || part.arm === nearArm);
      tiles.push({name, fp:[1,1], blocks:!seat, turn:index as Turn,
        props:{asset, facing, category, ...(seat ? {seat:true} : {}), ...(overlay.length ? {front:name+"_front"} : {})},
        draw:(g,o)=>drawModel(g,o,parts)});
      // The front copies the base model's own pixels inside the overlay silhouette, so it is an exact pixel subset of
      // the base (no new outline: the base already has it).
      if (overlay.length) tiles.push({name:name+"_front",fp:[1,1],blocks:false,turn:index as Turn,outline:false,
        props:{layer:"front",seatOwner:asset,facing},draw:(g,o)=>{
          const full = new Grid(g.width, g.height);
          drawModel(full, o, parts);
          const over = new Grid(g.width, g.height);
          drawModel(over, o, overlay);
          for (let i = 0; i < g.px.length; i++) if (over.px[i] !== -1) g.px[i] = full.px[i];
        }});
    }
  }
  return tiles;
}

export const expansionModels = {
  seating: expansionSeats, furniture: expansionFurniture, decor: expansionDecor, equipment: expansionEquipment,
};

export const wallFloorPairs = {
  glazed_brick: ["glazed_mosaic", "window"],
  bullnose_ceramic: ["hex_ceramic", "window"],
  square_porcelain: ["octagon_and_dot", "panel"],
  frosted_glass_block: ["brushed_concrete", "glass"],
  scalloped_tile: ["scallop_tile", "window"],
  sandstone_ashlar: ["honed_limestone", "panel"],
  rusticated_limestone: ["irregular_flagstone", "panel"],
  tadelakt_plaster: ["saltillo_tile", "panel"],
  raked_render: ["steel_mesh_grating", "window"],
  exposed_aggregate: ["basalt_pavers", "panel"],
  beadboard: ["whitewashed_pine", "panel"],
  shiplap: ["bamboo_strips", "panel"],
  coffered_oak: ["walnut_inlay", "panel"],
  plywood_seams: ["end_grain_wood", "window"],
  pegboard: ["chevron_oak", "panel"],
  felt_strips: ["loop_pile_carpet", "panel"],
  woven_cane: ["woven_sisal", "window"],
  framed_linen: ["patchwork_carpet", "panel"],
  pinstripe_wallpaper: ["pinstripe_carpet", "window"],
  botanical_wallpaper: ["tatami_panels", "window"],
  riveted_steel: ["raised_access_panels", "panel"],
  translucent_ribs: ["esd_vinyl", "glass"],
  enamel_panels: ["marble_veins", "glass"],
  wire_mesh_panels: ["hazard_stripe_tile", "window"],
  acoustic_foam: ["studded_rubber", "window"],
} satisfies Record<keyof typeof F.expansionWalls, [keyof typeof expansionFloors, F.DoorStyle]>;

function pairedFloor(theme: F.PartitionTheme, turn: number) {
  const pair = wallFloorPairs[theme as keyof typeof wallFloorPairs];
  return pair && floorPattern(expansionFloors[pair[0]].sample, (4 - turn) % 4);
}

function lowWallProps(theme: F.PartitionTheme, kind: "partition" | "corner" | "door"): NonNullable<Def["props"]> {
  const pair = wallFloorPairs[theme as keyof typeof wallFloorPairs];
  if (!pair) return {};
  const family = { partition: "half_wall", corner: "half_wall_corner", door: "door" }[kind];
  return { category: "walls", family, wallTheme: theme, matchingFloor: "floor_" + pair[0], wallFitting: kind, lowWall: true };
}

function lowWallTiles(themes: (keyof typeof wallFloorPairs)[]): Def[] {
  const tiles: Def[] = [];
  for (const theme of themes) {
    const [material, style] = wallFloorPairs[theme];
    for (const [index, facing] of FACINGS.entries()) {
      const side = index % 2 ? "y" : "x";
      const turn = index < 2 ? 0 : 2;
      const floor = floorPattern(expansionFloors[material].sample, turn);
      const edges = ["ne", "nw", "sw", "se"][index];
      const partition = `half_wall_${theme}`;
      const door = `room_door_${theme}`;
      const open = `${door}_open_${facing}`;
      const draw = (g: Grid, o: Origin) => F.themedHalfWall(g, o, side, theme, {}, floor);
      // A join variant runs its cap 1 unit past each joining end: the union there is convex, and no cap-outline notch
      // is left where an end piece's cap used to meet the run.
      const joinExt = (o: Origin, behind: boolean, front: boolean) => {
        const high = F.faceMirrored(o, side);
        return { lo: (behind && !high) || (front && high) || undefined, hi: (behind && high) || (front && !high) || undefined };
      };
      const drawJoin = (behind: boolean, front: boolean) => (g: Grid, o: Origin) =>
        F.themedHalfWall(g, o, side, theme, joinExt(o, behind, front), floor);
      const afterJoin = (behind: boolean, front: boolean) => (g: Grid, o: Origin) =>
        F.repaintHalfWallCap(g, o, side, joinExt(o, behind, front));
      tiles.push(
        { name: `${partition}_${facing}`, fp: [1, 1], blocks: false, turn, draw,
          props: { ...lowWallProps(theme, "partition"), asset: partition, facing, edges } },
        { name: `${partition}_join_${facing}`, fp: [1, 1], blocks: false, turn, draw: drawJoin(true, false), after: afterJoin(true, false), join: side,
          props: { asset: partition + "_join", facing, edges } },
        { name: `${partition}_joinf_${facing}`, fp: [1, 1], blocks: false, turn, draw: drawJoin(false, true), after: afterJoin(false, true), join: side, joinEnds: "front",
          props: { asset: partition + "_joinf", facing, edges } },
        { name: `${partition}_joinb_${facing}`, fp: [1, 1], blocks: false, turn, draw: drawJoin(true, true), after: afterJoin(true, true), join: side, joinEnds: "both",
          props: { asset: partition + "_joinb", facing, edges } },
        { name: `${door}_${facing}`, fp: [1, 1], blocks: false, turn,
          draw: (g, o) => F.roomDoor(g, o, side, theme, false, { floor, style }),
          props: { ...lowWallProps(theme, "door"), asset: door, facing, door: edges, open } },
        { name: open, fp: [1, 1], blocks: false, turn,
          draw: (g, o) => F.roomDoor(g, o, side, theme, true, { floor, style }),
          props: { asset: door + "_open", facing, door: edges } },
      );
    }
  }
  return tiles;
}

function wallFittingTiles(themes: (keyof typeof wallFloorPairs)[]): Def[] {
  const tiles: Def[] = [];
  for (const theme of themes) {
    const [material, style] = wallFloorPairs[theme];
    for (const [index, facing] of FACINGS.entries()) {
      const doorAsset = `wall_door_${theme}`;
      const cornerAsset = `wall_corner_${theme}`;
      const closed = `${doorAsset}_${facing}`;
      const open = `${doorAsset}_open_${facing}`;
      const door = ["ne", "nw", "sw", "se"][index];
      const edges = ["ne,nw", "nw,sw", "sw,se", "se,ne"][index];
      const turn = index as Turn;
      // Undo the fitting's turn when sampling its threshold so it lines up with the painted floor.
      const pattern = floorPattern(expansionFloors[material].sample, (4 - turn) % 4);
      const match = { category: "walls", wallTheme: theme, matchingFloor: "floor_" + material, facing };
      tiles.push(
        { name: closed, fp: [1, 1], blocks: false, turn,
          props: { ...match, asset: doorAsset, wallFitting: "door", door, open },
          draw: (g, o) => F.matchingDoor(g, o, theme, pattern, style, false) },
        { name: open, fp: [1, 1], blocks: false, turn,
          props: { asset: doorAsset + "_open", facing, door },
          draw: (g, o) => F.matchingDoor(g, o, theme, pattern, style, true) },
        { name: `${cornerAsset}_${facing}`, fp: [1, 1], blocks: false, turn,
          props: { ...match, asset: cornerAsset, wallFitting: "corner", edges },
          draw: (g, o) => F.matchingCorner(g, o, theme, pattern) },
      );
    }
  }
  return tiles;
}

function expansionFloorDefs(id: keyof typeof expansionFloors, turn: Turn): Def[] {
  const { ramp, sample } = expansionFloors[id];
  const pattern = floorPattern(sample, turn);
  const name = "floor_" + id + (turn === 0 ? "" : "_" + FACINGS[turn]);
  return EDGES.map(([suffix, left, right]) => ({
    name: name + suffix, fp: [1, 1], blocks: false, outline: false,
    props: turn === 0 && !suffix ? { material: id } : undefined,
    draw: (g, o) => F.floorTile(g, o, pattern, ramp, { left, right }),
  }));
}

export function expansionFloorTiles(id: keyof typeof expansionFloors, turn: Turn): TileSpec[] {
  return expansionFloorDefs(id, turn).map(renderTile);
}

/**
 * A corner piece per department half wall, one tile per facing. The sw view has its arms on the tile's back and left
 * edges, running on to +x and +y; each turn moves them. An arm that runs on toward -x or -y meets a piece drawn before
 * the corner, so that piece is the corner's ghost and the outline between them goes. An arm toward +x or +y is covered
 * by the next piece's `_join` twin (src/sandbox/resolve.ts picks it).
 * shortcut: a lone corner's -x/-y arm end has no outline; add per-neighbour variants if lone corners look wrong.
 */
type CornerMask = ("x" | "y")[];

/** Per turn, the local arms whose ends point toward world -x/-y: the pieces drawn before the corner join them. */
const CORNER_BEHIND: Record<Turn, CornerMask> = { 0: [], 1: ["x"], 2: ["x", "y"], 3: ["y"] };
/** Per turn, the other local arms: the pieces ahead, which the corner's join variants ghost. */
const CORNER_FORWARD: Record<Turn, CornerMask> = { 0: ["x", "y"], 1: ["y"], 2: [], 3: ["x"] };

/** Ghosts the half-wall pieces a corner's arms run into, as a plain straight run in the same theme. */
function cornerGhost(turn: Turn, theme: F.PartitionTheme, floor: ReturnType<typeof pairedFloor>, extra: CornerMask) {
  return (g: Grid, o: Origin): void => {
    for (const arm of [...CORNER_BEHIND[turn], ...extra]) {
      F.themedHalfWall(g, shifted(o, arm === "x" ? TILE : 0, arm === "y" ? TILE : 0), arm, theme, {}, floor);
    }
  };
}

/**
 * One corner join variant: its joined arm ends run their cap one unit into the wall they meet and lose the end outline
 * there, and the caps are repainted after outlining. A variant is derived art, never a panel asset: its props keep only
 * what a saved office reads (asset, facing, edges), so the catalog does not list it as a placeable piece.
 */
function cornerJoinDef(
  theme: F.PartitionTheme, facing: F.Facing, turn: Turn, floor: ReturnType<typeof pairedFloor>,
  extra: CornerMask, edges: string,
): Def {
  const base = `half_wall_corner_${theme}`;
  const ext = { x: extra.includes("x"), y: extra.includes("y") };
  return {
    name: `${base}_join${extra.join("")}_${facing}`, fp: [1, 1], blocks: false, turn,
    props: { asset: `${base}_join${extra.join("")}`, facing, edges },
    draw: (g, o) => F.themedHalfCorner(g, o, theme, floor, ext),
    ghost: cornerGhost(turn, theme, floor, extra),
    after: (g, o) => F.repaintHalfCornerCaps(g, o, ext),
  };
}

function halfCorners(themes: readonly F.PartitionTheme[] = F.HALF_THEMES): Def[] {
  return themes.flatMap((theme) =>
    FACINGS.flatMap((facing, turn): Def[] => {
      const floor = pairedFloor(theme, turn);
      const base = `half_wall_corner_${theme}`;
      const props = { ...lowWallProps(theme, "corner"), asset: base, facing, edges: ["ne,nw", "nw,sw", "sw,se", "se,ne"][turn] };
      const baseDef: Def = {
        name: `${base}_${facing}`, fp: [1, 1], blocks: false, turn: turn as Turn, props,
        draw: (g, o) => F.themedHalfCorner(g, o, theme, floor),
        ghost: cornerGhost(turn as Turn, theme, floor, []),
      };
      // Variants with forward-arm masks keep their historical ids and order; the rest are appended by halfCornerExtras.
      const arms = CORNER_FORWARD[turn as Turn];
      const masks: CornerMask[] = arms.length === 2 ? [[arms[0]], [arms[1]], arms] : arms.length === 1 ? [arms] : [];
      return [baseDef, ...masks.map((extra) => cornerJoinDef(theme, facing, turn as Turn, floor, extra, props.edges))];
    }),
  );
}

/**
 * Corner join variants for the arm masks that have no historical tile (behind-arm joins and the ne facing). Appended
 * after every existing tile, so no saved id moves; resolve picks them by the arms a wall actually covers.
 */
function halfCornerExtras(themes: readonly F.PartitionTheme[] = F.HALF_THEMES): Def[] {
  return themes.flatMap((theme) =>
    FACINGS.flatMap((facing, turn): Def[] => {
      const floor = pairedFloor(theme, turn);
      const edges = ["ne,nw", "nw,sw", "sw,se", "se,ne"][turn];
      const arms = CORNER_FORWARD[turn as Turn];
      const historical = new Set(
        (arms.length === 2 ? [[arms[0]], [arms[1]], arms] : arms.length === 1 ? [arms] : []).map((extra) => extra.join("")),
      );
      const all: CornerMask[] = [["x"], ["y"], ["x", "y"]];
      return all.filter((extra) => !historical.has(extra.join("")))
        .map((extra) => cornerJoinDef(theme, facing, turn as Turn, floor, extra, edges));
    }),
  );
}

/**
 * End pieces for department half walls on a back ("x", facing sw) or left ("y", facing se) edge, where a crossing half
 * wall of the same theme meets an end from the next cell. The name's code is low end + high end along the wall:
 * low n (open), j (continues a run, like `_join`) or c (a crossing piece one cell back across the wall);
 * high n (open), v (a crossing piece one cell on and one back: the outer corner) or s (a crossing piece one cell on).
 * Each end that meets a crossing piece runs its cap one unit further; every neighbour is the ghost, so no outline
 * crosses a joint whichever tile is drawn first. nn and jn are the plain piece and `_join`, so they are not repeated.
 * src/sandbox/resolve.ts picks the code.
 */
function halfWallEnds(themes: readonly F.PartitionTheme[] = F.HALF_THEMES): Def[] {
  const out: Def[] = [];
  for (const theme of themes)
    for (const side of ["x", "y"] as const) {
      const other = side === "x" ? "y" : "x";
      const floor = pairedFloor(theme, 0);
      // A cell offset along the wall (a) and across it (b) as a world shift.
      const at = (o: Origin, a: number, b: number) => (side === "x" ? shifted(o, a * TILE, b * TILE) : shifted(o, b * TILE, a * TILE));
      for (const lo of ["n", "j", "c"] as const)
        for (const hi of ["n", "v", "s"] as const) {
          if (hi === "n" && lo !== "c") continue;
          const ext = { lo: lo === "c", hi: hi !== "n" };
          out.push({
            name: `half_wall_${theme}_end_${lo}${hi}_${side === "x" ? "sw" : "se"}`, fp: [1, 1], blocks: false,
            props: { asset: `half_wall_${theme}_end_${lo}${hi}`, facing: side === "x" ? "sw" : "se", edges: side === "x" ? "ne" : "nw" },
            draw: (g, o) => F.themedHalfWall(g, o, side, theme, ext, floor),
            ghost: (g, o) => {
              if (lo === "j") F.themedHalfWall(g, at(o, -1, 0), side, theme, {}, floor);
              if (lo === "c") F.themedHalfWall(g, at(o, 0, -1), other, theme, { hi: true }, floor);
              if (hi === "v") F.themedHalfWall(g, at(o, 1, -1), other, theme, { hi: true }, floor);
              if (hi === "s") F.themedHalfWall(g, at(o, 1, 0), other, theme, { lo: true }, floor);
            },
          });
        }
    }
  return out;
}

function renderTile(t: Def): TileSpec {
  const r = render(t.fp[0], t.fp[1], t.draw, t.outline ?? true, t.swap, t.turn, t.join, t.ghost, t.joinEnds, t.after);
  const props: NonNullable<Def["props"]> = { blocks: t.blocks, ax: String(r.ax), ay: String(r.ay), ...t.props };
  const desk = /^workstation_[a-z]+_se$/.test(t.name);
  const monitors = desk ? WORKSTATION_MONITORS_DESC : t.name === "test_bench_sw" ? TEST_BENCH_MONITORS : null;
  // The quarter turn reverses the monitor order along the new footprint's long axis.
  if (monitors) props.screens = offsetsFor(t.fp, t.draw, monitors, r.origin).reverse().map(([x, y]) => `${x},${y}`).join(";");
  return { name: t.name, grid: r.grid, footprint: t.fp, props };
}

export function officeTiles(): TileSpec[] {
  const floorIds = Object.keys(expansionFloors) as (keyof typeof expansionFloors)[];
  const wallIds = Object.keys(F.expansionWalls) as (keyof typeof F.expansionWalls)[];
  // Append collection tiles after all existing definitions. Saved offices refer to these IDs.
  const tiles = [
    ...withFacings(defs()), ...appended(), ...prompt05(), ...deskStyles(), ...doors(), ...collection(), ...halfCorners(), ...halfWallEnds(),
    ...floorIds.flatMap((id) => expansionFloorDefs(id, 0)),
    ...collectionWallTiles(wallIds),
    ...collectionObjectTiles(expansionModels),
    ...wallFittingTiles(wallIds),
    ...lowWallTiles(wallIds),
    ...halfCorners(wallIds),
    ...halfWallEnds(wallIds),
  ].map(renderTile);
  // The chair fronts are the last of the tiles that existed before; newer tiles follow them.
  for (const facing of ["ne", "nw"] as const) tiles.push(chairFrontTile(tiles, facing));
  // Corner join variants for arm masks that had no tile before: appended last, so no saved id moves.
  tiles.push(...halfCornerExtras().map(renderTile), ...halfCornerExtras(wallIds).map(renderTile));
  return appendOnly(tiles);
}

/**
 * A chair's front tile: the base tile's own pixels for the whole backrest (z 7 to 16, with its top face). An empty
 * chair looks exactly as before (the pixels equal the base's), while a sitter is drawn behind that band. Only NE and
 * NW have the backrest between the sitter and the viewer. Copied from the rendered base tile, so there is no new
 * outline at the cut.
 */
function chairFrontTile(tiles: TileSpec[], facing: "ne" | "nw"): TileSpec {
  const base = tiles.find((t) => t.name === `chair_${facing}`)!;
  const ax = Number(base.props!.ax);
  const ay = Number(base.props!.ay);
  // render()'s scratch origin for a 1x1 tile, and the crop offset that anchor implies: grid (i, j) was scratch (i + x0, j + y0).
  const o: Origin = { ox: SCRATCH / 2, oy: SCRATCH * 0.75 - TILE };
  const x0 = SCRATCH / 2 - ax;
  const y0 = SCRATCH * 0.75 - ay;
  // The backrest box as chair() draws it, and the full band it puts in the front layer (z 7 to 16).
  const b = facing === "ne" ? { x: 4, y: 11, w: 8, d: 2 } : { x: 11, y: 4, w: 2, d: 8 };
  const z = [7, 16] as const;
  const at = (x: number, y: number, h: number): [number, number] => {
    const [sx, sy] = toScreen(o, x, y, h);
    return [sx - x0, sy - y0];
  };
  const mask = new Grid(base.grid.width, base.grid.height);
  mask.poly([at(b.x, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x, b.y + b.d, z[1])], 1);
  mask.poly([at(b.x + b.w, b.y, z[0]), at(b.x + b.w, b.y + b.d, z[0]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x + b.w, b.y, z[1])], 1);
  mask.poly([at(b.x, b.y, z[1]), at(b.x + b.w, b.y, z[1]), at(b.x + b.w, b.y + b.d, z[1]), at(b.x, b.y + b.d, z[1])], 1);
  const grid = new Grid(base.grid.width, base.grid.height);
  for (let j = 0; j < grid.height; j++)
    for (let i = 0; i < grid.width; i++)
      if (mask.get(i, j) !== -1) grid.px[j * grid.width + i] = base.grid.get(i, j);
  return {
    name: `chair_${facing}_front`, grid, footprint: base.footprint,
    props: { blocks: false, ax: String(ax), ay: String(ay), layer: "front", seatOwner: "chair", facing },
  };
}
