/**
 * An office as a picture, without Pixi (prompt-09): the saved-office cards, the New office preview and the empty
 * state draw it on a 2D canvas (OfficeThumb). The paint order is the sandbox scene's: floor, back walls, ground
 * objects (mats), then objects and their seat fronts by depth. Pure, so the order is tested.
 */
import { depthOf, LAYER } from "../office/depth";
import { mapBounds, tileToScreen, type Bounds } from "../office/iso";
import { tileMeta, tileRect } from "./catalog";

/** What a picture needs: a saved doc, a new office's doc, or a live map such as DEFAULT_MAP. */
export interface Drawable {
  width: number;
  height: number;
  floor: number[];
  walls: number[];
  furniture: readonly { gid: number; tx: number; ty: number; w: number; h: number }[];
}

/** One tile copied from the atlas (sx, sy, w, h) to (x, y) in the picture, in art px. */
export interface Draw {
  gid: number;
  sx: number;
  sy: number;
  w: number;
  h: number;
  x: number;
  y: number;
}

/**
 * The tiles to draw, in order, and the picture's size. `frame`: draw the office centred in the picture of an office
 * this big instead, so pictures of different sizes keep their relative size (the New office preview).
 */
export function drawList(map: Drawable, frame?: { width: number; height: number }): { bounds: Bounds; draws: Draw[] } {
  const own = mapBounds(map.width, map.height);
  const bounds = frame ? mapBounds(Math.max(frame.width, map.width), Math.max(frame.height, map.height)) : own;
  const ox = Math.round((bounds.w - own.w) / 2) - own.x;
  const oy = Math.round((bounds.h - own.h) / 2) - own.y;
  const draws: Draw[] = [];
  /** A tile whose footprint's far corner is (tx, ty), anchored at the footprint's front corner (tileArt.placeTile). */
  const at = (gid: number, tx: number, ty: number, w: number, h: number): Draw | null => {
    const rect = tileRect(gid);
    const meta = tileMeta(gid);
    if (!rect || !meta) return null;
    const p = tileToScreen(tx + w, ty + h);
    return { gid, sx: rect.x, sy: rect.y, w: rect.w, h: rect.h, x: p.x - meta.ax + ox, y: p.y - meta.ay + oy };
  };
  const push = (d: Draw | null) => d && draws.push(d);

  for (const layer of [map.floor, map.walls]) layer.forEach((gid, i) => gid && push(at(gid, i % map.width, Math.floor(i / map.width), 1, 1)));
  for (const f of map.furniture) if (tileMeta(f.gid)?.layer === "ground") push(at(f.gid, f.tx, f.ty, f.w, f.h));

  // Objects by depth; a stable sort keeps insertion order within one depth, as Pixi's sortableChildren does.
  const objects: { z: number; d: Draw }[] = [];
  for (const f of map.furniture) {
    const meta = tileMeta(f.gid);
    if (!meta || meta.layer === "ground") continue;
    const d = at(f.gid, f.tx, f.ty, f.w, f.h);
    if (d) objects.push({ z: depthOf(f, meta.layer === "front" ? LAYER.front : LAYER.furniture), d });
    const front = meta.front ? at(meta.front, f.tx, f.ty, f.w, f.h) : null;
    if (front) objects.push({ z: depthOf(f, LAYER.front), d: front });
  }
  objects.sort((a, b) => a.z - b.z);
  for (const o of objects) draws.push(o.d);
  return { bounds, draws };
}
