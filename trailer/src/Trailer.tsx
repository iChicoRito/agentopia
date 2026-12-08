import {useEffect} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useDelayRender} from 'remotion';
import {getCutSegments, type CutSegment} from './cuts';
import {BUILDER_PULSE, builderStingerEnd, builderStingerStart, mainTimeline, themesCardEnd, themesCardStart} from './cuts/main';
import {DrumLayer, drumKick, PixelText} from './effects';
import {heartbeat, MAIN_BEAT_STRENGTH} from './effects/heartbeat';
import {hit, overlayCues} from './effects/cues';
import {KitStinger} from './kit/KitStinger';
import AnnounceStinger from './scenes/shared/AnnounceStinger';
import OfficeAlive from './scenes/02-OfficeAlive';
import AgentsAtWork from './scenes/03b-AgentsAtWork';
import OfficeBuilder from './scenes/04a-OfficeBuilder';
import OfficeMontage from './scenes/04b-OfficeMontage';
import CharacterSelect from './scenes/CharacterSelect';
import ColdOpen from './scenes/ColdOpen';
import EndCard from './scenes/EndCard';
import ThemeBlitz from './scenes/ThemeBlitz';
import ThemeGrid from './scenes/ThemeGrid';
import OfficeFinale from './scenes/07b-OfficeFinale';
import {BeatMarker, cueFrame, getBeatMap, getSfxSchedule, MUSIC_FILES, MUSIC_GAIN, percussion} from './timing';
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
function Recap() {
  const map = mainTimeline.map;
  const start = cueFrame(map, overlayCues.recapStart);
  const end = cueFrame(map, overlayCues.recapEnd);
  const slots = map.beats.flatMap(({frame, halfBeat}) => halfBeat ? [frame, halfBeat.frame] : [frame])
    .filter(at => at >= start && at < end);
  if (slots.length !== mainTimeline.recapPicks.length) {
    throw new Error(`The recap has ${slots.length} half-beats for ${mainTimeline.recapPicks.length} picks`);
  }
  return <>{mainTimeline.recapPicks.map(([scene, ref], index) => {
    const segment = mainTimeline.trailerSegments.find(entry => entry.scene === scene)!;
    const at = cueFrame(map, ref) - segment.startFrame;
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
  const transitions = cut === 'main' ? mainTimeline.transitions : [];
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
  const segments = cut === 'main' ? mainTimeline.trailerSegments : getCutSegments(cut);
  const frame = useCurrentFrame();
  const kicks = percussion(map, 'kick');
  const bump = drumKick(frame, kicks);
  const bumped = bump.x !== 0 || bump.y !== 0;
  // Main: the whole frame pops on every beat by how hard it hits, scaled from the centre on whole output pixels.
  const pulse = cut === 'main' ? heartbeat(frame, map, MAIN_BEAT_STRENGTH) - 1 : 0;
  const building = frame >= builderStingerEnd && frame < mainTimeline.builderEnd;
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
