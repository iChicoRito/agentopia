import type { Grid } from "./grid.ts";
import type { Ramp } from "./mascot.ts";

/**
 * World units: 16 per tile on each floor axis, z up in screen pixels.
 * Screen: x = ox + (wx - wy), y = oy + (wx + wy) / 2 - wz  (2:1 dimetric, tile 32x16).
 *
 * `swap` exchanges the two floor axes, so a piece drawn facing +y (the southwest plane, the one the camera sees on the
 * left) is drawn facing +x instead (the southeast plane, seen on the right). Furniture that must face either visible
 * plane is drawn once and rendered twice: same code, same palette, consistent perspective.
 */
export type Turn = 0 | 1 | 2 | 3;
export type Origin = { ox: number; oy: number; swap?: boolean; rotation?: { turn: Turn; w: number; h: number } };
export const TILE = 16;

function rotate(o: Origin, x: number, y: number): [number, number] {
  const r = o.rotation;
  if (r?.turn === 1) return [y, r.w - x];
  if (r?.turn === 2) return [r.w - x, r.h - y];
  if (r?.turn === 3) return [r.h - y, x];
  return [x, y];
}

/** Whether a face with the given positive local normal still points toward the camera. */
export function showsFace(o: Origin, axis: "x" | "y"): boolean {
  const turn = o.rotation?.turn ?? 0;
  return turn === 0 || turn === (axis === "y" ? 1 : 3);
}

/** Whether the face with the given negative local normal (the back for "y", the left side for "x") faces the camera. */
export function showsBack(o: Origin, axis: "x" | "y"): boolean {
  const turn = o.rotation?.turn ?? 0;
  return turn === 2 || turn === (axis === "y" ? 3 : 1);
}

export const toScreen = (o: Origin, wx: number, wy: number, wz = 0): [number, number] => {
  const [x, y] = o.swap ? [wy, wx] : rotate(o, wx, wy);
  return [o.ox + (x - y), o.oy + (x + y) / 2 - wz];
};

export type Box = { x: number; y: number; z: number; w: number; d: number; h: number };

/** Box with the three visible faces: top = light, left-front (+y) = base, right-front (+x) = shadow. */
export function isoBox(
  g: Grid,
  o: Origin,
  b: Box,
  ramp: Ramp,
  faces = { top: ramp.light, left: ramp.base, right: ramp.shadow },
  flatEnd = false,
  endTop = false,
): void {
  if (o.rotation) {
    const a = rotate(o, b.x, b.y);
    const c = rotate(o, b.x + b.w, b.y + b.d);
    b = { ...b, x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), d: Math.abs(c[1] - a[1]) };
    o = { ox: o.ox, oy: o.oy };
  }
  const p = (x: number, y: number, z: number) => toScreen(o, x, y, z);
  const { x, y, z, w, d, h } = b;
  // With swapped axes the +y face is projected on the right and the +x face on the left: the light rule follows.
  let left = o.swap ? faces.right : faces.left;
  let right = o.swap ? faces.left : faces.right;
  // `flatEnd`: a wall's two drawn sides are its long face and its short end face. Give the short one the long one's
  // (or, for a cap, the top's) colour, so a piece that ends against another wall leaves no shadow band or cap step
  // at the joint (prompt-16 follow-up 2).
  if (flatEnd) {
    const end = endTop ? faces.top : w >= d ? left : right;
    if (w >= d) right = end;
    else left = end;
  }
  g.poly([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)], left);
  g.poly([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)], right);
  g.poly([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)], faces.top);
}

/** Iso line along a floor axis at height z, drawn as 2:1 pixel steps. */
export function isoLine(g: Grid, o: Origin, from: [number, number, number], to: [number, number, number], c: number): void {
  const [ax, ay] = toScreen(o, ...from);
  const [bx, by] = toScreen(o, ...to);
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  for (let i = 0; i <= n; i++) g.set(Math.floor(ax + ((bx - ax) * i) / n), Math.floor(ay + ((by - ay) * i) / n), c);
}

/** Inverse of toScreen at z = 0 (world floor coordinates of a screen point). */
export function toWorld(o: Origin, sx: number, sy: number): [number, number] {
  const a = sx - o.ox;
  const b = (sy - o.oy) * 2;
  const x = (b + a) / 2;
  const y = (b - a) / 2;
  const r = o.rotation;
  if (r?.turn === 1) return [r.w - y, x];
  if (r?.turn === 2) return [r.w - x, r.h - y];
  if (r?.turn === 3) return [y, r.h - x];
  return o.swap ? [y, x] : [x, y];
}
