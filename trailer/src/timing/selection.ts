import {getCutSegments} from '../cuts/index.ts';
import {CUES_03A} from '../kit/cues.ts';
import {getBeatMap} from './map.ts';
import type {Cue, CueRef, Cut} from './types.ts';

export function selectionCues(cut: Cut): Cue[] {
  const locks = CUES_03A.filter(cue => cue.id.startsWith('lock-'));
  const map = getBeatMap(cut);
  if (cut === 'main') {
    return locks.map(({id, bar, beatInBar}) => {
      const beat = map.beats.find(entry => entry.bar === bar && entry.beatInBar === beatInBar);
      if (!beat) throw new Error(`Unmapped selection ${id}`);
      return {id, ref: {kind: 'beat', index: beat.index}};
    });
  }

  const segment = getCutSegments(cut).find(entry => entry.scene === '03a');
  if (!segment) throw new Error(`Cut${cut} needs a model lineup segment`);
  const end = segment.startFrame + segment.durationInFrames;
  const beats = map.beats
    .filter(beat => beat.frame >= segment.startFrame && beat.frame < end)
    .slice(0, locks.length);
  if (beats.length !== locks.length) throw new Error(`Cut${cut} needs five selection beats`);
  return beats.map((beat, index) => {
    const ref: CueRef = {kind: 'beat', index: beat.index};
    return {id: locks[index].id, ref};
  });
}
