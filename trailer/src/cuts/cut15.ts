import type {SegmentAnchor} from './types.ts';

export const cut15 = [
  {scene: '01', startRef: {kind: 'bar', bar: 61}},
  // Twelve destination beats: five lock beats, two robot reveals, the ready hit and stinger read.
  {scene: '03a', startRef: {kind: 'bar', bar: 62}},
  // One builder interaction bar (55 frames) then the office montage (55 frames).
  {scene: '04', startRef: {kind: 'bar', bar: 65}},
  {scene: '04b', startRef: {kind: 'bar', bar: 66}},
  {scene: '08', startRef: {kind: 'bar', bar: 67}},
] satisfies SegmentAnchor[];
