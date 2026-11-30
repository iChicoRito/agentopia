// Art build: `npm run art -- [command]`. Defaults to sample and assets.
import { mkdirSync, writeFileSync } from "node:fs";
import process from "node:process";
import { sheet } from "./aseprite.ts";
import { CODEX } from "./character-codex.ts";
import { DEEPSEEK } from "./character-deepseek.ts";
import { GEMINI } from "./character-gemini.ts";
import { ROBOT } from "./character-robot.ts";
import { CFRAME, characterFrames, characterGrid, characterMeta, FACINGS, type Design } from "./characters.ts";
import { cursorArt } from "./cursors.ts";
import { effectFrames, popFrames, smokeFrames } from "./effects.ts";
import { BACK_THEMES, chair, desk, HALF_THEMES, layer, monitor, woodFloor, type WallTheme } from "./furniture.ts";
import { Grid } from "./grid.ts";
import { appIco, appIcon, type IconImage } from "./icon.ts";
import { indicatorFrames } from "./indicators.ts";
import { toScreen, type Origin } from "./iso.ts";
import { FRAME, mascotFrames, mascotGrid } from "./mascot.ts";
import { defaultSpec } from "./default.ts";
import { officeSpec } from "./office.ts";
import { officeSheetLayout, renderOfficeSheets } from "./office-sheets.ts";
import { AGENT_RAMPS, C, outlineOf, PALETTE } from "./palette.ts";
import { encodePng } from "./png.ts";
import { referenceRobotSheets } from "./reference-robots.ts";
import { officeMap, tileset, type TileSpec } from "./tiled.ts";
import { screenFrames } from "./screens.ts";
import { stage, type StageAgent } from "./stage.ts";
import { DESK_TILES, officeTiles, PROMPT05_PROPS } from "./tiles.ts";

const ROOT = new URL("../../", import.meta.url);

function write(rel: string, data: Uint8Array | string): void {
  const url = new URL(rel, ROOT);
  mkdirSync(new URL(".", url), { recursive: true });
  writeFileSync(url, data);
  console.log(`wrote ${rel}`);
}
const writePng = (rel: string, g: Grid) => write(rel, encodePng(g.width, g.height, g.toRgba()));
const writeIcon = (rel: string, img: IconImage) => write(rel, encodePng(img.width, img.height, img.rgba));
const json = (v: unknown) => JSON.stringify(v, null, 1) + "\n";

/** Puts a sprite so its feet (bottom center of the drawn pixels) stand on world point (wx, wy). */
function standAt(scene: Grid, o: Origin, sprite: Grid, wx: number, wy: number): void {
  let bottom = 0;
  for (let y = 0; y < sprite.height; y++) for (let x = 0; x < sprite.width; x++) if (sprite.get(x, y) >= 0) bottom = y;
  const [sx, sy] = toScreen(o, wx, wy);
  scene.blit(sprite, Math.round(sx - sprite.width / 2), Math.round(sy - bottom));
}

function sample(): void {
  const scene = new Grid(160, 116);
  scene.rect(0, 0, scene.width, scene.height, C.void.base);
  const o: Origin = { ox: 80, oy: 40 };
  layer(scene, outlineOf, (g) => woodFloor(g, o, 4, 4));
  layer(scene, outlineOf, (g) => desk(g, o, 14, 0));
  layer(scene, outlineOf, (g) => {
    monitor(g, o, 17, 4, 13);
    monitor(g, o, 30, 4, 13);
  });
  layer(scene, outlineOf, (g) => chair(g, o, 24, 18));
  standAt(scene, o, mascotGrid(AGENT_RAMPS[0]), 54, 10);
  standAt(scene, o, mascotGrid(AGENT_RAMPS[1]), 18, 46);
  writePng("docs/art/style-sample.png", scene);
  writePng("docs/art/style-sample@4x.png", scene.scale(4));
}

