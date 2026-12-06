import {readFileSync, writeFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {getCutSegments} from '../../src/cuts/index.ts';
import type {SceneId} from '../../src/cuts/types.ts';
import {
  beat, coldOpenCues, finaleCues, mainSceneStarts, overlayCues,
} from '../../src/effects/cues.ts';
import {SCENE_CUES} from '../../src/kit/cues.ts';
import {SCENE_02_CUES} from '../../src/scenes/02/cues.ts';
import {SCENE_03B_CUES} from '../../src/scenes/03b/cues.ts';
import type {SceneCue} from '../../src/kit/types.ts';
import {compositionFrames, frameOfTime, getBeatMap, resolveCue} from '../../src/timing/map.ts';
import {selectionCues} from '../../src/timing/selection.ts';
import {getSfxSchedule} from '../../src/timing/sfx.ts';
import type {BeatMap, CueRef, Cut} from '../../src/timing/types.ts';

// The kit uses bundler-style TypeScript imports; this script runs directly in Node.
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});
const {BLITZ_SLOTS, CUT_THEMES} = await import('../../src/kit/blitz.ts');
resolver.deregister();

type VisualCue = {event: string; ref?: CueRef; frame?: number; scene?: SceneId; seconds?: number; anchorLabel?: string};
type HitRow = {
  event: string;
  audioSeconds: number;
  anchor: CueRef;
  anchorLabel: string;
  frame: number;
  scene?: SceneId;
};

function kitCueRef(cue: SceneCue): CueRef {
  if (cue.hit) return {kind: 'hit', id: cue.hit};
  if (cue.section) return {kind: 'section', id: cue.section};
  if (cue.bar === undefined) throw new Error(`Expected a bar for ${cue.id}`);
  return beat(cue.bar, cue.beatInBar, cue.half);
}

function anchorLabel(map: BeatMap, ref: CueRef): string {
  if (ref.kind === 'start') return 'Composition start';
  if (ref.kind === 'hit' || ref.kind === 'section') return ref.id;
  if (ref.kind === 'bar') return `Bar ${ref.bar}`;
  if (ref.kind === 'barBeat') return `Bar ${ref.bar}, beat ${ref.beatInBar}${ref.half ? ' + ½' : ''}`;
  if (ref.kind === 'beat' || ref.kind === 'halfBeat') {
    const point = map.beats.find(entry => entry.index === ref.index);
    if (!point) throw new Error(`Missing source beat ${ref.index}`);
    return `Bar ${point.bar}, beat ${point.beatInBar}${ref.kind === 'halfBeat' ? ' + ½' : ''}`;
  }
  throw new Error('Unknown anchor');
}

function rowsFromRecord(record: Record<string, CueRef>, scene?: SceneId): VisualCue[] {
  return Object.entries(record).map(([event, ref]) => ({event, ref, scene}));
}

function cutSegment(cut: '60' | '15', scene: SceneId, minDuration = 0) {
  return getCutSegments(cut).find(segment => segment.scene === scene && segment.durationInFrames >= minDuration);
}

/** Cut-resolved ThemeBlitz changes: one theme per destination beat. */
function cutThemeCues(cut: '60' | '15'): VisualCue[] {
  const map = getBeatMap(cut);
  const segment = cutSegment(cut, '06');
  if (!segment) return [];
  const end = segment.startFrame + segment.durationInFrames;
  return map.beats
    .filter(beat => beat.frame >= segment.startFrame && beat.frame < end)
    .map((beat, index) => ({
      event: `Theme: ${CUT_THEMES[index % CUT_THEMES.length].label}`,
      ref: {kind: 'beat' as const, index: beat.index},
      scene: '06' as const,
    }));
}

