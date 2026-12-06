import strengths from '../../data/beat-strength.main.json' with {type: 'json'};
import type {BeatMap} from '../timing/types.ts';

/** Frames a pulse takes to settle back. A beat is about 14 frames at 130 BPM, so pulses never overlap. */
const SETTLE = 7;
/** Extra scale on the hardest beats; strength is squared so weak beats stay subtle. */
const MAX = 0.03;

/** The main trailer's heartbeat: the whole frame pops on each beat in proportion to how hard the beat hits. */
export const MAIN_BEAT_STRENGTH: readonly number[] = strengths;

/** Scale factor (1 = none) at a frame: a one-frame attack on the beat, then an ease back to 1. */
export function heartbeat(frame: number, map: BeatMap, strength: readonly number[]): number {
  let scale = 1;
  for (const [index, beat] of map.beats.entries()) {
    const age = frame - beat.frame;
    if (age < 0) break;
    if (age >= SETTLE) continue;
    const hit = strength[index] ?? 0;
    scale = Math.max(scale, 1 + MAX * hit * hit * (1 - age / SETTLE) ** 2);
  }
  return scale;
}