/** Staged render of the office: every character at work, in a meeting, reading, resting, walking and arriving. */
function preview(tiles: TileSpec[], spec: ReturnType<typeof officeSpec>): Grid {
  const agents: StageAgent[] = [
    // Engineering: coders at the first desk row, in the oak and the white team pods.
    { who: "claude", x: 12.5, y: 15.5, facing: "ne", pose: { armL: 1 }, screen: "code" },
    { who: ROBOT, x: 19.5, y: 15.5, facing: "ne", ramp: 2, screen: "terminal" },
    // Rear band: Planning, Conference, a reader at a Library desk and the Architecture Lab.
    { who: GEMINI, x: 7.5, y: 2.5, facing: "sw" },
    { who: CODEX, x: 15.5, y: 2.5, facing: "sw", icon: "bubble_talk" },
    { who: DEEPSEEK, x: 2.5, y: 5.5, facing: "ne" },
    { who: "claude", x: 29.5, y: 4.5, facing: "ne" },
    // Front band: QA & Testing and Review, each at the first of its desks, facing north-east.
    { who: ROBOT, x: 32.5, y: 17.5, facing: "ne", ramp: 6, screen: "tests" },
    { who: "claude", x: 35.5, y: 17.5, facing: "ne", screen: "diff" },
    // Lounge and Break: two resting on the L-sofa, one in the reading armchair and one on a bean bag.
    { who: DEEPSEEK, x: 2.5, y: 14.5, facing: "sw", pose: { eyes: "closed" } },
    { who: ROBOT, x: 3.5, y: 14.5, facing: "sw", ramp: 4, pose: { eyes: "closed" } },
    { who: CODEX, x: 1.5, y: 18.5, facing: "se", pose: { eyes: "closed" } },
    { who: GEMINI, x: 7.5, y: 17.5, facing: "ne" },
    // Reception: the arrival on the door point (the entrance door stands open for it), two agents crossing the corridor,
    // and one going through Engineering's door, which opens for it while the others stay shut.
    { who: ROBOT, x: 20.5, y: 24.5, facing: "ne", ramp: 10, icon: "bubble_talk" },
    { who: GEMINI, x: 20.5, y: 13.5, facing: "sw", pose: { lift: [0, 1, 0, 1] } },
    { who: "claude", x: 17.5, y: 11.5, facing: "ne", pose: { lift: [1, 0, 1, 0] } },
    { who: ROBOT, x: 21.5, y: 11.5, facing: "ne", ramp: 9, pose: { lift: [0, 1, 0, 1] } },
  ];
  return stage(tiles, spec, agents);
}

/** The Default office (prompt-07): its map, and a staged preview with someone in every department. */
function defaultOffice(tiles: TileSpec[] = officeTiles()): void {
  const spec = defaultSpec(tiles);
  write("src/assets/office/default.tmj", json(officeMap(spec)));
  const agents: StageAgent[] = [
    { who: "claude", x: 11.5, y: 3.5, facing: "ne", pose: { armL: 1 }, screen: "code" },
    { who: ROBOT, x: 15.5, y: 5.5, facing: "ne", ramp: 2, screen: "terminal" },
    { who: GEMINI, x: 4.5, y: 16.5, facing: "sw" },
    { who: CODEX, x: 4.5, y: 11.5, facing: "sw", icon: "bubble_talk" },
    { who: DEEPSEEK, x: 3.5, y: 4.5, facing: "ne" },
    { who: "claude", x: 11.5, y: 18.5, facing: "ne" },
    { who: ROBOT, x: 11.5, y: 13.5, facing: "ne", ramp: 6, screen: "tests" },
    { who: "claude", x: 16.5, y: 13.5, facing: "ne", screen: "diff" },
    { who: DEEPSEEK, x: 2.5, y: 5.5, facing: "sw", pose: { eyes: "closed" } },
    { who: GEMINI, x: 6.5, y: 6.5, facing: "sw" },
    { who: ROBOT, x: 17.5, y: 19.5, facing: "ne", ramp: 10, icon: "bubble_talk" },
    { who: CODEX, x: 9.5, y: 12.5, facing: "ne", pose: { lift: [1, 0, 1, 0] } },
  ];
  writePng("docs/art/default-preview@2x.png", stage(tiles, spec, agents).scale(2));
}

