import { readBackground, type Background } from "./backgrounds";
import type { Tile } from "./iso";
import { deriveSeatSpots } from "./seats";

/**
 * Every area name a layout may use: the five required departments (entrance, engineering, research, conference, lounge)
 * and the optional rooms, old and new (planning, architecture, testing, server, review, break). Older layouts have the
 * ten legacy ones; new rooms must be optional, so a layout without them still loads.
 */
export const AREA_IDS = ["entrance", "engineering", "planning", "architecture", "research", "conference", "testing", "server", "review", "lounge", "break"] as const;
export type AreaId = (typeof AREA_IDS)[number];
/** The areas a layout must have (the five departments); conference = Meeting room, research = Library, entrance = Reception. */
export const REQUIRED_AREAS: readonly AreaId[] = ["entrance", "engineering", "conference", "research", "lounge"];
export type Facing = "ne" | "nw" | "se" | "sw";
export type Rect = { tx: number; ty: number; w: number; h: number };
/** What an interaction point is for: "look" (stand and search, e.g. at a bookshelf) or "read" (sit and read); unset means any. */
export type SpotRole = "look" | "read";
export type Interaction = { area: AreaId; tx: number; ty: number; facing: Facing; anim: string; role?: SpotRole };
/**
 * A tileset tile. seat: someone can sit on it; edges: sides (by the facing you cross them in) that cannot be crossed
 * (sofa backs and arms, glass); front: the tile drawn over a seated agent; layer: "ground" (under every agent) or
 * "front" (over agents on its tile); screens: per monitor, where its screen frame goes from the tile's anchor;
 * open: a door's open tile, shown while someone stands on the door's tile or the one across its wall (side `door`).
 */
export type TileInfo = {
  id: number; name: string; x: number; y: number; width: number; height: number; footprint: [number, number]; blocks: boolean;
  seat: boolean; edges: Facing[]; front: string | null; layer: "ground" | "front" | null; screens: [number, number][] | null;
  open: string | null; door: Facing | null; facing: Facing | null;
};
export type Furniture = { gid: number; tile: string } & Rect;

export type OfficeMap = {
  width: number;
  height: number;
  floor: number[];
  walls: number[];
  furniture: Furniture[];
  areas: Map<AreaId, Rect>;
  interactions: Interaction[];
  tiles: Map<number, TileInfo>; // by gid
  isBlocked(tx: number, ty: number): boolean;
  areaAt(tx: number, ty: number): AreaId | undefined;
  /** A seat (chair, sofa, armchair) stands on this tile. Seats are walkable; routes keep off other agents' seats. */
  isSeat(tx: number, ty: number): boolean;
  seatAt(tx: number, ty: number): Furniture | undefined;
  /** False when a backrest, sofa arm or glass blocks the step from (tx, ty) to (tx + dx, ty + dy). */
  crosses(tx: number, ty: number, dx: number, dy: number): boolean;
  /** The pattern around the office: a saved My Office office's map properties (ADR-0018); absent for the other maps. */
  background?: Background;
};

/** The facing of each grid step, and the side of a tile it leaves through. */
export const STEP_FACING = (dx: number, dy: number): Facing => (dx > 0 ? "se" : dx < 0 ? "nw" : dy > 0 ? "sw" : "ne");
const SIDE_BIT: Record<Facing, number> = { ne: 1, sw: 2, nw: 4, se: 8 };
const OPPOSITE: Record<Facing, Facing> = { ne: "sw", sw: "ne", nw: "se", se: "nw" };

type Json = Record<string, unknown>;
type Prop = { name: string; value: unknown };
const TH = 16; // Tiled isometric object units = tileheight
/** Maps with a side longer than this are refused. */
export const MAX_SIDE = 128;

const props = (o: Json): Record<string, unknown> => Object.fromEntries(((o.properties as Prop[] | undefined) ?? []).map((p) => [p.name, p.value]));

function area(name: unknown): AreaId {
  if (!AREA_IDS.includes(name as AreaId)) throw new Error(`unknown area "${String(name)}"`);
  return name as AreaId;
}

