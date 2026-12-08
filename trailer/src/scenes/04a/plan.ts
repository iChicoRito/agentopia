// Scene 04 Part A (the user's direction, 2026-12-06): a stylised Office Builder, not the app's GUI and not a
// recording. One builder screen builds a trailer office from its own map with the app's own tiles: floors, walls,
// furniture, decor, rooms, then a background, every step on a half-beat. Pure maths; BuilderScreen draws it.
import {mapBounds, tileToScreen} from "../../office/iso.ts";
import {DROP_FRAMES, type BuildCue, type OfficeMap, type TileMeta} from "../../office/types.ts";

export type Point = {x: number; y: number};
export type Box = Point & {w: number; h: number};
export type Tab = "floor" | "walls" | "furniture" | "decor" | "rooms" | "theme";
export const TABS: readonly Tab[] = ["floor", "walls", "furniture", "decor", "rooms", "theme"];

// Layout in art px (one office-tile pixel). The landscape hero screen shows at 3 output px per art px, the 3x3
// grid at 1; the portrait screen is authored at its output size and shows 1:1.
export const SCREEN = {w: 608, h: 336};
/** The office canvas. */
export const VIEW: Box = {x: 6, y: 20, w: 406, h: 310};
/** The asset panel: six category tabs, a header, six tiles a page and a build bar. */
export const PANEL: Box = {x: 418, y: 20, w: 184, h: 310};
export const PAGE = 6;
export const tabBox = (i: number): Box => ({x: PANEL.x + 6 + i * 29, y: PANEL.y + 6, w: 26, h: 22});
export const tileBox = (slot: number): Box =>
  ({x: PANEL.x + 6 + (slot % 3) * 59, y: PANEL.y + 49 + Math.floor(slot / 3) * 67, w: 54, h: 62});
export const pageBox: Box = {x: PANEL.x + PANEL.w - 17, y: PANEL.y + 33, w: 11, h: 11};
/** Px a placed piece falls into its cell; its ghost floats this high while it is carried. */
export const DROP = 14;
/** The cursor comes in from below the panel. */
export const CURSOR_ENTRY: Point = {x: PANEL.x + 40, y: SCREEN.h + 24};

/**
 * Everything that differs between the landscape screen and the portrait screen: the screen, canvas and panel
 * boxes, the tab/tile/page geometry, the cursor entry and the 3x3 wall's camera framing. The exported SCREEN,
 * VIEW, PANEL, tabBox, tileBox and pageBox above are LANDSCAPE's own values.
 */
export type BuilderLayout = {
  screen: {w: number; h: number};
  view: Box;
  panel: Box;
  /** Items on one panel page. */
  page: number;
  /** The open tab's name, top-left. */
  tabName: Point;
  /** The page counter, top-left; it sits beside `pageBox`. */
  pageText: Point;
  /** The BUILD/DONE label, top-left. */
  buildText: Point;
  /** The build bar. */
  bar: Box;
  /** PixelText/bitmap scale for the panel labels, tab icons, page arrow and cursor. */
  uiScale: number;
  tabBox: (i: number) => Box;
  tileBox: (slot: number) => Box;
  /** The page-turn target; the arrow sits at `arrowAt`. */
  pageBox: Box;
  arrowAt: Point;
  /** The room diamond inside a panel tile. */
  roomMarker: {cx: number; cy: number; rx: number; ry: number};
  cursorEntry: Point;
  /** The 3x3 wall: gap between screens, the camera canvas and the hero/wall zooms. */
  gap: number;
  design: {w: number; h: number};
  heroZoom: number;
  wallZoom: number;
};