/** A W x H crop of the real map from (X, Y): floor and every piece inside it come straight from the map spec, so a close-up always matches the app. */
function crop(tiles: TileSpec[], spec: ReturnType<typeof officeSpec>, [X, Y, W, H]: [number, number, number, number], agents: StageAgent[]): Grid {
  const floor = Array.from({ length: W * H }, (_, i) => spec.floor[(Y + Math.floor(i / W)) * spec.width + X + (i % W)]);
  const furniture = spec.furniture
    .filter((f) => f.tx >= X && f.ty >= Y && f.tx + f.w <= X + W && f.ty + f.h <= Y + H)
    .map((f) => ({ ...f, tx: f.tx - X, ty: f.ty - Y }));
  return stage(tiles, { width: W, height: H, floor, walls: new Array<number>(W * H).fill(0), furniture }, agents);
}

/**
 * Close-up of the central corridor: the 14x8 crop from (13,8). Row 1 is the rear half wall, rows 1-4 the corridor with
 * its dashed centre lane (map row 11), row 5 the front half wall and rows 5-7 the top of Engineering. Nothing stands in
 * the corridor: the navy platform and its furniture were removed at the user's request.
 */
function corridor(tiles: TileSpec[], spec: ReturnType<typeof officeSpec>): Grid {
  // Three agents crossing the corridor, kept on rows 2-3: the front half wall (row 5) would partly hide anyone level with it.
  return crop(tiles, spec, [13, 8, 14, 8], [
    { who: "claude", x: 5.5, y: 2.5, facing: "sw" },
    { who: ROBOT, x: 8.5, y: 3.5, facing: "se", ramp: 2 },
    { who: GEMINI, x: 10.5, y: 2.5, facing: "ne", pose: { lift: [1, 0, 1, 0] } },
  ]);
}

/**
 * Close-up of Reception at the front-centre door: the 19x6 crop from (11,20), so the bottom of Engineering, its wall,
 * the lobby with its side doors and the ends of both walkways show. One agent arrives at the door point, facing the
 * desk, while another heads for the side door.
 */
function reception(tiles: TileSpec[], spec: ReturnType<typeof officeSpec>): Grid {
  return crop(tiles, spec, [11, 20, 19, 6], [
    { who: CODEX, x: 9.5, y: 4.5, facing: "ne", icon: "bubble_talk" },
    { who: ROBOT, x: 3.5, y: 3.5, facing: "nw", ramp: 10, pose: { lift: [1, 0, 1, 0] } },
  ]);
}

/** The sheets the app loads besides the Claude mascot; the robot is drawn in agent ramp 0 and swapped per agent. */
const CHARACTERS: Record<string, Design> = { codex: CODEX, deepseek: DEEPSEEK, gemini: GEMINI, robot: ROBOT };

/** Every character (Claude first, for scale) in its 4 facings, then the first frames of a few animations facing south-west. */
function contactSheet(): Grid {
  const anims = ["walk", "coding", "executing", "reading", "planning", "resting", "permission", "completed"];
  const cols = 4 + anims.length * 2;
  const g = new Grid(cols * CFRAME.w + 8, (Object.keys(CHARACTERS).length + 1) * CFRAME.h + 8);
  g.rect(0, 0, g.width, g.height, C.void.base);
  const cell = (col: number, row: number, frame: Grid, ax: number, ay: number) => g.blit(frame, 4 + col * CFRAME.w + (CFRAME.ax - ax), 4 + row * CFRAME.h + (CFRAME.ay - ay));
  const claude = mascotFrames(AGENT_RAMPS[0]);
  const claudeTag = (tag: string, i: number) => claude.frames.find((f) => f.name === `${tag}_${i}`)!.grid;
  const mirror = (src: Grid) => { const m = new Grid(src.width, src.height); m.blit(src, 0, 0, true); return m; };
  [claudeTag("idle_front", 0), mirror(claudeTag("idle_front", 0)), claudeTag("idle_back", 0), mirror(claudeTag("idle_back", 0))].forEach((f, i) => cell(i, 0, f, FRAME.ax, FRAME.ay));
  anims.forEach((a, k) => [0, 1].forEach((i) => cell(4 + k * 2 + i, 0, claudeTag(a === "walk" ? "walk_front" : `${a}_front`, i), FRAME.ax, FRAME.ay)));
  Object.values(CHARACTERS).forEach((d, r) => {
    FACINGS.forEach((f, i) => cell(i, r + 1, characterGrid(d, f), CFRAME.ax, CFRAME.ay));
    const frames = characterFrames(d).frames;
    anims.forEach((a, k) => [0, 1].forEach((i) => cell(4 + k * 2 + i, r + 1, frames.find((f) => f.name === `${a}_sw_${i}`)!.grid, CFRAME.ax, CFRAME.ay)));
  });
  return g;
}

