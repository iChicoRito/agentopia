// Beat-locked walking: one tile step per half-beat, arriving on a beat (master plan resolution 3).
import type { BeatMap } from "../timing/types.ts";
import type { Facing, Tile } from "./types.ts";

export type WalkSchedule = { steps: number[]; start: number; arrival: number };

/**
 * Step times for a path whose last tile must be reached on `arrivalBeatIndex`.
 * The half-beat timeline alternates beat and half-beat stamps; take the N intervals that end
 * at the arrival, so each tile step is one half-beat (about 6.923 frames at 130 BPM).
 */
export function walkSchedule(map: BeatMap, path: Tile[], arrivalBeatIndex: number): WalkSchedule {
  const moves = path.length - 1;
  if (moves <= 0) throw new Error("a walk needs at least two tiles");
  const arrivalPos = map.beats.findIndex((beat) => beat.index === arrivalBeatIndex);
  if (arrivalPos < 0) throw new Error(`beat ${arrivalBeatIndex} is not in the ${map.cut} map`);
  const arrivalFrame = map.beats[arrivalPos].frame;
  const timeline: number[] = [];
  for (const beat of map.beats) {
    timeline.push(beat.frame);
    if (beat.halfBeat) timeline.push(beat.halfBeat.frame);
  }
  const arrivalAt = timeline.lastIndexOf(arrivalFrame);
  const steps: number[] = [];
  if (arrivalAt >= moves) {
    steps.push(...timeline.slice(arrivalAt - moves, arrivalAt + 1));
  } else {
    // Near the start of the track there are fewer half-beats than moves: keep the beat-locked
    // cadence (about 6.923 frames) and back-calculate a start before the first mapped beat.
    const cadence = 900 / map.tempoBpm; // a half-beat in frames at 30 fps
    for (let k = 0; k <= moves; k++) steps.push(Math.round(arrivalFrame - (moves - k) * cadence));
  }
  return { steps, start: steps[0], arrival: steps[steps.length - 1] };
}

export function facingBetween(from: Tile, to: Tile): Facing {
  if (to.tx > from.tx) return "se";
  if (to.tx < from.tx) return "nw";
  if (to.ty > from.ty) return "sw";
  return "ne";
}

export type WalkPose = {
  tx: number;
  ty: number;
  facing: Facing;
  /** The step being walked (0-based); -1 before the walk starts. */
  stepIndex: number;
  walking: boolean;
};

/** Continuous position between step tiles; the actor is exactly on a tile at each step time. */
export function walkPose(schedule: WalkSchedule, path: Tile[], frame: number): WalkPose {
  const { steps } = schedule;
  const last = steps.length - 1;
  if (frame <= steps[0]) {
    return { tx: path[0].tx, ty: path[0].ty, facing: facingBetween(path[0], path[1]), stepIndex: -1, walking: false };
  }
  if (frame >= steps[last]) {
    const end = path[last];
    return {
      tx: end.tx,
      ty: end.ty,
      facing: facingBetween(path[last - 1], end),
      stepIndex: last - 1,
      walking: false,
    };
  }
  let k = 0;
  while (k < last - 1 && steps[k + 1] <= frame) k++;
  const from = path[k];
  const to = path[k + 1];
  const span = Math.max(1, steps[k + 1] - steps[k]);
  const t = (frame - steps[k]) / span;
  return {
    tx: from.tx + (to.tx - from.tx) * t,
    ty: from.ty + (to.ty - from.ty) * t,
    facing: facingBetween(from, to),
    stepIndex: k,
    walking: true,
  };
}
