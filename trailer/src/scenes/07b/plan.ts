// Scene 07b starts on one office. Eight neighbours fill a 3×3 isometric grid as the camera pulls back.
import {finaleCues} from "../../effects/cues.ts";
import {DESIGN_H, DESIGN_W} from "../../office/camera.ts";
import {tileToScreen} from "../../office/iso.ts";
import type {Camera} from "../../office/types.ts";
import type {CueRef} from "../../timing/types.ts";
import type {Background} from "../../../../src/office/backgrounds";

/** Spacing between office centres in tiles. Each reused map is at most 16 tiles a side. */
const BLOCK = 21;

export type Plot = {office: string; block: [number, number]; leads: number; helpers: number; at: CueRef};

/** The centre office first, then the neighbours in the order the zoom-out reaches them. In iso, block (0,-1) is
 * up-right, (-1,0) up-left, (1,-1) right, (-1,1) left, (1,0) down-right and (0,1) down-left of the centre. */
export const NEIGHBOURHOOD: readonly Plot[] = [
  {office: "Research Library", block: [0, 0], leads: 4, helpers: 4, at: finaleCues["Central office"]},
  {office: "Design Studio", block: [0, -1], leads: 2, helpers: 2, at: finaleCues["Upper-right office"]},
  {office: "Garage Startup", block: [-1, 0], leads: 2, helpers: 1, at: finaleCues["Upper-left office"]},
  {office: "Zen Retreat", block: [1, 0], leads: 2, helpers: 2, at: finaleCues["Lower-right office"]},
  {office: "QA Test Lab", block: [0, 1], leads: 2, helpers: 2, at: finaleCues["Lower-left office"]},
  {office: "Maker Workshop", block: [-1, 1], leads: 2, helpers: 2, at: finaleCues["Left office"]},
  {office: "Corner Cafe", block: [1, -1], leads: 2, helpers: 2, at: finaleCues["Right office"]},
  {office: "Corner Cafe", block: [-1, -1], leads: 2, helpers: 2, at: finaleCues["Top office"]},
  {office: "Garage Startup", block: [1, 1], leads: 2, helpers: 1, at: finaleCues["Bottom office"]},
];

/** The backdrop pattern the neighbourhood starts on, then one more per office that pops up. */
export const BACKDROPS: readonly Background[] = ([
  ["blueprint", "night"], ["dots", "violet"], ["circuit", "teal"], ["skyline", "ocean"],
  ["topography", "forest"], ["stars", "plum"], ["waves", "teal"], ["terminal", "night"], ["confetti", "wine"],
] as const).map(([pattern, tint]) => ({pattern, tint, motion: "slow"}) as Background);

/** Zoom on the centre office at the start, and over the whole neighbourhood at the cut. */
const ZOOM_FROM = 1.5;
const ZOOM_TO = 0.48;

/** Ease in across the shot so the camera is still pulling back on the last frame. */
export function zoomAt(frame: number, length: number): number {
  const t = Math.max(0, Math.min(1, frame / Math.max(1, length - 1)));
  return ZOOM_FROM + (ZOOM_TO - ZOOM_FROM) * t ** 1.35;
}

/** The office's top-left tile on the shared grid: centred in its plot. */
export function officeOrigin(plot: Plot, size: {width: number; height: number}): [number, number] {
  return [plot.block[0] * BLOCK + Math.floor((BLOCK - size.width) / 2), plot.block[1] * BLOCK + Math.floor((BLOCK - size.height) / 2)];
}

/** A plot's middle, in world px (design px at zoom 1). */
export function plotCentre(plot: Plot): {x: number; y: number} {
  return tileToScreen((plot.block[0] + 0.5) * BLOCK, (plot.block[1] + 0.5) * BLOCK);
}

/** The camera that keeps the centre plot in the middle of the 960x540 canvas at `zoom`. Walls stand 64 px above the
 * floor, so the point it centres is a little above the plot's middle. */
export function cameraFor(zoom: number): Camera {
  const centre = plotCentre(NEIGHBOURHOOD[0]);
  return {zoom, x: DESIGN_W / 2 - centre.x * zoom, y: DESIGN_H / 2 - (centre.y - 24) * zoom};
}
