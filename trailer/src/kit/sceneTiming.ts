import { cueFrame, type BeatMap } from "../timing/index.ts";
import type { ResolvedCue, SceneCue } from "./types.ts";

/**
 * Resolve a bar/beat, hit or section cue through W3's timing module.
 * The result is an absolute main-map frame; scenes subtract SceneProps.startFrame once.
 */
export function cueFrameOf(map: BeatMap, cue: SceneCue): number {
  if (cue.hit) return cueFrame(map, { kind: "hit", id: cue.hit });
  if (cue.section) return cueFrame(map, { kind: "section", id: cue.section });
  if (cue.bar === undefined) {
    throw new Error(`Cue ${cue.id} has no bar, hit or section`);
  }
  if (cue.beatInBar === undefined) {
    return cueFrame(map, { kind: "bar", bar: cue.bar });
  }
  const beat = map.beats.find(
    (candidate) => candidate.bar === cue.bar && candidate.beatInBar === cue.beatInBar,
  );
  if (!beat) {
    throw new Error(`Cue ${cue.id} has no beat ${cue.bar}.${cue.beatInBar}`);
  }
  return cueFrame(map, cue.half ? { kind: "halfBeat", index: beat.index } : { kind: "beat", index: beat.index });
}

export function resolveCues(map: BeatMap, cues: readonly SceneCue[]): ResolvedCue[] {
  return cues.map((cue) => ({ id: cue.id, frame: cueFrameOf(map, cue) }));
}

export function cueById(cues: readonly ResolvedCue[], id: string): number {
  const cue = cues.find((candidate) => candidate.id === id);
  if (!cue) throw new Error(`Missing cue ${id}`);
  return cue.frame;
}

/**
 * Destination-map cue slots for a reused scene excerpt: every beat and half-beat
 * in [startFrame, startFrame+duration), sampled evenly to `count` cues. Used for
 * the 60 s and 15 s cuts, whose maps do not contain the main bar numbers.
 */
export function cutCueFrames(
  map: BeatMap,
  startFrame: number,
  durationInFrames: number,
  count: number,
): number[] {
  const end = startFrame + durationInFrames;
  const frames = new Set<number>([startFrame]);
  for (const beat of map.beats) {
    if (beat.frame >= startFrame && beat.frame < end) {
      frames.add(beat.frame);
      if (beat.halfBeat) frames.add(beat.halfBeat.frame);
    }
  }
  frames.add(end - 1);
  const ordered = [...frames].filter((frame) => frame >= startFrame && frame < end).sort((a, b) => a - b);
  if (ordered.length === 0) return Array.from({length: count}, (_, index) => startFrame + index);
  if (count <= 1) return [ordered[0]];
  return Array.from({length: count}, (_, index) => ordered[Math.round((index * (ordered.length - 1)) / (count - 1))]);
}
