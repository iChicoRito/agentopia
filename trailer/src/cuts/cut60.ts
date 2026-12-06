import type {SegmentAnchor} from './types.ts';

export const cut60 = [
  {scene: '01', startRef: {kind: 'bar', bar: 5}},
  {scene: '02', startRef: {kind: 'bar', bar: 7}},
  {scene: '03a', startRef: {kind: 'bar', bar: 10}},
  {scene: '03b', startRef: {kind: 'bar', bar: 13}},
  // Part A of the Office Builder demo: bars 17-21 (221 frames, a 4-bar social excerpt).
  {scene: '04', startRef: {kind: 'bar', bar: 17}},
  // Part B: the office montage, bars 21-28 (388 frames, three offices).
  {scene: '04b', startRef: {kind: 'bar', bar: 21}},
  {scene: '06', startRef: {kind: 'bar', bar: 28}},
  // The full end card needs 90+ frames: bar 34 gives 194.
  {scene: '08', startRef: {kind: 'bar', bar: 34}},
] satisfies SegmentAnchor[];