/** Close-ups of every seat type with characters on them, for checking seating and layering without the app. */
function seating(tiles: TileSpec[]): Grid {
  const W = 8;
  const H = 7;
  const gid = (name: string) => tiles.findIndex((t) => t.name === name) + 1;
  const floor = Array.from({ length: W * H }, (_, i) => gid(`floor_wood${Math.floor(i / W) === H - 1 ? "_l" : ""}${i % W === W - 1 ? (Math.floor(i / W) === H - 1 ? "r" : "_r") : ""}`));
  const walls = Array.from({ length: W * H }, (_, i) => (i === 0 ? gid("wall_corner_hall") : i < W ? gid("wall_x_hall") : i % W === 0 ? gid("wall_y_hall") : 0));
  const put = (name: string, tx: number, ty: number) => {
    const t = tiles[gid(name) - 1];
    return { gid: gid(name), tx, ty, w: t.footprint[0], h: t.footprint[1] };
  };
  const furniture = [
    put("workstation_dark", 1, 1), put("task_chair_ne", 1, 2), put("task_chair_ne", 2, 2),
    put("sofa_sw_far", 4, 1), put("sofa_sw_near", 5, 1), put("bean_bag", 7, 2),
    // Every armchair facing looks across one low table in the middle: sw, ne, se and nw around the same table.
    put("coffee_table", 4, 5),
    put("armchair_sw", 4, 4), put("armchair_ne", 4, 6), put("armchair_se", 3, 5), put("armchair_nw", 5, 5),
    // A half wall run: the partition that replaced the glass, its second piece joined to the first.
    put("half_wall_x_engineering", 2, 6), put("half_wall_x_engineering_join", 3, 6),
  ];
  const agents: StageAgent[] = [
    { who: "claude", x: 1.5, y: 2.5, facing: "ne", pose: { armL: 1 }, screen: "code" },
    { who: CODEX, x: 2.5, y: 2.5, facing: "ne", screen: "terminal", icon: "bubble_ask" },
    { who: DEEPSEEK, x: 4.5, y: 1.5, facing: "sw", pose: { eyes: "closed" } },
    { who: ROBOT, x: 5.5, y: 1.5, facing: "sw", ramp: 4, pose: { eyes: "closed" } },
    { who: GEMINI, x: 7.5, y: 2.5, facing: "sw" },
    { who: "claude", x: 4.5, y: 4.5, facing: "sw" },
    { who: ROBOT, x: 4.5, y: 6.5, facing: "ne", ramp: 2 },
    { who: DEEPSEEK, x: 3.5, y: 5.5, facing: "se" },
    { who: GEMINI, x: 5.5, y: 5.5, facing: "nw" },
  ];
  return stage(tiles, { width: W, height: H, floor, walls, furniture }, agents);
}

/** Each wall theme's room floor, for the wall and door sheets. */
const ROOM_FLOOR: Record<WallTheme, string> = { research: "carpet", conference: "navy", architecture: "slate", lounge: "cream", engineering: "wood", qa: "lab", reception: "blue", hall: "walk" };

/** Lays out equal cells in rows: each cell is a small staged scene. */
function sheetOf(cells: Grid[][], gap = 4): Grid {
  const cw = Math.max(...cells.flat().map((c) => c.width));
  const ch = Math.max(...cells.flat().map((c) => c.height));
  const cols = Math.max(...cells.map((r) => r.length));
  const g = new Grid(cols * (cw + gap) + gap, cells.length * (ch + gap) + gap);
  g.rect(0, 0, g.width, g.height, C.void.shadow);
  cells.forEach((row, j) => row.forEach((c, i) => g.blit(c, gap + i * (cw + gap) + Math.floor((cw - c.width) / 2), gap + j * (ch + gap) + (ch - c.height))));
  return g;
}

