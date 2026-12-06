import main from '../../data/beatmap.main.json' with {type: 'json'};
import cut60 from '../../data/beatmap.60.json' with {type: 'json'};
import cut15 from '../../data/beatmap.15.json' with {type: 'json'};
import composition from '../../data/composition.json' with {type: 'json'};
import type {BeatMap, CueRef, Cut, Stamp} from './types.ts';

// Through unknown: the main map's empty `pauses` list infers as never[] from the JSON.
const maps = {main, '60': cut60, '15': cut15} as unknown as Record<Cut, BeatMap>;

export function frameOfTime(seconds: number): number {
  return Math.round(seconds * 30);
}

export function getBeatMap(cut: Cut): BeatMap {
  return maps[cut];
}

/** The main end card continues beyond the measured soundtrack. */
export function compositionFrames(cut: Cut): number {
  return cut === 'main' ? composition.main : getBeatMap(cut).durationFrames;
}

export function beatAt(map: BeatMap, index: number) {
  return map.beats.find(beat => beat.index === index);
}

export function barAt(map: BeatMap, bar: number) {
  return map.beats.find(beat => beat.bar === bar && beat.beatInBar === 1);
}

export function sectionAt(map: BeatMap, id: string) {
  return map.sections.find(section => section.id === id);
}

export function hitAt(map: BeatMap, id: string) {
  return map.hits.find(hit => hit.id === id);
}

export function resolveCue(map: BeatMap, ref: CueRef): Stamp {
  let stamp: Stamp | undefined;
  switch (ref.kind) {
    case 'start': return {sample: 0, seconds: 0, frame: 0};
    case 'beat': stamp = beatAt(map, ref.index); break;
    case 'halfBeat': stamp = beatAt(map, ref.index)?.halfBeat; break;
    case 'bar': stamp = barAt(map, ref.bar); break;
    case 'barBeat': {
      const beat = map.beats.find(entry => entry.bar === ref.bar && entry.beatInBar === ref.beatInBar);
      stamp = ref.half ? beat?.halfBeat : beat;
      break;
    }
    case 'section': stamp = sectionAt(map, ref.id)?.start; break;
    case 'hit': stamp = hitAt(map, ref.id); break;
  }
  if (!stamp) {
    throw new Error(`Missing ${map.cut} cue ${JSON.stringify(ref)}`);
  }
  return stamp;
}

export function cueFrame(map: BeatMap, ref: CueRef): number {
  return resolveCue(map, ref).frame;
}

/** Frames of the curated drum hits for a cut, for the optional drum effects. */
export function percussion(map: BeatMap, kind: 'kick' | 'snare' | 'crash'): number[] {
  return map.hits
    .filter(hit => hit.kind === kind && hit.confidence !== 'low')
    .map(hit => hit.frame);
}
