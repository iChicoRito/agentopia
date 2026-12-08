// Camera helpers for the trailer's design canvases. The default is the 960x540 landscape
// canvas; the vertical edition passes its own 540x960 design size.
import {mapBounds, tileToScreen} from "./iso.ts";
import type {Camera} from "./types.ts";

export const DESIGN_W = 960;
export const DESIGN_H = 540;

export type DesignSize = {width: number; height: number};
export const DEFAULT_DESIGN: DesignSize = {width: DESIGN_W, height: DESIGN_H};

/** The map numbers a camera needs; a whole OfficeMap satisfies it. */
export type PlanMap = {width: number; height: number};

/** The whole office, centred, with 8 design px margins where the map allows. */
export function fitCamera(map: PlanMap, zoom: number, design: DesignSize = DEFAULT_DESIGN): Camera {
  const b = mapBounds(map.width, map.height);
  return {
    zoom,
    x: Math.round((design.width - b.w * zoom) / 2 - b.x * zoom),
    y: Math.round((design.height - b.h * zoom) / 2 - b.y * zoom),
  };
}

/** The largest whole zoom (1 or 2) at which the whole office fits the canvas. */
export function fitZoom(map: PlanMap, design: DesignSize = DEFAULT_DESIGN): number {
  const b = mapBounds(map.width, map.height);
  return Math.max(1, Math.min(2, Math.floor(Math.min(design.width / b.w, design.height / b.h))));
}

/** A tile's centre in the middle of the canvas at `zoom`. */
export function frameOn(tx: number, ty: number, zoom: number, design: DesignSize = DEFAULT_DESIGN): Camera {
  const p = tileToScreen(tx + 0.5, ty + 0.5);
  return {
    zoom,
    x: Math.round(design.width / 2 - p.x * zoom),
    y: Math.round(design.height / 2 - p.y * zoom),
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
export function cameraAt(keys: readonly CameraKey[], frame: number, design: DesignSize = DEFAULT_DESIGN): Camera {
  const i = keys.findLastIndex((k) => k.at - (k.move ?? 0) <= frame);
  if (i < 0) return keys[0].camera;
  const key = keys[i];
  const start = key.at - (key.move ?? 0);
  if (frame >= key.at || i === 0) return key.camera;
  const from = cameraAt(keys.slice(0, i), start, design);
  const t = (frame - start) / (key.at - start);
  const pos = key.punch ? easeOut(t) : easeInOut(t);
  const zoom = from.zoom * (key.camera.zoom / from.zoom) ** (key.punch ? overshoot(t) : pos);
  // The office point at the centre of the screen.
  const centre = (c: Camera) => ({x: (design.width / 2 - c.x) / c.zoom, y: (design.height / 2 - c.y) / c.zoom});
  const [a, b] = [centre(from), centre(key.camera)];
  return {
    zoom,
    x: design.width / 2 - (a.x + (b.x - a.x) * pos) * zoom,
    y: design.height / 2 - (a.y + (b.y - a.y) * pos) * zoom,
  };
}