/** Every prompt-05 prop, each department's PC desk and the rack (whose back views gained detail) in its four facings, SW, SE, NE, NW, on a patch of wood floor. */
function assetSheet(tiles: TileSpec[]): Grid {
  const gid = (name: string) => tiles.findIndex((t) => t.name === name) + 1;
  const cell = (name: string) => {
    const t = tiles[gid(name) - 1];
    const [w, h] = t.footprint;
    const [W, H] = [w + 2, h + 2];
    const floor = new Array<number>(W * H).fill(gid("floor_wood"));
    return stage(tiles, { width: W, height: H, floor, walls: new Array<number>(W * H).fill(0), furniture: [{ gid: gid(name), tx: 1, ty: 1, w, h }] }, [], 40);
  };
  return sheetOf([...PROMPT05_PROPS, ...DESK_TILES, "rack"].map((a) => ["", "_se", "_ne", "_nw"].map((f) => cell(`${a}${f}`))));
}

/**
 * Every wall theme as a small corner room: its back walls (the hall's for a department without one) with a window and a
 * pilaster, then a half-wall run with a doorway, joined pieces and an L corner, on the room's own floor; last, the four new
 * floors. Checks that runs join without a seam and that jambs and corners keep their outline.
 */
function wallSheet(tiles: TileSpec[]): Grid {
  const gid = (name: string) => {
    const i = tiles.findIndex((t) => t.name === name);
    if (i < 0) throw new Error(`no tile ${name}`);
    return i + 1;
  };
  const [W, H] = [7, 4];
  const room = (theme: WallTheme) => {
    const back = (BACK_THEMES as readonly string[]).includes(theme) ? theme : "hall";
    const floor = new Array<number>(W * H).fill(gid(`floor_${ROOM_FLOOR[theme]}`));
    const walls = new Array<number>(W * H).fill(0);
    walls[0] = gid(`wall_corner_${back}`);
    for (let tx = 1; tx < W; tx++) walls[tx] = gid(`wall_x_${back}${tx === 2 ? "_win" : tx === 4 ? "_edge" : ""}`);
    for (let ty = 1; ty < H; ty++) walls[ty * W] = gid(`wall_y_${back}${ty === 2 ? "_win" : ""}`);
    const put = (name: string, tx: number, ty: number) => ({ gid: gid(name), tx, ty, w: 1, h: 1 });
    const half = theme === "hall" ? [] : [
      put(`half_wall_y_${theme}`, 1, 2), put(`half_wall_y_${theme}_join`, 1, 3),
      put(`half_wall_x_${theme}`, 1, 2), put(`half_wall_x_${theme}_join`, 2, 2), put(`half_wall_x_${theme}_join`, 3, 2),
      put(`half_wall_x_${theme}`, 5, 2), put(`half_wall_x_${theme}_join`, 6, 2),
    ];
    return stage(tiles, { width: W, height: H, floor, walls, furniture: half }, [], 56);
  };
  const floors = ["walk", "walk_lane", "slate", "lab"];
  const swatch = stage(tiles, { width: W, height: H, floor: Array.from({ length: W * H }, (_, i) => gid(`floor_${floors[Math.floor(i / W)]}`)), walls: new Array<number>(W * H).fill(0), furniture: [] }, [], 56);
  const themes: WallTheme[] = ["research", "conference", "architecture", "lounge", "engineering", "qa", "reception", "hall"];
  const scenes = [...themes.map(room), swatch];
  return sheetOf([scenes.slice(0, 3), scenes.slice(3, 6), scenes.slice(6, 9)]);
}

/**
 * Every department's door, shut and open, in a run of its own half wall: a door on a back edge ("x") and one on a left
 * edge ("y"), on the room's floor; last, the main entrance's glass door in its frame, shut and open.
 */
function doorSheet(tiles: TileSpec[]): Grid {
  const gid = (name: string) => {
    const i = tiles.findIndex((t) => t.name === name);
    if (i < 0) throw new Error(`no tile ${name}`);
    return i + 1;
  };
  const put = (name: string, tx: number, ty: number) => ({ gid: gid(name), tx, ty, w: 1, h: 1 });
  const scene = (floorName: string, furniture: ReturnType<typeof put>[]) =>
    stage(tiles, { width: 3, height: 3, floor: Array.from({ length: 9 }, (_, i) => gid(i >= 6 ? `${floorName}_l` : floorName)), walls: new Array<number>(9).fill(0), furniture }, [], 24);
  const rows = HALF_THEMES.map((theme) =>
    [false, true].flatMap((open) => (["x", "y"] as const).map((side) => {
      const door = put(`room_door_${side}_${theme}${open ? "_open" : ""}`, 1, 1);
      const wall = (tx: number, ty: number) => put(`half_wall_${side}_${theme}`, tx, ty);
      return scene(`floor_${ROOM_FLOOR[theme]}`, side === "x" ? [wall(0, 1), door, wall(2, 1)] : [wall(1, 0), door, wall(1, 2)]);
    })),
  );
  const entrance = [false, true].map((open) => scene("floor_blue", [put("front_wall_x_cream", 0, 2), put("door_x_cream", 1, 2), put(open ? "entrance_door_open" : "entrance_door", 1, 2), put("front_wall_x_cream", 2, 2)]));
  return sheetOf([...rows, entrance]);
}

