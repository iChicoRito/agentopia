/** Tile rules for My Office: what stands where, whether an asset may go on a cell, and the few
 *  renderer decisions that are pure enough to test. No store, no Pixi. */
import { tileToScreen } from "../office/iso";
import { assetById } from "./catalog";
import type { AssetLayer, Check, Facing, PlacedAsset, SandboxOffice } from "./types";

/**
 * Where the landing smoke rises (prompt-10): the footprint's left, front and right corners in art pixels, each with the
 * way it drifts on screen (-1 left, 0 straight up, 1 right). The back corner is hidden behind the asset.
 */
export function landingSpots(tx: number, ty: number, w: number, h: number): { x: number; y: number; dx: number }[] {
  return [
    { ...tileToScreen(tx, ty + h), dx: -1 },
    { ...tileToScreen(tx + w, ty + h), dx: 0 },
    { ...tileToScreen(tx + w, ty), dx: 1 },
  ];
}

/** Row 0 and column 0 are the back walls: the only cells a WallPaint may sit on. */
export function isWallCell(tx: number, ty: number): boolean {
  return tx === 0 || ty === 0;
}

/** Whether a cell is inside a map; a pointer in the canvas margin is not on any cell. */
export function insideOffice(size: { width: number; height: number }, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < size.width && ty < size.height;
}

/**
 * Every cell on the straight line between two cells, both ends included (Bresenham).
 * A fast brush stroke reports one cell per pointer event, so the cells it skipped must be filled in.
 */
