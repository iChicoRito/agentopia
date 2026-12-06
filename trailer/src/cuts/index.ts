import {cueFrame, getBeatMap} from '../timing/map.ts';
import {cut15} from './cut15.ts';
import {cut60} from './cut60.ts';
import type {CutSegment, SegmentAnchor} from './types.ts';

export type {CutSegment, SceneId} from './types.ts';

const anchors: Record<'60' | '15', SegmentAnchor[]> = {'60': cut60, '15': cut15};

export function getCutSegments(cut: '60' | '15'): readonly CutSegment[] {
  const map = getBeatMap(cut);
  const scenes = anchors[cut];
  const starts = scenes.map(segment => cueFrame(map, segment.startRef));
  return scenes.map((segment, index) => {
    const startFrame = starts[index];
    const endFrame = starts[index + 1] ?? map.durationFrames;
    if (endFrame <= startFrame) throw new Error(`Empty scene ${segment.scene} in Cut${cut}`);
    return {...segment, playback: 'live', sourceStartFrame: 0, startFrame,
      durationInFrames: endFrame - startFrame};
  });
}
