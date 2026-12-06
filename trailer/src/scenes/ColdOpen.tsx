// Scene 01 — Cold open. A pixel-art terminal on a dark desk-light screen: the visitor types `agentopia`, presses
// Enter on the next beat, the app prints its real startup log, and on the logo-slam hit the terminal gives way to
// the Corporate HQ title screen: the Agentopia wordmark, its "YOUR AI AGENT OFFICE" subtitle and the START button, each
// arriving in a big particle burst. Every keystroke, log line and the launch are resolved from the beat map.
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {CRT, Flash, ParticleBurst, Shake} from '../effects';
import {beat, coldOpenCues as cues} from '../effects/cues';
import {KitButton} from '../kit/KitButton';
import {KitSubtitle, subtitlePlacement} from '../kit/KitSubtitle';
import {KitWordmark} from '../kit/KitWordmark';
import {ThemeStage} from '../kit/ThemeStage';
import {themeBurstColors} from '../kit/themeFrame';
import {titleLayer, useTitleRoomPlates} from '../kit/titleComposition';
import {cameraAt, type CameraKey} from '../office/camera';
import {cueFrame, getBeatMap, type CueRef} from '../timing';
import type {SceneProps} from '../types';
import {
  CAMERA_END, CAMERA_END_REF, CAMERA_START, CAMERA_START_REF, ENTER_REF, KEY_REFS, LOG_REFS,
} from './01/script';
import {Terminal} from './01/Terminal';

// The main trailer's title screen is Corporate HQ (prompt-24); the social cuts keep the golden launch card.
export const TITLE_THEME = 'corporate';
const TITLE_BURST = themeBurstColors(TITLE_THEME);

function LaunchLogo({theme, age, buttonAge, pressed, subtitle}: {
  theme: string; age: number; buttonAge: number; pressed: boolean; subtitle: boolean;
}) {
  const top = age < 3 ? 146 : 176;
  return <>
    <KitWordmark theme={theme} scale={3} frame={age} particles={subtitle ? 'seeded' : 'off'}
      style={{left: 0, right: 0, margin: '0 auto', top}} />
    {subtitle && <KitSubtitle theme={theme} scale={3} frame={age} style={subtitlePlacement(105, top)} />}
    {buttonAge >= 0 && <KitButton theme={theme} scale={3} frame={buttonAge} pressed={pressed}
      style={{left: 0, right: 0, margin: '0 auto', top: 362}} />}
  </>;
}

export default function ColdOpen({cut, startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const map = getBeatMap(cut);
  const local = (ref: CueRef) => cueFrame(map, ref) - startFrame;
  const bar = cut === '60' ? 5 : 61;
  const slam = cut === 'main' ? local(cues.slam) : 0;
  const showStart = local(cut === 'main' ? cues.startVisible : beat(bar, 2));
  const press = local(cut === 'main' ? cues.startPress : beat(bar, 3));
  const titled = cut === 'main';
  const plates = useTitleRoomPlates();
  const launch = <AbsoluteFill style={{background: 'radial-gradient(ellipse, #3e2344, #111222 67%)'}}>
    {titled && plates && <ThemeStage theme={TITLE_THEME} layer={titleLayer(TITLE_THEME)} dim={0.2} />}
    <Shake at={slam} duration={9} strength={12} seed={`launch:${cut}`}>
      <LaunchLogo theme={titled ? TITLE_THEME : 'golden'} age={frame - slam} buttonAge={frame - showStart}
        pressed={frame >= press && frame < press + 5} subtitle={titled} />
      {titled ? <>
        <ParticleBurst at={slam} duration={30} x={480} y={270} count={120} colors={TITLE_BURST} seed="logo-big" />
        <ParticleBurst at={slam} duration={24} x={480} y={270} count={60} colors={TITLE_BURST} seed="logo" />
        <ParticleBurst at={showStart} duration={24} x={480} y={417} count={70} colors={TITLE_BURST} seed="start-big" />
      </> : <ParticleBurst at={slam} duration={23} x={480} y={270} count={44}
        colors={['#ffdf86', '#fb9f5d', '#fffbdb', '#ec67a5']} seed="logo" />}
      <ParticleBurst at={press} duration={15} x={480} y={417} count={18}
        colors={['#fff6db', '#ffc769']} seed="start" />
    </Shake>
    <Flash at={slam} duration={4} opacity={0.55} />
  </AbsoluteFill>;

  // The social cuts start on the logo-slam bar, so they show the launch moment only.
  if (cut !== 'main' || frame >= slam) return launch;

  const crt = local(cues.crt);
  const crtFull = local(cues.crtFull);
  const keyFrames = KEY_REFS.map(local);
  const enterAt = local(ENTER_REF);
  const logFrames = LOG_REFS.map(local);
  const cameraKeys: CameraKey[] = [
    {at: 0, camera: {...CAMERA_START}},
    {
      at: local(CAMERA_END_REF),
      camera: {...CAMERA_END},
      move: local(CAMERA_END_REF) - local(CAMERA_START_REF),
    },
  ];
  const camera = cameraAt(cameraKeys, frame);
  // The cursor is solid while the command is being typed and blinks once per half-beat when the terminal is idle.
  const typing = frame >= keyFrames[0] && frame <= keyFrames[keyFrames.length - 1];
  const blinks = map.beats
    .flatMap(({frame: at, halfBeat}) => (halfBeat ? [at, halfBeat.frame] : [at]))
    .map((at) => at - startFrame)
    .filter((at) => at >= crt && at <= frame).length;
  const cursorOn = typing || blinks % 2 === 0;

  return <CRT powerOnFrame={crt} powerOnDuration={Math.max(1, crtFull - crt)}>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse, #182b44, #0a0f1c 68%)'}}>
      <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
        <div style={{
          position: 'absolute', inset: 0, transformOrigin: '0 0',
          transform: `translate(${Math.round(camera.x)}px, ${Math.round(camera.y)}px) scale(${camera.zoom})`,
        }}>
          <Terminal frame={frame} keyFrames={keyFrames} enterAt={enterAt} logFrames={logFrames} cursorOn={cursorOn} />
        </div>
      </div>
    </AbsoluteFill>
  </CRT>;
}