/** The expanded office's wall signs by orientation, then its freestanding signs. */
function signs(tiles: TileSpec[]): Grid {
  const walls = ["flask", "magnifier", "compass"];
  const rows = [walls.map((name) => `sign_x_${name}`), walls.map((name) => `sign_y_${name}`), ["sign_stand_flask", "sign_stand_magnifier", "sign_stand_cup"]]
    .map((row) => row.map((name) => tiles.find((tile) => tile.name === name)!.grid));
  const cellW = Math.max(...rows.flat().map((grid) => grid.width)) + 8;
  const cellH = Math.max(...rows.flat().map((grid) => grid.height)) + 8;
  const sheet = new Grid(cellW * 3, cellH * rows.length);
  sheet.rect(0, 0, sheet.width, sheet.height, C.void.base);
  rows.forEach((row, y) => row.forEach((grid, x) => {
    sheet.blit(grid, x * cellW + Math.floor((cellW - grid.width) / 2), (y + 1) * cellH - grid.height - 4);
  }));
  return sheet;
}

/** My Office's effect sprites (prompt-10): the smoke puff where an asset lands, the pop and dark smoke where one is removed, and a preview. */
function effects(): void {
  const fx = effectFrames();
  const fs = sheet("effects.png", fx.frames, fx.tags);
  write("src/assets/sprites/effects.png", fs.png);
  write("src/assets/sprites/effects.json", json(fs.json));
  writePng("docs/art/smoke@4x.png", sheetOf([smokeFrames().frames.map((f) => f.grid), smokeFrames(true).frames.map((f) => f.grid), popFrames().frames.map((f) => f.grid)]).scale(4));
}

function robots(): void {
  for (const { name, png, json: metadata } of referenceRobotSheets()) {
    const path = `src/assets/sprites/reference-robots/${name}`;
    write(`${path}.png`, png);
    write(`${path}.json`, json(metadata));
  }
}

function cursors(): void {
  for (const [name, grid] of cursorArt()) writePng(`src/assets/cursors/${name}.png`, grid);
}

function officeSheets(tiles: TileSpec[] = officeTiles()): void {
  const folder = "src/assets/office/sheets/";
  const sheets = renderOfficeSheets(tiles);
  for (const { grid, entry } of sheets) writePng(folder + entry.file, grid);
  write(folder + "index.json", json({ ...officeSheetLayout, sheets: sheets.map(({ entry }) => entry) }));
}