export const LANDSCAPE: BuilderLayout = {
  screen: SCREEN,
  view: VIEW,
  panel: PANEL,
  page: PAGE,
  tabName: {x: PANEL.x + 7, y: PANEL.y + 34},
  pageText: {x: pageBox.x - 22, y: PANEL.y + 34},
  buildText: {x: PANEL.x + 7, y: PANEL.y + PANEL.h - 16},
  bar: {x: PANEL.x + 40, y: PANEL.y + PANEL.h - 14, w: PANEL.w - 46, h: 5},
  uiScale: 1,
  tabBox,
  tileBox,
  pageBox,
  arrowAt: {x: pageBox.x + 4, y: pageBox.y + 3},
  roomMarker: {cx: 27, cy: 30, rx: 20, ry: 10},
  cursorEntry: CURSOR_ENTRY,
  gap: 16,
  design: {w: 960, h: 540},
  heroZoom: 1.5,
  wallZoom: 0.5,
};

/**
 * The 9:16 screen: 540x620 centred vertically at y=170 in the 540x960 frame. Six tabs across the panel top, six tiles in one row,
 * and the page counter with the build bar along the panel bottom. The 3x3 wall has no gaps so it scales to exactly
 * 540x620 at 1/3; the hero screen sits centred vertically at y=170.
 */
export const PORTRAIT: BuilderLayout = {
  screen: {w: 540, h: 620},
  view: {x: 6, y: 20, w: 528, h: 400},
  panel: {x: 6, y: 430, w: 528, h: 180},
  page: 6,
  tabName: {x: 20, y: 474},
  pageText: {x: 452, y: 578},
  buildText: {x: 20, y: 578},
  bar: {x: 20, y: 598, w: 500, h: 6},
  uiScale: 2,
  tabBox: (i) => ({x: 20 + i * 84, y: 436, w: 80, h: 36}),
  tileBox: (slot) => ({x: 20 + (slot % 6) * 84, y: 496, w: 80, h: 78}),
  pageBox: {x: 508, y: 578, w: 12, h: 12},
  arrowAt: {x: 510, y: 579},
  roomMarker: {cx: 40, cy: 39, rx: 30, ry: 15},
  cursorEntry: {x: 46, y: 644},
  gap: 0,
  design: {w: 540, h: 960},
  heroZoom: 1,
  wallZoom: 1 / 3,
};

const centre = (b: Box): Point => ({x: b.x + Math.floor(b.w / 2), y: b.y + Math.floor(b.h / 2)});
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where the office's stage origin sits in the canvas: centred, cropped evenly when it is larger. */
export function officeOffset(map: {width: number; height: number}, view: Box = VIEW): Point {
  const b = mapBounds(map.width, map.height);
  return {x: Math.round((view.w - b.w) / 2 - b.x), y: Math.round((view.h - b.h) / 2 - b.y)};
}

// The app's panel categories (src/sandbox/catalog.ts GROUPS): collection tiles carry theirs in the tileset.
const CORE_DECOR = new Set(["globe", "mat", "model_table", "waiting_bench", "glass", "plant", "plant_tall"]);
export function tabOfTile(tile: TileMeta): "walls" | "furniture" | "decor" {
  const asset = tile.asset ?? tile.name;
  const category = tile.category ??
    (/^(half_wall|room_door|entrance_door|front_wall|door_)/.test(asset) ? "walls"
      : asset.startsWith("sign_") || CORE_DECOR.has(asset) ? "decor" : "furniture");
  return category === "walls" || category === "decor" ? category : "furniture";
}

/** The first floor materials of the app's catalog (FLOOR_SPEC), to fill the floor page. */
const FLOOR_FILL = [1, 5, 9, 44, 48, 52];

export type PanelItem = {kind: "tile"; gid: number} | {kind: "room"; area: string} | {kind: "pattern"; office: string};
export type LandEvent = {kind: "land"; at: number; tab: Tab; uids: number[]; gid: number; from: number};
/** `auto`: the panel moves on by itself while the cursor stays on the canvas. */
export type PlanEvent =
  | {kind: "tab"; at: number; tab: Tab}
  | {kind: "page"; at: number; tab: Tab; page: number; auto: boolean}
  | {kind: "pick"; at: number; tab: Tab; item: number; auto: boolean}
  | {kind: "sweep"; at: number; end: number; tab: Tab; path: Point[]}
  | LandEvent
  | {kind: "room"; at: number; area: number};
