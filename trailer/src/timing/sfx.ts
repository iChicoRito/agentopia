import {beat, coldOpenCues} from '../effects/cues.ts';
import {selectionCues} from './selection.ts';
import {cueFrame, getBeatMap} from './map.ts';
import type {CueRef, Cut} from './types.ts';

export const MUSIC_GAIN = 0.67;
export const MUSIC_FILES: Record<Cut, string> = {
  main: 'audio/main.wav',
  '60': 'audio/cut-60.wav',
  '15': 'audio/cut-15.wav',
};

const sounds = {
  coin: {file: 'audio/sfx/coin.wav', volume: 0.063},
  select: {file: 'app/sounds/ui/tick.wav', volume: 0.063},
  'intro-tick': {file: 'app/sounds/ui/tick.wav', volume: 0.03},
  'intro-enter': {file: 'app/sounds/ui/tick.wav', volume: 0.05},
  whoosh: {file: 'audio/sfx/whoosh.wav', volume: 0.063},
  'level-up': {file: 'app/sounds/ui/complete.wav', volume: 0.063},
};
type Sound = keyof typeof sounds;
type SfxCue = {sound: Sound; id: string; ref: CueRef};
export type ScheduledSfx = SfxCue & {file: string; volume: number; frame: number};

const cues: Record<Cut, SfxCue[]> = {
  main: [
    {sound: 'coin', id: 'coin', ref: {kind: 'start'}},
    {sound: 'select', id: 'start-press', ref: coldOpenCues.startPress},
    // Scene 01 terminal: one UI tick per typed character, then Enter.
    {sound: 'intro-tick', id: 'intro-key-1', ref: beat(1, 3)},
    {sound: 'intro-tick', id: 'intro-key-2', ref: beat(1, 4)},
    {sound: 'intro-tick', id: 'intro-key-3', ref: beat(2, 1)},
    {sound: 'intro-tick', id: 'intro-key-4', ref: beat(2, 2)},
    {sound: 'intro-tick', id: 'intro-key-5', ref: beat(2, 3)},
    {sound: 'intro-tick', id: 'intro-key-6', ref: beat(2, 4)},
    {sound: 'intro-tick', id: 'intro-key-7', ref: beat(3, 1)},
    {sound: 'intro-tick', id: 'intro-key-8', ref: beat(3, 2)},
    {sound: 'intro-tick', id: 'intro-key-9', ref: beat(3, 3)},
    {sound: 'intro-enter', id: 'intro-enter', ref: beat(3, 4)},
    {sound: 'select', id: 'agents-start', ref: beat(16, 3)},
    {sound: 'whoosh', id: 'builder-whoosh', ref: beat(20)},
    {sound: 'whoosh', id: 'drop-whoosh', ref: {kind: 'hit', id: 'drop-pickup'}},
    {sound: 'whoosh', id: 'recap-whoosh', ref: beat(45)},
    {sound: 'level-up', id: 'card-level-up', ref: beat(46, 3)},
    {sound: 'level-up', id: 'end-level-up', ref: {kind: 'hit', id: 'end-accent'}},
  ],
  '60': [
    {sound: 'select', id: 'start-press', ref: beat(5, 3)},
    {sound: 'whoosh', id: 'break-whoosh', ref: {kind: 'hit', id: 'first-stop'}},
    {sound: 'level-up', id: 'cadence-level-up', ref: {kind: 'hit', id: 'cadence'}},
  ],
  '15': [
    {sound: 'select', id: 'start-press', ref: beat(61, 3)},
    {sound: 'whoosh', id: 'theme-whoosh', ref: {kind: 'bar', bar: 66}},
    {sound: 'level-up', id: 'cadence-level-up', ref: {kind: 'hit', id: 'tagline-3'}},
  ],
};

export function getSfxSchedule(cut: Cut): ScheduledSfx[] {
  const map = getBeatMap(cut);
  const selections: SfxCue[] = selectionCues(cut).map(({ref, id}) => ({
    ref, sound: 'select', id,
  }));
  return [...cues[cut], ...selections].map(cue => ({
    ...cue, ...sounds[cue.sound], frame: cueFrame(map, cue.ref),
  })).sort((a, b) => a.frame - b.frame);
}
