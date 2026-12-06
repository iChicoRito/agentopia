import {useEffect} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useDelayRender} from 'remotion';
import {getCutSegments, type CutSegment} from './cuts';
import {DrumLayer, drumKick, PixelText} from './effects';
import {heartbeat, MAIN_BEAT_STRENGTH} from './effects/heartbeat';
import {coldOpenCues, hit, mainSceneStarts, overlayCues, beat} from './effects/cues';
import {KitStinger} from './kit/KitStinger';
import AnnounceStinger from './scenes/shared/AnnounceStinger';
import OfficeAlive from './scenes/02-OfficeAlive';
import AgentsAtWork from './scenes/03b-AgentsAtWork';
import OfficeBuilder from './scenes/04a-OfficeBuilder';
import OfficeMontage from './scenes/04b-OfficeMontage';
import CharacterSelect from './scenes/CharacterSelect';
import ColdOpen, {TITLE_THEME} from './scenes/ColdOpen';
import EndCard from './scenes/EndCard';
import ThemeBlitz from './scenes/ThemeBlitz';
import ThemeGrid from './scenes/ThemeGrid';
import OfficeFinale from './scenes/07b-OfficeFinale';
import {BeatMarker, compositionFrames, cueFrame, getBeatMap, getSfxSchedule, MUSIC_FILES, MUSIC_GAIN, percussion} from './timing';
import type {CueRef} from './timing/types';
import type {Cut, Scene, SceneId, SceneProps, TrailerProps} from './types';

const scenes: Partial<Record<SceneId, Scene>> = {
  '01': ColdOpen, '02': OfficeAlive, '03a': CharacterSelect, '03b': AgentsAtWork,
  '04': OfficeBuilder, '04b': OfficeMontage, '06': ThemeBlitz,
  '07b': OfficeFinale, '08': EndCard,
};

const labels: Record<SceneId, string> = {
  '01': 'Cold Open', '02': 'Office Alive', '03a': 'Character Select', '03b': 'Agents at Work',
  '04': 'Office Builder', '04b': 'Office Montage', '05': 'Make It Yours', '06': 'Theme Blitz',
  '07': 'Taglines', '07b': 'Office Finale', '08': 'End Card',
};

const mainMap = getBeatMap('main');
type MainScene = keyof typeof mainSceneStarts;
const MAIN_SCENES: readonly MainScene[] = ['01', '02', '03a', '03b', '04', '04b', '06', '07b', '08'];
// These segments end where an overlay takes over the screen: the theme grid after 06, the recap after 07b.
const OVERLAY_ENDS: Partial<Record<MainScene, CueRef>> = {'06': overlayCues.gridStart, '07b': overlayCues.recapStart};
const mainSegments: CutSegment[] = MAIN_SCENES.map((scene, index) => {
  const startRef = mainSceneStarts[scene];
  const startFrame = cueFrame(mainMap, startRef);
  const next = MAIN_SCENES[index + 1];
  const overlayEnd = OVERLAY_ENDS[scene];
  const endFrame = overlayEnd ? cueFrame(mainMap, overlayEnd)
    : next ? cueFrame(mainMap, mainSceneStarts[next]) : compositionFrames('main');
  return {scene, startRef, startFrame, durationInFrames: endFrame - startFrame, playback: 'live', sourceStartFrame: 0};
});

// The builder stinger fills bar 20, before Part A starts on bar 21.
const builderStingerStart = cueFrame(mainMap, beat(20));
const builderStingerEnd = cueFrame(mainMap, mainSceneStarts['04']);
/** The Office Builder (04a) keeps a third of the heartbeat, so the build stays easy to follow. */
const builderEnd = cueFrame(mainMap, mainSceneStarts['04b']);
/** "CHOOSE YOUR THEMES" holds the quiet bar after the music change; the showcase starts on the pickup (prompt-24). */
const themesCardStart = cueFrame(mainMap, mainSceneStarts['06']);
const themesCardEnd = cueFrame(mainMap, beat(33));
const BUILDER_PULSE = 1 / 3;

function MissingScene({scene}: {scene: SceneId}) {
  return <AbsoluteFill style={{background: '#1d122b', alignItems: 'center', justifyContent: 'center'}}>
    <PixelText text={`PLACEHOLDER: ${scene} ${labels[scene]}`} scale={3} />
  </AbsoluteFill>;
}