/** A cursor stop: a click (end = at) or a drag along `path`. */
export type Stop = {at: number; end: number; path: Point[]; drag: boolean};
/** One phase of the build: its tab and the half-beat frames it may use, then the frame it must end by. */
export type PhaseWindow = {tab: Tab; slots: readonly number[]; end: number};

export type Plan = {
  /** The layout's office canvas; ghostAt clips the carried piece to it. */
  view: Box;
  offset: Point;
  items: Record<Tab, PanelItem[]>;
  events: PlanEvent[];
  stops: Stop[];
  build: BuildCue[];
  /** The frames the build bar counts (see `unit`), sorted. */
  units: number[];
  setup: number;
  done: number;
  rooms: {area: number; at: number}[];
  roomsOff: number;
  themeAt: number | null;
};

type Cell = [number, number];
type Group = {tab: "walls" | "furniture" | "decor"; gid: number; landings: number[][]; rank: number};
// Weights are slots. After a click in the panel a group's first landing takes two, so the cursor has a slot to
// cross to the canvas; a pick the panel makes by itself takes none.
type Step =
  | {kind: "tab"; weight: 1}
  | {kind: "page"; page: number; weight: number; auto: boolean}
  | {kind: "pick"; item: number; weight: number; auto: boolean}
  | {kind: "sweep"; layer: "floor" | "walls"; cells: Cell[]; weight: number}
  | {kind: "land"; uids: number[]; weight: number}
  | {kind: "room"; area: number; weight: 1};
const weightOf = (steps: readonly Step[]) => steps.reduce((sum, s) => sum + s.weight, 0);