export function cellsOnLine(from: { tx: number; ty: number }, to: { tx: number; ty: number }): [number, number][] {
  const cells: [number, number][] = [];
  let x = from.tx;
  let y = from.ty;
  const dx = Math.abs(to.tx - from.tx);
  const dy = Math.abs(to.ty - from.ty);
  const sx = from.tx < to.tx ? 1 : -1;
  const sy = from.ty < to.ty ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    cells.push([x, y]);
    if (x === to.tx && y === to.ty) return cells;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * The class a placed asset collides in. Physical wall pieces (every asset in the Walls tab) stand on a tile's edge,
 * so they collide only with other wall pieces: furniture may share their tile and stand flush against them (prompt-16).
 * Signs keep their own layer, and ground pieces collide with nothing.
 */
type CollisionLayer = AssetLayer | "wallPiece";

function collisionOf(id: string): CollisionLayer {
  const def = assetById(id);
  if (def?.layer === "object" && def.category === "walls") return "wallPiece";
  return def?.layer ?? "object";
}

/** Lower rank wins a shared cell: furniture stands in front of a wall piece, a sign hangs over either, and a mat goes under all. */
const RANK: Record<CollisionLayer, number> = { object: 0, wall: 1, wallPiece: 2, ground: 3 };

/**
 * One cell per collision class, so a mat under a desk, a sign beside a shelf and furniture in front of a wall piece are
 * all visible to `check`. `top` keeps only the highest-ranked asset, which is what `assetAt` picks (furniture first, so
 * the piece in front of a wall stays clickable).
 */
type Occupancy = { top: Map<string, PlacedAsset>; byLayer: Record<CollisionLayer, Map<string, PlacedAsset>> };

/** Cached per assets array: the store hands back a new array on every change instead of mutating one. */
const cache = new WeakMap<PlacedAsset[], Occupancy>();

function occupancyOf(office: SandboxOffice): Occupancy {
  const cached = cache.get(office.assets);
  if (cached) return cached;
  const top = new Map<string, PlacedAsset>();
  const byLayer: Record<CollisionLayer, Map<string, PlacedAsset>> = {
    object: new Map(),
    wall: new Map(),
    wallPiece: new Map(),
    ground: new Map(),
  };
  for (const placed of office.assets) {
    const view = assetById(placed.asset)?.views[placed.facing];
    const w = view?.w ?? 1;
    const h = view?.h ?? 1;
    const layer = collisionOf(placed.asset);
    for (let ty = placed.ty; ty < placed.ty + h; ty++) {
      for (let tx = placed.tx; tx < placed.tx + w; tx++) {
        const key = `${tx},${ty}`;
        // One asset per cell per collision class: the first one keeps it. A wall piece has its own class, so it never
        // takes the cell from furniture (or the other way round).
        if (!byLayer[layer].has(key)) byLayer[layer].set(key, placed);
        const there = top.get(key);
        if (there === undefined || RANK[collisionOf(there.asset)] > RANK[layer]) top.set(key, placed);
      }
    }
  }
  const occupancy = { top, byLayer };
  cache.set(office.assets, occupancy);
  return occupancy;
}

/** The asset whose footprint covers a cell: furniture first, then a wall piece or sign, then the ground. */
export function assetAt(office: SandboxOffice, tx: number, ty: number): PlacedAsset | undefined {
  return occupancyOf(office).top.get(`${tx},${ty}`);
}

/** One sprite a ghost draws: a part of the facing's view, or a seat's front overlay on top of it. */
export interface GhostLayer {
  gid: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
  /** 0 ground, 1 furniture, 2 the front overlay: the same paint order the real asset uses. */
  order: number;
}

/**
 * Every sprite a ghost draws, in paint order: the facing's parts, each seat's front overlay after
 * them, ground parts before furniture. A preview that omits the front is not the asset it becomes.
 * `meta` answers per-gid `{ layer, front }` from the tileset, which the renderer owns.
 */
export function ghostLayers(
  parts: readonly { gid: number; dx: number; dy: number; w: number; h: number }[],
  tx: number,
  ty: number,
  meta: (gid: number) => { layer: "ground" | "front" | null; front: number | null } | undefined,
): GhostLayer[] {
  const layers: GhostLayer[] = [];
  for (const p of parts) {
    const x = tx + p.dx;
    const y = ty + p.dy;
    layers.push({ gid: p.gid, tx: x, ty: y, w: p.w, h: p.h, order: meta(p.gid)?.layer === "ground" ? 0 : 1 });
    // A seat's front part (backrest, sofa arm) draws over whoever sits there.
    const front = meta(p.gid)?.front;
    if (front) layers.push({ gid: front, tx: x, ty: y, w: p.w, h: p.h, order: 2 });
  }
  // A stable sort keeps the parts' own order within one rank.
  return layers.sort((a, b) => a.order - b.order);
}

/** How long a just-placed asset hops, and by how many pixels. */
export const HOP_MS = 150;
export const HOP_PX = 4;

/** The pixels a hop lifts an asset at `elapsed` ms after it started; 0 once it has landed. */
export function hopLift(elapsed: number): number {
  if (elapsed >= HOP_MS) return 0;
  return Math.round(Math.sin((elapsed / HOP_MS) * Math.PI) * HOP_PX);
}

/**
 * Every hop still in flight at `now`, as uid → lift, and the uids that have landed and must be
 * forgotten. One hop per uid, so two assets landing together both finish on their own clock.
 */
export function hopsAt(starts: ReadonlyMap<number, number>, now: number): { lift: Map<number, number>; landed: number[] } {
  const lift = new Map<number, number>();
  const landed: number[] = [];
  for (const [uid, at] of starts) {
    const elapsed = now - at;
    if (elapsed >= HOP_MS) landed.push(uid);
    else lift.set(uid, hopLift(elapsed));
  }
  return { lift, landed };
}

/** Every placement rule at once. `ignoreUid` skips that asset's own cells (moving it). */
export function check(office: SandboxOffice, asset: string, facing: Facing, tx: number, ty: number, ignoreUid?: number): Check {
  const def = assetById(asset);
  const view = def?.views[facing];
  if (!def || !view) return { ok: false, reason: "Unknown asset", cells: [] };

  // The renderer draws the in-bounds cells even when the rest of the footprint hangs outside.
  const inside: [number, number][] = [];
  let outside = false;
  for (let y = ty; y < ty + view.h; y++) {
    for (let x = tx; x < tx + view.w; x++) {
      if (x < 0 || y < 0 || x >= office.width || y >= office.height) outside = true;
      else inside.push([x, y]);
    }
  }
  if (outside) return { ok: false, reason: "Outside the office", cells: inside };

  // Same collision class only: a mat sits under a desk, a sign beside a bookshelf, and furniture in front of a
  // physical wall piece (the wall stands on the tile's edge, so its tile is not taken from the furniture).
  const taken = occupancyOf(office).byLayer[collisionOf(asset)];
  for (const [x, y] of inside) {
    const there = taken.get(`${x},${y}`);
    if (!there || there.uid === ignoreUid) continue;
    const other = assetById(there.asset);
    return { ok: false, reason: "Overlaps " + (other?.label ?? there.asset), cells: inside };
  }

  // Only the two drawn walls can hold a sign, and each side has its own run.
  if (def.layer === "wall") {
    const onSide = facing === "sw" ? ty === 0 : facing === "se" ? tx === 0 : isWallCell(tx, ty);
    if (!onSide) return { ok: false, reason: "Signs hang on the back wall", cells: inside };
  }

  return { ok: true, reason: null, cells: inside };
}
