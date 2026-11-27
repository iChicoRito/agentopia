export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

export type Camera = { x: number; y: number; zoom: number }; // screen offset of world (0,0), integer zoom

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z)));

/** Largest integer zoom at which the whole map fits the view (at least 1). */
export const fitZoom = (mapW: number, mapH: number, viewW: number, viewH: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(Math.min(viewW / mapW, viewH / mapH))));

/** New camera after zooming to `zoom` around screen point (sx, sy); offsets stay on whole screen pixels. */
export function zoomAt(cam: Camera, zoom: number, sx: number, sy: number): Camera {
  const z = clampZoom(zoom);
  const wx = (sx - cam.x) / cam.zoom;
  const wy = (sy - cam.y) / cam.zoom;
  return { zoom: z, x: Math.round(sx - wx * z), y: Math.round(sy - wy * z) };
}

/** Mouse notch size; touchpads send many small deltas that add up to this. */
const WHEEL_STEP = 100;

/** Zoom steps for a wheel event: deltas add up, one step per full notch (positive = zoom in). */
export function wheelZoom(acc: number, deltaY: number): { steps: number; acc: number } {
  const total = acc - deltaY;
  const steps = Math.trunc(total / WHEEL_STEP);
  return { steps, acc: total - steps * WHEEL_STEP };
}

/** Zoom buttons and keys: one whole step around the centre of the view (w x h screen pixels). */
export const zoomStep = (cam: Camera, delta: number, w: number, h: number): Camera => zoomAt(cam, cam.zoom + delta, w / 2, h / 2);

/** How quickly the camera catches up with a followed agent: smaller is snappier (ms). */
export const FOLLOW_TAU_MS = 90;

/** Camera offset that puts world point (wx, wy) in the middle of a vw x h view at this zoom. */
export function frameOn(cam: Camera, wx: number, wy: number, vw: number, vh: number): Camera {
  return { zoom: cam.zoom, x: Math.round(vw / 2 - wx * cam.zoom), y: Math.round(vh / 2 - wy * cam.zoom) };
}

/** Moves a camera toward a target camera at constant zoom; offsets stay whole pixels, and it snaps when within 1 px. */
export function easeCamera(cam: Camera, target: Camera, dtMs: number, tauMs = FOLLOW_TAU_MS): Camera {
  if (target.zoom !== cam.zoom) return target;
  const t = 1 - Math.exp(-Math.max(0, dtMs) / tauMs);
  // At least 1 px a frame, so rounding can never leave the camera short of the target.
  const step = (from: number, to: number) => {
    const gap = to - from;
    if (Math.abs(gap) < 1) return to;
    return from + Math.sign(gap) * Math.max(1, Math.abs(gap) * t);
  };
  return { zoom: cam.zoom, x: Math.round(step(cam.x, target.x)), y: Math.round(step(cam.y, target.y)) };
}