export function buildPlan({map, tiles, phases, setup, themes, layout = LANDSCAPE}: {
  map: OfficeMap;
  tiles: ReadonlyMap<number, TileMeta>;
  /** In time order. A build needs the floor, walls, furniture and decor phases: anything uncovered shows at once. */
  phases: readonly PhaseWindow[];
  /** The frame the empty room's grid draws in. */
  setup: number;
  /** The background swatches and the one this office picks. */
  themes: {items: PanelItem[]; pick: number};
  /** The screen geometry; the landscape screen by default. */
  layout?: BuilderLayout;
}): Plan {
  const offset = officeOffset(map, layout.view);
  const screenAt = (tx: number, ty: number): Point => {
    const p = tileToScreen(tx, ty);
    return {x: layout.view.x + offset.x + p.x, y: layout.view.y + offset.y + p.y};
  };
  const cellCentre = ([tx, ty]: Cell) => screenAt(tx + 0.5, ty + 0.5);
  const cellOf = (i: number): Cell => [i % map.width, Math.floor(i / map.width)];

  // Floors: one stroke per material (its _l/_r/_lr edge tiles included), filling out from the material's back corner.
  const byMaterial = new Map<string, {gid: number; cells: Cell[]}>();
  map.floor.forEach((gid, i) => {
    if (!gid) return;
    const name = tiles.get(gid)?.name.replace(/_(l|r|lr)$/, "") ?? String(gid);
    const entry = byMaterial.get(name) ?? byMaterial.set(name, {gid, cells: []}).get(name)!;
    if (tiles.get(gid)?.name === name) entry.gid = gid;
    entry.cells.push(cellOf(i));
  });
  const materials = [...byMaterial.values()].sort((a, b) => b.cells.length - a.cells.length || a.gid - b.gid).map(({gid, cells}) => {
    const x0 = Math.min(...cells.map((c) => c[0]));
    const y0 = Math.min(...cells.map((c) => c[1]));
    const ring = ([x, y]: Cell) => Math.max(x - x0, y - y0);
    return {gid, cells: [...cells].sort((a, b) => ring(a) - ring(b) || (a[0] - a[1]) - (b[0] - b[1]))};
  });

  // Walls: traced from the left end round the back corner to the right end.
  const wallCells: Cell[] = [];
  const wallCount = new Map<number, number>();
  map.walls.forEach((gid, i) => {
    if (!gid) return;
    wallCells.push(cellOf(i));
    wallCount.set(gid, (wallCount.get(gid) ?? 0) + 1);
  });
  wallCells.sort((a, b) => (a[0] - a[1]) - (b[0] - b[1]) || (a[0] + a[1]) - (b[0] + b[1]));
  const wallGids = [...wallCount].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([gid]) => gid);

  // Furniture by asset, back to front. Desks and tables come first, then seats, then the rest; a sofa's two
  // halves land together.
  const at = (uid: number) => map.furniture[uid].tx + map.furniture[uid].ty;
  const groups = new Map<string, Group>();
  for (const f of map.furniture) {
    const tile = tiles.get(f.gid);
    if (!tile) continue;
    const asset = tile.asset ?? tile.name;
    const key = asset === "sofa_far" || asset === "sofa_near" ? "sofa" : asset;
    let group = groups.get(key);
    if (!group) {
      const rank = tile.seat ? 1 : f.w * f.h >= 2 ? 0 : 2;
      groups.set(key, (group = {tab: tabOfTile(tile), gid: f.gid, landings: [], rank}));
    }
    if (tile.facing === "sw" && tiles.get(group.gid)?.facing !== "sw") group.gid = f.gid;
    group.landings.push([f.uid]);
  }
  const sofa = groups.get("sofa");
  if (sofa) {
    const halves = sofa.landings.flat();
    const near = halves.filter((uid) => tiles.get(map.furniture[uid].gid)?.asset === "sofa_near");
    const pairs: number[][] = [];
    for (const uid of halves.filter((u) => !near.includes(u))) {
      const f = map.furniture[uid];
      const mate = near.sort((a, b) =>
        Math.abs(map.furniture[a].tx - f.tx) + Math.abs(map.furniture[a].ty - f.ty) -
        (Math.abs(map.furniture[b].tx - f.tx) + Math.abs(map.furniture[b].ty - f.ty)))[0];
      if (mate !== undefined) near.splice(near.indexOf(mate), 1);
      pairs.push(mate === undefined ? [uid] : [uid, mate]);
    }
    sofa.landings = [...pairs, ...near.map((uid) => [uid])];
  }
  for (const group of groups.values()) {
    group.landings.sort((a, b) => at(a[0]) - at(b[0]) || map.furniture[a[0]].tx - map.furniture[b[0]].tx);
  }
  const ordered = (tab: Group["tab"]) => [...groups.values()].filter((g) => g.tab === tab)
    .sort((a, b) => (tab === "furniture" ? a.rank - b.rank : 0) || at(a.landings[0][0]) - at(b.landings[0][0]));
  const wallGroups = ordered("walls");
  const furnitureGroups = ordered("furniture");
  const decorGroups = ordered("decor");
  const tile = (gid: number): PanelItem => ({kind: "tile", gid});
  const floorGids = materials.map((m) => m.gid);
  const items: Record<Tab, PanelItem[]> = {
    floor: [...floorGids, ...FLOOR_FILL.filter((gid) => !floorGids.includes(gid))].slice(0, Math.max(PAGE, floorGids.length)).map(tile),
    walls: [...wallGids.map(tile), ...wallGroups.map((g) => tile(g.gid))],
    furniture: furnitureGroups.map((g) => tile(g.gid)),
    decor: decorGroups.map((g) => tile(g.gid)),
    rooms: map.areas.map((a) => ({kind: "room", area: a.id})),
    theme: themes.items,
  };

  // A phase's steps. With too few slots, strokes get `tight` (one slot each, two before a click in the panel), only
  // `manual` floors or groups (the first and the largest) are clicked in the panel, and then a group's pieces land
  // in bursts of `burst` at once.
  const stepsFor = (tab: Tab, burst: number, manual: number, tight: boolean): Step[] => {
    const out: Step[] = [{kind: "tab", weight: 1}];
    let page = 0;
    const pick = (item: number, auto = false) => {
      const weight = auto ? 0 : 1;
      if (Math.floor(item / PAGE) !== page) out.push({kind: "page", page: (page = Math.floor(item / PAGE)), weight, auto});
      out.push({kind: "pick", item, weight, auto});
    };
    const place = (list: readonly Group[], first: number) => {
      const largestFirst = list.map((_, j) => j).sort((a, b) => list[b].landings.length - list[a].landings.length || a - b);
      const clicked = new Set([0, ...largestFirst.filter((j) => j !== 0)].slice(0, manual));
      list.forEach((group, j) => {
        const auto = !clicked.has(j);
        pick(first + j, auto);
        for (let k = 0; k < group.landings.length; k += burst) {
          out.push({kind: "land", uids: group.landings.slice(k, k + burst).flat(), weight: k || auto ? 1 : 2});
        }
      });
    };
    if (tab === "floor") materials.forEach((m, i) => {
      pick(i, i >= manual);
      const panelNext = i + 1 === materials.length || i + 1 < manual;
      const weight = tight ? (panelNext ? 2 : 1) : clamp(Math.round(m.cells.length / 12), 2, 6);
      out.push({kind: "sweep", layer: "floor", cells: m.cells, weight});
    });
    if (tab === "walls") {
      if (wallCells.length) {
        pick(0);
        out.push({kind: "sweep", layer: "walls", cells: wallCells, weight: tight ? 2 : clamp(Math.round(wallCells.length / 6), 2, 5)});
      }
      place(wallGroups, wallGids.length);
    }
    if (tab === "furniture") place(furnitureGroups, 0);
    if (tab === "decor") place(decorGroups, 0);
    if (tab === "rooms") map.areas.forEach((_, area) => out.push({kind: "room", area, weight: 1}));
    if (tab === "theme") pick(themes.pick);
    return out;
  };
  const largest = Math.max(1, ...[...groups.values()].map((g) => g.landings.length));
  const groupCount: Record<Tab, number> = {
    floor: materials.length, walls: wallGroups.length, furniture: furnitureGroups.length, decor: decorGroups.length, rooms: 0, theme: 0,
  };
  // The most clicking that fits: every click with full strokes, then tight strokes, then fewer clicks, then bursts.
  // Past that, steps share slots.
  const fit = (tab: Tab, n: number): Step[] => {
    const count = groupCount[tab];
    let steps = stepsFor(tab, 1, count, false);
    for (let burst = 1; burst <= largest; burst++) {
      for (let manual = count; manual >= Math.min(count, 1); manual--) {
        for (const tight of [false, true]) {
          steps = stepsFor(tab, burst, manual, tight);
          if (weightOf(steps) <= n) return steps;
        }
      }
    }
    return steps;
  };

  const events: PlanEvent[] = [];
  const build: BuildCue[] = [];
  const units: number[] = [];
  // The build bar counts a floor cell once, a wall twice, a piece or room four times and the background eight.
  const unit = (t: number, count: number) => {
    for (let i = 0; i < count; i++) units.push(t);
  };
  const rooms: Plan["rooms"] = [];
  let themeAt: number | null = null;
  let roomsOff = Infinity;
  for (const phase of phases) {
    const n = phase.slots.length;
    if (!n) continue;
    const steps = fit(phase.tab, n);
    const total = weightOf(steps);
    // Steps spread over the slots by their weight: spaced out when there is room, sharing slots when there is not.
    // The tab click keeps the first slot to itself, so nothing in the phase starts before it.
    const slot = (c: number) => {
      const i = c <= 0 || n === 1 ? 0
        : total <= n ? Math.floor((c * n) / total)
        : 1 + Math.floor(((c - 1) * (n - 1)) / (total - 1));
      return i >= n ? phase.end : phase.slots[i];
    };
    let c = 0;
    for (const step of steps) {
      const weight = step.weight;
      // A landing lands at the end of its slots; everything else starts at the beginning of its own.
      const t = slot(step.kind === "land" ? c + weight - 1 : c);
      if (step.kind === "tab") {
        events.push({kind: "tab", at: t, tab: phase.tab});
        if (phase.tab === "theme") roomsOff = Math.min(roomsOff, t);
      } else if (step.kind === "page") {
        events.push({kind: "page", at: t, tab: phase.tab, page: step.page, auto: step.auto});
      } else if (step.kind === "pick") {
        events.push({kind: "pick", at: t, tab: phase.tab, item: step.item, auto: step.auto});
        if (phase.tab === "theme") {
          themeAt = t;
          unit(t, 8);
        }
      } else if (step.kind === "sweep") {
        // The stroke ends a slot early, so the cursor can reach whatever comes next; a one-slot stroke is a quick fill.
        const end = Math.max(slot(c + weight - 1), t + 4);
        const cells = step.cells;
        const path = step.layer === "floor" ? [cellCentre(cells[0]), cellCentre(cells[cells.length - 1])] : cells.map(cellCentre);
        events.push({kind: "sweep", at: t, end, tab: phase.tab, path});
        cells.forEach((_, i) => unit(cells.length <= 1 ? t : t + (i / (cells.length - 1)) * (end - t), step.layer === "floor" ? 1 : 2));
        build.push(step.layer === "floor"
          ? {kind: "floor", cells, at: t, duration: end - t}
          : {kind: "walls", cells, at: t - DROP_FRAMES, duration: end - t, drop: DROP});
      } else if (step.kind === "land") {
        // The piece is carried from the last step that happened before its click.
        const from = events.findLast((e) => e.at < t - DROP_FRAMES)?.at ?? t - DROP_FRAMES;
        events.push({kind: "land", at: t, tab: phase.tab, uids: step.uids, gid: map.furniture[step.uids[0]].gid, from});
        build.push({kind: "furniture", uids: step.uids, at: t - DROP_FRAMES, step: 0, drop: DROP});
        unit(t, 4 * step.uids.length);
      } else {
        events.push({kind: "room", at: t, area: step.area});
        rooms.push({area: step.area, at: t});
        unit(t, 4);
      }
      c += weight;
    }
  }

  // One cursor: a step that falls inside the one before it happens without it. A piece is clicked as it starts
  // to fall, so it lands on its slot.
  const stops: Stop[] = [];
  const click = (at: number, p: Point): Stop => ({at, end: at, path: [p], drag: false});
  for (const e of events) {
    const f = e.kind === "land" ? map.furniture[e.uids[0]] : null;
    const a = e.kind === "room" ? map.areas[e.area] : null;
    const stop: Stop | null =
      e.kind === "sweep" ? {at: e.at, end: e.end, path: e.path, drag: true}
      : e.kind === "tab" ? click(e.at, centre(layout.tabBox(TABS.indexOf(e.tab))))
      : e.kind === "page" ? (e.auto ? null : click(e.at, centre(layout.pageBox)))
      : e.kind === "pick" ? (e.auto ? null : click(e.at, centre(layout.tileBox(e.item % layout.page))))
      : f ? click(e.at - DROP_FRAMES, screenAt(f.tx + f.w / 2, f.ty + f.h / 2))
      : a ? click(e.at, screenAt(a.tx + a.w / 2, a.ty + a.h / 2))
      : null;
    if (stop && (!stops.length || stop.at > stops[stops.length - 1].end)) stops.push(stop);
  }
  units.sort((a, b) => a - b);
  return {
    view: layout.view, offset, items, events, stops, build, units, setup,
    done: units.length ? units[units.length - 1] : setup,
    rooms, roomsOff, themeAt,
  };
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function along(path: readonly Point[], u: number): Point {
  if (path.length === 1) return path[0];
  const f = clamp(u, 0, 1) * (path.length - 1);
  const k = Math.min(path.length - 2, Math.floor(f));
  const t = f - k;
  return {x: path[k].x + (path[k + 1].x - path[k].x) * t, y: path[k].y + (path[k + 1].y - path[k].y) * t};
}

