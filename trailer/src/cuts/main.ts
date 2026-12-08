// One source of truth for the main cut's timeline: scene segments, the recap picks, the themed
// transitions and the overlay windows. The 16:9 trailer and the 9:16 vertical edition both
// resolve their cues through this module, so the two cuts cannot drift apart.
import {beat, coldOpenCues, mainSceneStarts, overlayCues, TITLE_THEME} from '../effects/cues.ts';
import {compositionFrames, cueFrame, getBeatMap} from '../timing/map.ts';
import type {BeatMap, CueRef} from '../timing/types.ts';
import type {SceneId} from '../types.ts';
import type {CutSegment} from './types.ts';

export type MainScene = keyof typeof mainSceneStarts;

/** The main story order. Office Builder is two segments; the grid and recap are overlays. */
export const MAIN_SCENES: readonly MainScene[] = ['01', '02', '03a', '03b', '04', '04b', '06', '07b', '08'];

export const MAIN_LABELS: Record<SceneId, string> = {
  '01': 'Cold Open', '02': 'Office Alive', '03a': 'Character Select', '03b': 'Agents at Work',
  '04': 'Office Builder', '04b': 'Office Montage', '05': 'Make It Yours', '06': 'Theme Blitz',
  '07': 'Taglines', '07b': 'Office Finale', '08': 'End Card',
};

// These segments end where an overlay takes over the screen: the theme grid after 06, the recap after 07b.
const OVERLAY_ENDS: Partial<Record<MainScene, CueRef>> = {'06': overlayCues.gridStart, '07b': overlayCues.recapStart};

const mainMap = getBeatMap('main');

/** Continuous main story segments: 0..2850 with no gaps. The vertical cut renders scenes under its overlays. */
export const mainSegments: CutSegment[] = MAIN_SCENES.map((scene, index) => {
  const startRef = mainSceneStarts[scene];
  const startFrame = cueFrame(mainMap, startRef);
  const next = MAIN_SCENES[index + 1];
  const endFrame = next ? cueFrame(mainMap, mainSceneStarts[next]) : compositionFrames('main');
  return {scene, startRef, startFrame, durationInFrames: endFrame - startFrame, playback: 'live', sourceStartFrame: 0};
});

/** The 16:9 trailer's segments, trimmed where the grid and recap overlays take over. */
export const trailerSegments: CutSegment[] = MAIN_SCENES.map((scene, index) => {
  const startRef = mainSceneStarts[scene];
  const startFrame = cueFrame(mainMap, startRef);
  const next = MAIN_SCENES[index + 1];
  const overlayEnd = OVERLAY_ENDS[scene];
  const endFrame = overlayEnd ? cueFrame(mainMap, overlayEnd)
    : next ? cueFrame(mainMap, mainSceneStarts[next]) : compositionFrames('main');
  return {scene, startRef, startFrame, durationInFrames: endFrame - startFrame, playback: 'live', sourceStartFrame: 0};
});

// The builder stinger fills bar 20, before Part A starts on bar 21.
export const builderStingerStart = cueFrame(mainMap, beat(20));
export const builderStingerEnd = cueFrame(mainMap, mainSceneStarts['04']);
/** The Office Builder (04a) keeps a third of the heartbeat, so the build stays easy to follow. */
export const builderEnd = cueFrame(mainMap, mainSceneStarts['04b']);
/** "CHOOSE YOUR THEMES" holds the quiet bar after the music change; the showcase starts on the pickup. */
export const themesCardStart = cueFrame(mainMap, mainSceneStarts['06']);
export const themesCardEnd = cueFrame(mainMap, beat(33));
export const BUILDER_PULSE = 1 / 3;

/** The main cut's themed stingers: [theme, start, cut, end] in absolute frames. */
export function mainTransitions(map: BeatMap) {
  const cue = (ref: CueRef) => cueFrame(map, ref);
  return [
    [TITLE_THEME, cue(coldOpenCues.stingerStart), cue(coldOpenCues.stingerCut), cue(coldOpenCues.stingerEnd)],
    ['arcade', cue(beat(11, 4)), cue(mainSceneStarts['03a']), cue(beat(12, 2))],
    ['command', cue(beat(16, 4)), cue(mainSceneStarts['03b']), cue(beat(17, 2))],
    ['circuit', cue(beat(27, 4)), cue(mainSceneStarts['04b']), cue(beat(28, 2))],
    // 04 and 06 open on an AnnounceStinger card instead of a themed wipe. Bar 41 has five beats.
    ['retro90s', cue(beat(41, 5)), cue(mainSceneStarts['07b']), cue(beat(42, 2))],
  ] as const;
}

/** One trailer moment per half-beat before the end card. */
export const RECAP_PICKS: readonly [MainScene, CueRef][] = [
  ['01', beat(4, 3)], ['01', {kind: 'hit', id: 'logo-slam'}], ['02', beat(7)], ['02', beat(10, 2)], ['03a', beat(14)],
  ['03b', beat(18)], ['04', beat(23)], ['04', beat(26)], ['04b', beat(29)], ['06', beat(35)], ['06', beat(38)],
  ['07b', beat(44, 4, true)],
];

export const mainTimeline = {
  map: mainMap,
  segments: mainSegments,
  trailerSegments,
  labels: MAIN_LABELS,
  transitions: mainTransitions(mainMap),
  recapPicks: RECAP_PICKS,
  builderStingerStart,
  builderStingerEnd,
  builderEnd,
  themesCardStart,
  themesCardEnd,
} as const;