function assets(): void {
  const tiles = officeTiles();
  // This contact sheet documents the original collection of ten assets per category.
  const collection = tiles.filter(t => t.props?.category || t.props?.piece === "win" || t.props?.material);
  const materials = collection.filter(t => t.props?.material).slice(0, 10);
  const groups = [materials, ...["win","seating","furniture","decor","equipment"].map(group =>
    collection.filter(t => t.props?.category === group || t.props?.piece === group).slice(0, 40))];
  const gallery = new Grid(6 * 4 * 38, 10 * 68);
  gallery.rect(0,0,gallery.width,gallery.height,C.void.base);
  groups.forEach((group,column) => {
    const frames = column === 0 ? group.flatMap(t => tiles.slice(tiles.indexOf(t),tiles.indexOf(t)+4)) : group;
    frames.forEach((t,i) => {
      const x = (column*4+i%4)*38 + Math.floor((38-t.grid.width)/2);
      const y = (Math.floor(i/4)+1)*68 - t.grid.height - 3;
      gallery.blit(t.grid,x,y);
    });
  });
  writePng("docs/art/office-collection@2x.png",gallery.scale(2));
  const ts = tileset("office", "tiles.png", tiles);
  officeSheets(tiles);
  write("src/assets/office/tiles.png", ts.png);
  write("src/assets/office/tiles.tsj", json(ts.tsj));
  const spec = officeSpec(tiles);
  write("src/assets/office/office.tmj", json(officeMap(spec)));
  defaultOffice(tiles);

  const m = mascotFrames(AGENT_RAMPS[0]);
  const ms = sheet("mascot.png", m.frames, m.tags);
  write("src/assets/sprites/mascot.png", ms.png);
  write("src/assets/sprites/mascot.json", json({ ...ms.json, meta: { ...ms.json.meta, pivot: { x: FRAME.ax, y: FRAME.ay }, baseRamp: 0 } }));
  const ind = indicatorFrames();
  const is = sheet("indicators.png", ind.frames, ind.tags);
  write("src/assets/sprites/indicators.png", is.png);
  write("src/assets/sprites/indicators.json", json(is.json));
  effects();
  cursors();
  // Characters other than Claude: one sheet each, wrapped into rows of 16 frames.
  for (const [name, d] of Object.entries(CHARACTERS)) {
    const c = characterFrames(d);
    const cs = sheet(`${name}.png`, c.frames, c.tags, 100, 16);
    write(`src/assets/sprites/${name}.png`, cs.png);
    write(`src/assets/sprites/${name}.json`, json({ ...cs.json, meta: { ...cs.json.meta, ...characterMeta(d), baseRamp: name === "robot" ? 0 : null } }));
  }
  robots();
  // Workstation screens: what a seated agent is doing (placed at the desk's `screens` offsets).
  const sf = screenFrames();
  const ss = sheet("screens.png", sf.frames, sf.tags, 100, 8);
  write("src/assets/sprites/screens.png", ss.png);
  write("src/assets/sprites/screens.json", json(ss.json));
  writePng("docs/art/characters@4x.png", contactSheet().scale(4));
  writePng("docs/art/seating@4x.png", seating(tiles).scale(4));
  writePng("docs/art/signs@4x.png", signs(tiles).scale(4));
  writePng("docs/art/assets@4x.png", assetSheet(tiles).scale(4));
  writePng("docs/art/walls@4x.png", wallSheet(tiles).scale(4));
  writePng("docs/art/doors@4x.png", doorSheet(tiles).scale(4));
  // The 16 agent ramps (light, base, shadow, outline) for the runtime colour swap and the UI.
  write("src/assets/agent-ramps.json", json(AGENT_RAMPS.map((r) => [r.light, r.base, r.shadow, r.outline].map((i) => PALETTE[i]))));

  const view = preview(tiles, spec);
  writePng("docs/art/office-preview@2x.png", view.scale(2));
  // Close-ups of the two new landmarks: the corridor hub and the front-centre entrance.
  writePng("docs/art/corridor@4x.png", corridor(tiles, spec).scale(4));
  writePng("docs/art/reception@4x.png", reception(tiles, spec).scale(4));

  // App and tray icons, drawn as the golden "A" (ADR-0023). The Windows Store template PNGs are refreshed too, so no
  // old template logo stays behind; icon.icns (macOS) is not generated.
  write("src-tauri/icons/icon.ico", appIco());
  writeIcon("src-tauri/icons/32x32.png", appIcon(32));
  writeIcon("src-tauri/icons/128x128.png", appIcon(128));
  writeIcon("src-tauri/icons/128x128@2x.png", appIcon(256));
  writeIcon("src-tauri/icons/icon.png", appIcon(512));
  for (const size of [30, 44, 71, 89, 107, 142, 150, 284, 310]) writeIcon(`src-tauri/icons/Square${size}x${size}Logo.png`, appIcon(size));
  writeIcon("src-tauri/icons/StoreLogo.png", appIcon(50));
}

const commands: Record<string, () => void> = {
  sample, assets, robots, effects, cursors, "office-sheets": officeSheets, default: () => defaultOffice(),
};
const cmd = process.argv[2];
if (cmd && !commands[cmd]) {
  console.error(`unknown command ${cmd}; known: ${Object.keys(commands).join(", ")}`);
  process.exitCode = 1;
} else if (cmd) commands[cmd]();
else {
  sample();
  assets();
}