/** The cursor on a frame: on a stop (pressed for three frames after a click, all through a drag), or easing to
 * the next one over at most 12 frames after a two-frame rest. */
export function cursorAt(stops: readonly Stop[], frame: number, entry: Point = CURSOR_ENTRY): Point & {pressed: boolean} {
  const i = stops.findLastIndex((s) => s.at <= frame);
  const stop = i >= 0 ? stops[i] : null;
  if (stop && frame <= stop.end) {
    const u = stop.end > stop.at ? (frame - stop.at) / (stop.end - stop.at) : 0;
    return {...along(stop.path, u), pressed: stop.drag || frame - stop.at < 3};
  }
  const from = stop ? stop.path[stop.path.length - 1] : entry;
  const resting = {...from, pressed: Boolean(stop && !stop.drag && frame - stop.at < 3)};
  const next = stops[i + 1];
  if (!next) return resting;
  const start = Math.min(next.at - 1, Math.max(stop ? stop.end + 2 : -Infinity, next.at - 12));
  if (frame <= start) return resting;
  const e = easeInOut((frame - start) / (next.at - start));
  const to = next.path[0];
  return {x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, pressed: false};
}

/** The piece being carried and the cell under the cursor it would snap to, while the cursor is over the canvas. */
export function ghostAt(plan: Plan, tiles: ReadonlyMap<number, TileMeta>, frame: number, cursor: Point):
  {gid: number; tx: number; ty: number; w: number; h: number} | null {
  const land = plan.events.find((e): e is LandEvent => e.kind === "land" && e.from <= frame && frame < e.at - DROP_FRAMES);
  if (!land) return null;
  const {view} = plan;
  if (cursor.x < view.x || cursor.y < view.y || cursor.x >= view.x + view.w || cursor.y >= view.y + view.h) return null;
  const [w, h] = tiles.get(land.gid)?.footprint ?? [1, 1];
  const x = cursor.x - view.x - plan.offset.x;
  const y = cursor.y - view.y - plan.offset.y;
  // tileToScreen inverted: x = (tx - ty) * 16, y = (tx + ty) * 8.
  const fx = (y / 8 + x / 16) / 2;
  const fy = (y / 8 - x / 16) / 2;
  return {gid: land.gid, tx: Math.floor(fx - w / 2 + 0.5), ty: Math.floor(fy - h / 2 + 0.5), w, h};
}

/** The panel on a frame: the open tab and page (and when they changed), and the highlighted item. */
export function panelAt(plan: Plan, frame: number): {tab: Tab | null; since: number; page: number; pick: number | null} {
  let tab: Tab | null = null;
  let since = -Infinity;
  let page = 0;
  let pick: number | null = null;
  for (const e of plan.events) {
    if (e.at > frame) break;
    if (e.kind === "tab") [tab, since, page, pick] = [e.tab, e.at, 0, null];
    else if (e.kind === "page") [since, page] = [e.at, e.page];
    else if (e.kind === "pick") pick = e.item;
    else if (e.kind === "room") pick = e.area;
  }
  return {tab, since, page, pick};
}

/** The share of the office built by a frame, 0 to 1. */
export function progressAt(plan: Plan, frame: number): number {
  let lo = 0;
  let hi = plan.units.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (plan.units[mid] <= frame) lo = mid + 1;
    else hi = mid;
  }
  return plan.units.length ? lo / plan.units.length : 0;
}