function SceneArtwork({scene, ...props}: SceneProps & {scene: SceneId}) {
  const Component = scenes[scene];
  return Component ? <Component {...props} /> : <MissingScene scene={scene} />;
}

/** Recap flicker (prompt-23): one trailer moment per half-beat before the end card. Each flash mounts its scene live
 * at that moment, so it keeps its own particles and effects. */
const RECAP_PICKS: readonly [MainScene, CueRef][] = [
  ['01', beat(4, 3)], ['01', hit('logo-slam')], ['02', beat(7)], ['02', beat(10, 2)], ['03a', beat(14)],
  ['03b', beat(18)], ['04', beat(23)], ['04', beat(26)], ['04b', beat(29)], ['06', beat(35)], ['06', beat(38)],
  ['07b', beat(44, 4, true)],
];

function Recap() {
  const start = cueFrame(mainMap, overlayCues.recapStart);
  const end = cueFrame(mainMap, overlayCues.recapEnd);
  const slots = mainMap.beats.flatMap(({frame, halfBeat}) => halfBeat ? [frame, halfBeat.frame] : [frame])
    .filter(at => at >= start && at < end);
  if (slots.length !== RECAP_PICKS.length) throw new Error(`The recap has ${slots.length} half-beats for ${RECAP_PICKS.length} picks`);
  return <>{RECAP_PICKS.map(([scene, ref], index) => {
    const segment = mainSegments.find(entry => entry.scene === scene)!;
    const at = cueFrame(mainMap, ref) - segment.startFrame;
    return <Sequence key={index} from={slots[index] - start} durationInFrames={(slots[index + 1] ?? end) - slots[index]}>
      <Sequence from={-at}>
        <SceneArtwork scene={scene} cut="main" startFrame={segment.startFrame}
          durationInFrames={segment.durationInFrames} recap />
      </Sequence>
    </Sequence>;
  })}</>;
}

function Segment({segment, cut}: {segment: CutSegment; cut: Cut}) {
  if (segment.playback !== 'live') {
    throw new Error(`Cut segment ${segment.scene} must be live`);
  }
  return <SceneArtwork scene={segment.scene} cut={cut} startFrame={segment.startFrame}
    durationInFrames={segment.durationInFrames} />;
}

function SceneOverlays({cut, segments}: {cut: Cut; segments: readonly CutSegment[]}) {
  const map = getBeatMap(cut);
  const cue = (ref: CutSegment['startRef']) => cueFrame(map, ref);
  const frame = useCurrentFrame();
  const transitions = cut === 'main' ? [
    [TITLE_THEME, cue(coldOpenCues.stingerStart), cue(coldOpenCues.stingerCut), cue(coldOpenCues.stingerEnd)],
    ['arcade', cue(beat(11, 4)), cue(mainSceneStarts['03a']), cue(beat(12, 2))],
    ['command', cue(beat(16, 4)), cue(mainSceneStarts['03b']), cue(beat(17, 2))],
    ['circuit', cue(beat(27, 4)), cue(mainSceneStarts['04b']), cue(beat(28, 2))],
    // 04 and 06 open on an AnnounceStinger card instead of a themed wipe. Bar 41 has five beats.
    ['retro90s', cue(beat(41, 5)), cue(mainSceneStarts['07b']), cue(beat(42, 2))],
  ] as const : [];
  const cutTransitions = cut === 'main' ? [] : segments.slice(1).filter(segment => segment.scene !== '08').map((segment, i) => {
    const point = cue(segment.startRef);
    const before = map.beats.findLast(beat => beat.frame < point)?.frame ?? 0;
    const after = map.beats.find(beat => beat.frame > point)?.frame ?? point + 1;
    return [['arcade', 'command', 'skycampus', 'retro90s'][i % 4], before, point, after] as const;
  });
  const cut60Break = cut === '60' && map.hits.some(event => event.id === 'first-stop')
    ? cue(hit('first-stop')) : undefined;
  const breakStart = cut60Break === undefined ? undefined : map.beats.findLast(event => event.frame < cut60Break)?.frame;
  const breakEnd = cut60Break === undefined ? undefined : map.beats.find(event => event.frame > cut60Break)?.frame;
  const selected = [...transitions, ...cutTransitions].findLast(([, start,, end]) => frame >= start && frame < end);
  return <>
    {selected && <KitStinger theme={selected[0]} startFrame={selected[1]} cutFrame={selected[2]} endFrame={selected[3]} />}
    {cut60Break !== undefined && breakStart !== undefined && breakEnd !== undefined &&
      frame >= breakStart && frame < breakEnd &&
      <KitStinger theme="nightshift" startFrame={breakStart} cutFrame={cut60Break} endFrame={breakEnd} />}
  </>;
}

