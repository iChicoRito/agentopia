// Camera helpers for the 960x540 design canvas. Integer zoom, rounded positions.
import {mapBounds, tileToScreen} from "./iso.ts";
import type {Camera} from "./types.ts";

export const DESIGN_W = 960;
export const DESIGN_H = 540;

/** The map numbers a camera needs; a whole OfficeMap satisfies it. */
export type PlanMap = {width: number; height: number};

/** The whole office, centred, with 8 design px margins where the map allows. */
export function fitCamera(map: PlanMap, zoom: number): Camera {
  const b = mapBounds(map.width, map.height);
  return {
    zoom,
    x: Math.round((DESIGN_W - b.w * zoom) / 2 - b.x * zoom),
    y: Math.round((DESIGN_H - b.h * zoom) / 2 - b.y * zoom),
  };
}

/** The largest whole zoom (1 or 2) at which the whole office fits the 960x540 canvas. */
export function fitZoom(map: PlanMap): number {
  const b = mapBounds(map.width, map.height);
  return Math.max(1, Math.min(2, Math.floor(Math.min(DESIGN_W / b.w, DESIGN_H / b.h))));
}

/** A tile's centre in the middle of the canvas at `zoom`. */
export function frameOn(tx: number, ty: number, zoom: number): Camera {
  const p = tileToScreen(tx + 0.5, ty + 0.5);
  return {
    zoom,
    x: Math.round(DESIGN_W / 2 - p.x * zoom),
    y: Math.round(DESIGN_H / 2 - p.y * zoom),
  };
}

/** A camera the track arrives at on frame `at` (a beat), after a move of `move` frames from the camera before it.
 * A punch-in overshoots its zoom and settles; every other move eases in and out. */
export type CameraKey = {at: number; camera: Camera; move?: number; punch?: boolean};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** easeOutBack: about 10% past the target zoom, then back. */
const overshoot = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

/**
 * The camera on a frame of a key track (keys in frame order). Between moves it holds the last key, so at rest
 * the zoom is the key's own (whole) zoom. A move keeps the screen centre on a straight line in the office and
 * changes the zoom by equal ratios; the stage then snaps the position to whole pixels.
 */
export function cameraAt(keys: readonly CameraKey[], frame: number): Camera {
  const i = keys.findLastIndex((k) => k.at - (k.move ?? 0) <= frame);
  if (i < 0) return keys[0].camera;
  const key = keys[i];
  const start = key.at - (key.move ?? 0);
  if (frame >= key.at || i === 0) return key.camera;
  const from = cameraAt(keys.slice(0, i), start);
  const t = (frame - start) / (key.at - start);
  const pos = key.punch ? easeOut(t) : easeInOut(t);
  const zoom = from.zoom * (key.camera.zoom / from.zoom) ** (key.punch ? overshoot(t) : pos);
  // The office point at the centre of the screen.
  const centre = (c: Camera) => ({x: (DESIGN_W / 2 - c.x) / c.zoom, y: (DESIGN_H / 2 - c.y) / c.zoom});
  const [a, b] = [centre(from), centre(key.camera)];
  return {
    zoom,
    x: DESIGN_W / 2 - (a.x + (b.x - a.x) * pos) * zoom,
    y: DESIGN_H / 2 - (a.y + (b.y - a.y) * pos) * zoom,
  };
}
