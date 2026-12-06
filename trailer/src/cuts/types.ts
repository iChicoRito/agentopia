import type {CueRef} from '../timing/types.ts';

export type SceneId = '01' | '02' | '03a' | '03b' | '04' | '04b' | '05' | '06' | '07' | '07b' | '08';
export type SegmentAnchor = {scene: SceneId; startRef: CueRef};
export type CutSegment = SegmentAnchor & {
  playback: 'live' | 'excerpt' | 'still';
  sourceStartFrame: number;
  startFrame: number;
  durationInFrames: number;
};