export function Trailer({cut, beatMarker}: TrailerProps & {cut: Cut}) {
  const map = getBeatMap(cut);
  const segments = cut === 'main' ? mainSegments : getCutSegments(cut);
  const frame = useCurrentFrame();
  const kicks = percussion(map, 'kick');
  const bump = drumKick(frame, kicks);
  const bumped = bump.x !== 0 || bump.y !== 0;
  // Main: the whole frame pops on every beat by how hard it hits, scaled from the centre on whole output pixels.
  const pulse = cut === 'main' ? heartbeat(frame, map, MAIN_BEAT_STRENGTH) - 1 : 0;
  const building = frame >= builderStingerEnd && frame < builderEnd;
  const zoom = (bumped ? 2.006 : 2) * (1 + pulse * (building ? BUILDER_PULSE : 1));
  const moved = bumped || zoom !== 2;
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  useEffect(() => {
    const handle = delayRender('Loading Inter for the trailer');
    document.fonts.load('16px "Inter Variable"')
      .then(() => continueRender(handle), error => cancelRender(error));
    return () => continueRender(handle);
  }, [delayRender, continueRender, cancelRender]);

  return <AbsoluteFill style={{backgroundColor: '#000'}}>
    <Audio src={staticFile(MUSIC_FILES[cut])} from={0} playbackRate={1} volume={MUSIC_GAIN} />
    {getSfxSchedule(cut).map(({id, frame, file, volume}) =>
      <Audio key={id} src={staticFile(file)} from={frame} volume={volume} />)}
    <div className="trailer-design" style={moved
      ? {transform: `translate(${bump.x + Math.round(960 - 480 * zoom)}px, ${bump.y + Math.round(540 - 270 * zoom)}px) scale(${zoom})`}
      : undefined}>
      {segments.map(segment =>
        <Sequence key={`${segment.scene}:${segment.startFrame}`} name={labels[segment.scene]}
          from={segment.startFrame} durationInFrames={segment.durationInFrames}
          style={{zIndex: cut === 'main' && segment.scene === '06' ? 1 : 0}}>
          <Segment segment={segment} cut={cut} />
        </Sequence>)}
      <AbsoluteFill style={{zIndex: 2, pointerEvents: 'none'}}>
        {cut === 'main' && <Sequence name="50+ more themes grid" from={cueFrame(map, overlayCues.gridStart)}
          durationInFrames={cueFrame(map, overlayCues.gridEnd) - cueFrame(map, overlayCues.gridStart)}>
          <ThemeGrid />
        </Sequence>}
        {cut === 'main' && <Sequence name="Recap" from={cueFrame(map, overlayCues.recapStart)}
          durationInFrames={cueFrame(map, overlayCues.recapEnd) - cueFrame(map, overlayCues.recapStart)}>
          <Recap />
        </Sequence>}
        <SceneOverlays cut={cut} segments={segments} />
        {cut === 'main' && <Sequence name="CHOOSE YOUR THEMES" from={themesCardStart}
          durationInFrames={themesCardEnd - themesCardStart}>
          <AnnounceStinger text="CHOOSE YOUR THEMES" durationInFrames={themesCardEnd - themesCardStart} />
        </Sequence>}
        {cut === 'main' && <Sequence name="FEATURING OFFICE BUILDER"
          from={builderStingerStart} durationInFrames={builderStingerEnd - builderStingerStart}>
          <AnnounceStinger text="FEATURING OFFICE BUILDER" durationInFrames={builderStingerEnd - builderStingerStart} />
        </Sequence>}
      </AbsoluteFill>
      <DrumLayer snares={percussion(map, 'snare')} crashes={percussion(map, 'crash')} />
    </div>
    <BeatMarker map={map} enabled={beatMarker} />
  </AbsoluteFill>;
}