function mainVisuals(): VisualCue[] {
  return [
    ...Object.entries(mainSceneStarts).map(([scene, ref]) => ({
      event: `Scene ${scene} starts`, scene: scene as SceneId, ref,
    })),
    ...rowsFromRecord(coldOpenCues, '01'),
    ...rowsFromRecord(finaleCues, '07b'),
    ...rowsFromRecord(overlayCues),
    ...SCENE_02_CUES.map(({id, ref}) => ({event: id, ref, scene: '02' as const})),
    ...SCENE_03B_CUES.map(({id, ref}) => ({event: id, ref, scene: '03b' as const})),
    ...Object.entries(SCENE_CUES).flatMap(([id, cues]) =>
      cues
        // The trademark is always visible and Hold marks no change, so neither is a hit.
        .filter(cue => cue.id !== 'trademark' && cue.id !== 'release' && cue.id !== 'hold' && cue.id !== '04b-cut')
        .map(cue => ({
          event: cue.id, ref: kitCueRef(cue),
          scene: (id === '04a' ? '04' : id.startsWith('06-') ? '06' : id) as SceneId,
        }))),
    ...BLITZ_SLOTS.map(slot => ({
      event: `Theme: ${slot.label}`,
      ref: beat(slot.bar, slot.beatInBar, slot.half),
      scene: '06' as const,
    })),
  ];
}

/** Cut roster groups and the ready hit: destination beats 6, 7 and 9 of the 03a window. */
function cutRosterCues(cut: '60' | '15'): VisualCue[] {
  const map = getBeatMap(cut);
  const segment = cutSegment(cut, '03a');
  if (!segment) return [];
  const end = segment.startFrame + segment.durationInFrames;
  const beats = map.beats.filter(beat => beat.frame >= segment.startFrame && beat.frame < end);
  return ([
    [5, 'robot-pair-1'], [6, 'robot-pair-2'], [8, 'ready'],
  ] as const).flatMap(([index, event]) => {
    const beat = beats[index];
    return beat ? [{event, ref: {kind: 'beat' as const, index: beat.index}, scene: '03a' as const}] : [];
  });
}

function cutVisuals(cut: '60' | '15'): VisualCue[] {
  return [
    ...getCutSegments(cut).map(segment => ({
      event: `Scene ${segment.scene} starts`, scene: segment.scene, ref: segment.startRef,
    })),
    ...selectionCues(cut).map(({id, ref}) => ({event: id, ref, scene: '03a' as const})),
    ...cutRosterCues(cut),
    {event: 'START appears', scene: '01', ref: beat(cut === '60' ? 5 : 61, 2)},
    {event: 'START press', scene: '01', ref: beat(cut === '60' ? 5 : 61, 3)},
    ...cutThemeCues(cut),
    ...(cut === '60' ? [
      {event: 'Break stinger cut', ref: {kind: 'hit' as const, id: 'first-stop'}},
      {event: 'End-card cadence pulse', scene: '08' as const, ref: {kind: 'hit' as const, id: 'cadence'}},
    ] : [
      {event: 'End-card cadence pulse', scene: '08' as const, ref: {kind: 'hit' as const, id: 'tagline-3'}},
    ]),
  ];
}

/** Edit points for the soundtrack ring-out and the silent end card. */
function endingRows(map: BeatMap): VisualCue[] {
  const {ending} = map;
  if (!ending) throw new Error('The main map has no ending');
  const last = compositionFrames('main') - 1;
  return [
    {event: 'Music: the end hit has rung out', frame: ending.fadeStart.frame, seconds: ending.fadeStart.seconds,
      anchorLabel: 'ending', scene: '08'},
    {event: 'Soundtrack ends and the silent end card continues', frame: ending.end.frame, seconds: ending.end.seconds,
      anchorLabel: 'ending', scene: '08'},
    {event: 'Last video frame', frame: last, seconds: last / 30, anchorLabel: 'composition end', scene: '08'},
  ];
}

