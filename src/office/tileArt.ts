import { Rectangle, Sprite, Texture } from "pixi.js";
import { tileToScreen } from "./iso";

export type Tsj = { tiles: { id: number; x: number; y: number; width: number; height: number;
  properties: { name: string; value: string | boolean }[] }[] };
/** A tile's image and where its anchor (the footprint's front corner) falls inside it. */
export type Art = { t: Texture; ax: number; ay: number };
// Pixi-free, so pictures drawn without Pixi (src/sandbox/picture.ts) share them.
export { mapBounds, WALL_ROOM, type Bounds } from "./iso";

/** Atlas rectangle of every tile, keyed by gid (tsj id + 1). */
export function tileRects(tsj: Tsj): Map<number, { x: number; y: number; w: number; h: number }> {
  const out = new Map<number, { x: number; y: number; w: number; h: number }>();
  for (const t of tsj.tiles) out.set(t.id + 1, { x: t.x, y: t.y, w: t.width, h: t.height });
  return out;
}

/** Sliced textures for every tile, keyed by gid. */
export function sliceTiles(tsj: Tsj, base: Texture): Map<number, Art> {
  const rects = tileRects(tsj);
  const tex = new Map<number, Art>();
  for (const t of tsj.tiles) {
    const r = rects.get(t.id + 1)!;
    const p = Object.fromEntries(t.properties.map((q) => [q.name, q.value]));
    tex.set(t.id + 1, { t: new Texture({ source: base.source, frame: new Rectangle(r.x, r.y, r.w, r.h) }), ax: Number(p.ax), ay: Number(p.ay) });
  }
  return tex;
}

/** Front corner of a footprint whose far corner is (tx, ty) and size w x h. */
export function placeTile(art: Map<number, Art>, gid: number, tx: number, ty: number, w: number, h: number): Sprite {
  const info = art.get(gid)!;
  const s = new Sprite(info.t);
  const p = tileToScreen(tx + w, ty + h);
  s.position.set(p.x - info.ax, p.y - info.ay);
  return s;
}
