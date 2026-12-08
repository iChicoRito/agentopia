import type {SceneId} from '../types.ts';
import type {CueRef} from '../timing/types.ts';

/** A beat by bar and beat number, looked up in the map: main v2 bars are not all four beats long. */
/** The main trailer's Corporate HQ title screen (prompt-24); kept pure so tests can load it. */
export const TITLE_THEME = 'corporate';

export const beat = (bar: number, beatInBar = 1, half = false): CueRef => ({kind: 'barBeat', bar, beatInBar, half});
export const hit = (id: string): CueRef => ({kind: 'hit', id});
export const bar = (bar: number): CueRef => ({kind: 'bar', bar});
const section = (id: string): CueRef => ({kind: 'section', id});

/**
 * The main story order on the v2 track (prompt-23). Office Builder is two segments: its stinger covers bar 20, 04
 * Part A starts on bar 21 and 04b Part B on bar 28. The theme showcase starts on the music change (bar 32). The
 * recap flicker runs from bar 45 and the end card starts on bar 46 beat 3.
 */
export const mainSceneStarts = {
  '01': {kind: 'start'},
  '02': beat(6),
  '03a': beat(12),
  '03b': section('build'),
  '04': beat(21),
  '04b': beat(28),
  '06': section('drop-lead-in'),
  '07b': section('outro'),
  '08': beat(46, 3),
} satisfies Record<Exclude<SceneId, '05' | '07'>, CueRef>;

export const coldOpenCues = {
  crt: beat(1),
  crtFull: beat(1, 1, true),
  slam: hit('logo-slam'),
  startVisible: beat(5, 2),
  startPress: beat(5, 3),
  stingerStart: beat(5, 4),
  stingerCut: beat(6),
  stingerEnd: beat(6, 2),
} satisfies Record<string, CueRef>;

/** 07b opens on one office. The neighbours arrive as the shared camera pulls back. */
export const finaleCues = {
  'Central office': mainSceneStarts['07b'],
  'Upper-right office': beat(42, 3),
  'Upper-left office': beat(42, 4),
  'Lower-right office': beat(43),
  'Lower-left office': beat(43, 3),
  'Left office': beat(44),
  'Right office': beat(44, 2),
  'Top office': beat(44, 3),
  'Bottom office': beat(44, 4),
  cut: beat(45),
};

/** Overlays above the scene segments: the "50+ more themes" grid zoom-out and the recap flicker. */
export const overlayCues = {
  gridStart: beat(40),
  gridLabel: hit('final-hit'),
  gridEnd: section('outro'),
  recapStart: beat(45),
  recapEnd: beat(46, 3),
};