/** Reads the office from Tiled JSON (map .tmj + its one tileset .tsj, firstgid 1). Throws on unknown areas or layers. */
export function loadOffice(tmj: unknown, tsj: unknown): OfficeMap {
  const m = tmj as Json;
  const layers = m.layers as Json[];
  const layer = (name: string) => {
    const l = layers.find((x) => x.name === name);
    if (!l) throw new Error(`map has no "${name}" layer`);
    return l;
  };
  const width = m.width as number;
  const height = m.height as number;
  // checked before anything is allocated: a hand-made map can claim any size
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE)) {
    throw new Error(`the map is ${String(width)}×${String(height)} tiles: too large or not a size (at most ${MAX_SIDE}×${MAX_SIDE})`);
  }
  const tiles = new Map<number, TileInfo>();
  for (const t of (tsj as Json).tiles as Json[]) {
    const p = props(t);
    const [fw, fh] = String(p.footprint ?? "1x1").split("x").map(Number);
    const edges = String(p.edges ?? "").split(",").filter((e): e is Facing => e in SIDE_BIT);
    const screens = typeof p.screens === "string" ? p.screens.split(";").map((xy) => xy.split(",").map(Number) as [number, number]) : null;
    tiles.set((t.id as number) + 1, {
      id: t.id as number, name: String(p.name ?? ""), x: t.x as number, y: t.y as number, width: t.width as number, height: t.height as number, footprint: [fw, fh], blocks: p.blocks === true,
      seat: p.seat === true, edges, front: typeof p.front === "string" ? p.front : null, layer: p.layer === "ground" || p.layer === "front" ? p.layer : null,
      screens: screens && screens.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) ? screens : null,
      open: typeof p.open === "string" ? p.open : null, door: typeof p.door === "string" && p.door in SIDE_BIT ? (p.door as Facing) : null,
      facing: typeof p.facing === "string" && p.facing in SIDE_BIT ? (p.facing as Facing) : null,
    });
  }
  const floor = layer("floor").data as number[];
  const walls = layer("walls").data as number[];
  const blocked = new Uint8Array(width * height);
  const sides = new Uint8Array(width * height); // SIDE_BIT flags of blocked edges
  const seats = new Map<number, Furniture>();
  walls.forEach((gid, i) => {
    if (gid && tiles.get(gid)?.blocks !== false) blocked[i] = 1;
  });
  const furniture: Furniture[] = ((layer("furniture").objects as Json[]) ?? []).map((o) => {
    const info = tiles.get(o.gid as number);
    if (!info) throw new Error(`furniture uses unknown gid ${String(o.gid)}`);
    const [w, h] = info.footprint;
    const f = { gid: o.gid as number, tile: info.name, tx: (o.x as number) / TH - w, ty: (o.y as number) / TH - h, w, h };
    for (let y = f.ty; y < f.ty + h; y++)
      for (let x = f.tx; x < f.tx + w; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        if (info.blocks) blocked[y * width + x] = 1;
        if (info.seat) seats.set(y * width + x, f);
        for (const e of info.edges) sides[y * width + x] |= SIDE_BIT[e];
      }
    return f;
  });
  const areas = new Map<AreaId, Rect>();
  for (const o of layer("areas").objects as Json[]) areas.set(area(o.name), { tx: (o.x as number) / TH, ty: (o.y as number) / TH, w: (o.width as number) / TH, h: (o.height as number) / TH });
  const interactions: Interaction[] = (layer("interactions").objects as Json[]).map((o) => {
    const p = props(o);
    const role = p.role === "look" || p.role === "read" ? p.role : undefined;
    return { area: area(p.area), tx: Math.floor((o.x as number) / TH), ty: Math.floor((o.y as number) / TH), facing: (p.facing as Facing) ?? "sw", anim: String(p.anim ?? "idle"), ...(role ? { role } : {}) };
  });
  const inside = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < width && ty < height;
  // Decoration only: an unknown pattern is the plain backdrop, never a reason to refuse the map.
  const mapProps = props(m);
  const background = readBackground(mapProps.background, mapProps.backgroundTint, mapProps.backgroundMotion, mapProps.backgroundTheme, mapProps.backgroundParticles, mapProps.backgroundVariant);
  const map: OfficeMap = {
    ...(background ? { background } : {}),
    width, height, floor, walls, furniture, areas, interactions, tiles,
    isBlocked: (tx, ty) => !inside(tx, ty) || blocked[ty * width + tx] === 1,
    areaAt: (tx, ty) => {
      for (const [id, r] of areas) if (tx >= r.tx && ty >= r.ty && tx < r.tx + r.w && ty < r.ty + r.h) return id;
      return undefined;
    },
    isSeat: (tx, ty) => inside(tx, ty) && seats.has(ty * width + tx),
    seatAt: (tx, ty) => (inside(tx, ty) ? seats.get(ty * width + tx) : undefined),
    crosses: (tx, ty, dx, dy) => {
      const f = STEP_FACING(dx, dy);
      const from = inside(tx, ty) ? sides[ty * width + tx] : 0;
      const to = inside(tx + dx, ty + dy) ? sides[(ty + dy) * width + tx + dx] : 0;
      return !(from & SIDE_BIT[f]) && !(to & SIDE_BIT[OPPOSITE[f]]);
    },
  };
  // Placed seating (W12): a seat no stored point covers gets a resting point. Stored points stay exactly as parsed.
  map.interactions.push(...deriveSeatSpots(map, map.interactions));
  return map;
}

export type { Tile };