function listHits(cut: Cut): HitRow[] {
  const map = getBeatMap(cut);
  const cues = [
    ...map.hits.filter(hit => hit.confidence !== 'low').map(hit => ({
      event: (hit.kind === 'kick' || hit.kind === 'snare' || hit.kind === 'crash')
        ? `Drum hit (${hit.kind}), confirm by ear: ${hit.id}`
        : `Audio: ${hit.id}`,
      ref: {kind: 'hit' as const, id: hit.id},
    })),
    ...(cut === 'main' ? [...mainVisuals(), ...endingRows(map)] : cutVisuals(cut)),
    ...getSfxSchedule(cut).map(cue => ({
      event: `SFX: ${cue.id}`, ref: cue.ref, scheduledFrame: cue.frame,
    })),
  ];
  return cues.map((cue): HitRow => {
    const scene = 'scene' in cue ? {scene: cue.scene} : {};
    if (cue.ref) {
      const stamp = resolveCue(map, cue.ref);
      const expected = frameOfTime(stamp.seconds);
      const scheduled = 'scheduledFrame' in cue ? cue.scheduledFrame : stamp.frame;
      if (scheduled < 0 || scheduled >= map.durationFrames || Math.abs(expected - scheduled) > 1) {
        throw new Error(`${cut} ${cue.event}: expected frame ${expected}, got ${scheduled}`);
      }
      return {event: cue.event, audioSeconds: stamp.seconds, anchor: cue.ref,
        anchorLabel: anchorLabel(map, cue.ref), frame: scheduled, ...scene};
    }
    // A sampled montage slot that falls on end-1 has no beat reference of its own.
    const frame = (cue as VisualCue).frame;
    if (frame === undefined || frame < 0 || frame >= compositionFrames(cut)) {
      throw new Error(`${cut} ${cue.event}: missing frame`);
    }
    const {seconds, anchorLabel: label} = cue as VisualCue;
    return {event: cue.event, audioSeconds: seconds ?? frame / 30,
      anchor: {kind: 'start'}, anchorLabel: label ?? 'Destination slot', frame, ...scene};
  }).sort((a, b) => a.frame - b.frame || a.event.localeCompare(b.event, 'en'));
}

const check = process.argv.includes('--check');
const data = new URL('../../data/', import.meta.url);
function output(name: string, content: string) {
  const file = new URL(name, data);
  if (check) {
    if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== content) {
      throw new Error(`${name} is stale. Run node scripts/audio/hits.ts`);
    }
  } else {
    writeFileSync(file, content, 'utf8');
  }
}

function eventLabel(row: HitRow) {
  const prefix = row.scene && row.event.startsWith(row.scene + '-') ? row.scene.length + 1 : 0;
  const event = row.event.slice(prefix);
  if (event.startsWith('Theme:') || /[.!?]$/.test(event)) return event;
  return event
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(?<=[A-Za-z])-(?=[A-Za-z])/g, ' ')
    .replace(/^(.)/, letter => letter.toUpperCase())
    .replace(/\bcrt\b/gi, 'CRT');
}

const markdown = [
  '# Trailer hit lists',
  '',
  'Times are relative to the audio for each cut. Frames are zero-based at 30 fps.',
  '',
];
for (const cut of ['main', '60', '15'] as const) {
  const rows = listHits(cut);
  output(`hits.${cut}.json`, JSON.stringify(rows, null, 2) + '\n');
  markdown.push(
    `## ${cut === 'main' ? 'Main' : `Cut${cut}`}`,
    '',
    '| Event | Audio time (s) | Beat or accent | Frame |',
    '| --- | ---: | --- | ---: |',
    ...rows.map(row => `| ${row.scene ? `${row.scene} · ` : ''}${eventLabel(row).replaceAll('|', '\\|')} | ${row.audioSeconds.toFixed(3)} | ${row.anchorLabel} | ${row.frame} |`),
    '',
  );
  console.log(`${cut}: ${rows.length} timed events`);
}
output('hits.md', markdown.join('\n'));
