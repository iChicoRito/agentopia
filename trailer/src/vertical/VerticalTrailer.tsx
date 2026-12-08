import {useEffect} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useDelayRender} from 'remotion';
import {BUILDER_PULSE, builderStingerEnd, builderStingerStart, mainTimeline, themesCardEnd, themesCardStart} from '../cuts/main.ts';
import {DrumLayer, drumKick, PixelText} from '../effects/index.tsx';
import {heartbeat, MAIN_BEAT_STRENGTH} from '../effects/heartbeat.ts';
import {overlayCues} from '../effects/cues.ts';
import {KitStinger} from '../kit/KitStinger.tsx';
import {BeatMarker, cueFrame, getSfxSchedule, MUSIC_FILES, MUSIC_GAIN, percussion} from '../timing/index.ts';
import type {SceneId, SceneProps, TrailerProps} from '../types.ts';
import VerticalAnnounce from './components/Announce.tsx';
import {VERTICAL_H, VERTICAL_W} from './design.ts';
import {verticalScenes} from './scenes/index.ts';
import VerticalThemeGrid from './scenes/V06-ThemeGrid.tsx';
import {VerticalStage} from './VerticalStage.tsx';

function MissingScene({scene}: {scene: SceneId}) {
  return <AbsoluteFill style={{background: '#1d122b', alignItems: 'center', justifyContent: 'center'}}>
    <PixelText text={`PLACEHOLDER: vertical ${scene}`} scale={2} />
  </AbsoluteFill>;
}

function SceneArtwork({scene, ...props}: SceneProps & {scene: SceneId}) {
  const Component = verticalScenes[scene];
  return Component ? <Component {...props} /> : <MissingScene scene={scene} />;
}

/** One trailer moment per half-beat before the end card, each mounted live in the portrait layout. */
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
    const segment = mainTimeline.segments.find(entry => entry.scene === scene)!;
    const at = cueFrame(map, ref) - segment.startFrame;
    return <Sequence key={index} from={slots[index] - start} durationInFrames={(slots[index + 1] ?? end) - slots[index]}>
      <Sequence from={-at}>
        <SceneArtwork scene={scene} cut="main" startFrame={segment.startFrame}
          durationInFrames={segment.durationInFrames} recap />
      </Sequence>
    </Sequence>;
  })}</>;
}

function SceneOverlays() {
  const frame = useCurrentFrame();
  const selected = mainTimeline.transitions.findLast(([, start,, end]) => frame >= start && frame < end);
  return selected
    ? <KitStinger theme={selected[0]} startFrame={selected[1]} cutFrame={selected[2]} endFrame={selected[3]}
        width={VERTICAL_W} height={VERTICAL_H} />
    : null;
}

/**
 * The 9:16 edition. Same main-cut segments, music, SFX, cues and overlays as the 16:9 trailer;
 * the scenes are portrait components on the 540x960 design layer.
 */
export function VerticalTrailer({beatMarker}: TrailerProps) {
  const map = mainTimeline.map;
  const frame = useCurrentFrame();
  const kicks = percussion(map, 'kick');
  const bump = drumKick(frame, kicks);
  const pulse = heartbeat(frame, map, MAIN_BEAT_STRENGTH) - 1;
  const building = frame >= builderStingerEnd && frame < mainTimeline.builderEnd;
  const zoom = 1 + pulse * (building ? BUILDER_PULSE : 1);
  const {delayRender, continueRender, cancelRender} = useDelayRender();

  useEffect(() => {
    const handle = delayRender('Loading Inter for the vertical trailer');
    document.fonts.load('16px "Inter Variable"')
      .then(() => continueRender(handle), error => cancelRender(error));
    return () => continueRender(handle);
  }, [delayRender, continueRender, cancelRender]);

  return <AbsoluteFill style={{backgroundColor: '#000'}}>
    <Audio src={staticFile(MUSIC_FILES.main)} from={0} playbackRate={1} volume={MUSIC_GAIN} />
    {getSfxSchedule('main').map(({id, frame: at, file, volume}) =>
      <Audio key={id} src={staticFile(file)} from={at} volume={volume} />)}
    <VerticalStage zoom={zoom} bump={bump}>
      {mainTimeline.segments.map(segment =>
        <Sequence key={`${segment.scene}:${segment.startFrame}`} name={mainTimeline.labels[segment.scene]}
          from={segment.startFrame} durationInFrames={segment.durationInFrames}>
          <SceneArtwork scene={segment.scene} cut="main" startFrame={segment.startFrame}
            durationInFrames={segment.durationInFrames} />
        </Sequence>)}
      <AbsoluteFill style={{zIndex: 2, pointerEvents: 'none'}}>
        <Sequence name="50+ more themes grid" from={cueFrame(map, overlayCues.gridStart)}
          durationInFrames={cueFrame(map, overlayCues.gridEnd) - cueFrame(map, overlayCues.gridStart)}>
          <VerticalThemeGrid />
        </Sequence>
        <Sequence name="Recap" from={cueFrame(map, overlayCues.recapStart)}
          durationInFrames={cueFrame(map, overlayCues.recapEnd) - cueFrame(map, overlayCues.recapStart)}>
          <Recap />
        </Sequence>
        <SceneOverlays />
        <Sequence name="CHOOSE YOUR THEMES" from={themesCardStart}
          durationInFrames={themesCardEnd - themesCardStart}>
          <VerticalAnnounce text="CHOOSE YOUR THEMES" durationInFrames={themesCardEnd - themesCardStart} />
        </Sequence>
        <Sequence name="FEATURING OFFICE BUILDER"
          from={builderStingerStart} durationInFrames={builderStingerEnd - builderStingerStart}>
          <VerticalAnnounce text="FEATURING OFFICE BUILDER"
            durationInFrames={builderStingerEnd - builderStingerStart} />
        </Sequence>
      </AbsoluteFill>
      <DrumLayer snares={percussion(map, 'snare')} crashes={percussion(map, 'crash')}
        width={VERTICAL_W} height={VERTICAL_H} />
    </VerticalStage>
    <BeatMarker map={map} enabled={beatMarker} />
  </AbsoluteFill>;
}
