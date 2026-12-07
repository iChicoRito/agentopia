/** Pure timing for the main end card (scene 08): the stepped flip slowdown, the backdrop and the golden-accent effects. */

import { SHOWCASE_BACKDROP } from "../../kit/blitz.ts";
import type { ThemeLayer } from "../../kit/types.ts";

/** The end-card backdrop: the social cuts use the gradient, the main flip uses the showcase backdrop, golden uses the moving matched scene. */
export function endCardLayer(main: boolean, flipping: boolean): ThemeLayer {
  if (!main) return "gradient";
  return flipping ? SHOWCASE_BACKDROP : "moving-matched";
}

/** The flip's stepped slowdown starts at 1:25.5; the scene derives the frame with `frameOfTime`. */
export const FLIP_SLOW_SECONDS = 85.5;

/**
 * Frame holds for the last themes before golden, 41 frames in total (1:25.500 to the accent).
 * Every remaining theme visibly lingers instead of changing every frame.
 */
export const SLOW_HOLDS = [3, 3, 3, 4, 4, 5, 5, 6, 8] as const;

/** The white flash covers the golden accent for 5 frames (167 ms), from 0.9 to 0. */
export const GOLDEN_FLASH_FRAMES = 5;
export const GOLDEN_FLASH_OPACITY = 0.9;

/** The two-pulse "lub-dub" heartbeat on the golden accent. */
export const HEARTBEAT_FIRST = { amount: 0.05, frames: 7 } as const;
export const HEARTBEAT_SECOND = { amount: 0.03, frames: 7, delay: 7 } as const;

/**
 * The theme index at an absolute frame. The flip is linear until `slowFrom`, then steps through
 * the last `SLOW_HOLDS.length` themes, each held for its listed frames, and lands on the last index
 * when the accent arrives. The step is monotone; the jump at `slowFrom` is the deliberate skip that
 * buys the linger time.
 */
export function flipIndexAt(abs: number, card: number, accent: number, count: number, slowFrom: number): number {
  if (abs <= card) return 0;
  if (abs >= accent) return count - 1;
  if (abs < slowFrom) {
    return Math.min(count - 1, Math.floor(((abs - card) * count) / (accent - card)));
  }
  const first = count - SLOW_HOLDS.length;
  let end = slowFrom;
  for (let i = 0; i < SLOW_HOLDS.length; i++) {
    end += SLOW_HOLDS[i];
    if (abs < end) return Math.min(count - 1, first + i);
  }
  return count - 1;
}

function pulse(age: number, frames: number, amount: number): number {
  return age >= 0 && age < frames ? amount * (1 - age / frames) ** 2 : 0;
}

/** Root scale factor for the end-card heartbeat: a strong pulse on the accent, then a lighter echo. */
export function heartbeatScaleAt(abs: number, accent: number): number {
  const first = pulse(abs - accent, HEARTBEAT_FIRST.frames, HEARTBEAT_FIRST.amount);
  const second = pulse(abs - accent - HEARTBEAT_SECOND.delay, HEARTBEAT_SECOND.frames, HEARTBEAT_SECOND.amount);
  return 1 + Math.max(first, second);
}
