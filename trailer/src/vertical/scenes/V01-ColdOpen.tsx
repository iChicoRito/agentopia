// Vertical scene 01 — Cold open. The same portrait terminal opening as the 16:9 cut, drawn on the
// 540x960 vertical canvas: the CRT powers on to the full height, the camera pushes from the whole
// window to a 2x close-up centred on (270, 480), and on the logo-slam hit the Corporate HQ title
// screen takes over with the wordmark, subtitle, START button and their particle bursts.
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {CRT, Flash, ParticleBurst, Shake} from '../../effects';
import {coldOpenCues as cues, TITLE_THEME} from '../../effects/cues';
import {KitButton} from '../../kit/KitButton';
import {KitSubtitle, subtitlePlacement} from '../../kit/KitSubtitle';
import {KitWordmark} from '../../kit/KitWordmark';
import {ThemeStage} from '../../kit/ThemeStage';
import {themeBurstColors} from '../../kit/themeFrame';
import {titleLayer, useTitleRoomPlates} from '../../kit/titleComposition';
import {
  CAMERA_END_REF, CAMERA_START_REF, ENTER_REF, KEY_REFS, LOG_REFS,
} from '../../scenes/01/script';
import {Terminal} from '../../scenes/01/Terminal';
import {cueFrame, getBeatMap, type CueRef} from '../../timing';
import type {SceneProps} from '../../types';
import {VERTICAL_H, VERTICAL_W} from '../design';

/**
 * The portrait terminal window on the 540x960 canvas. It is 360 wide so the 1.5x camera push at the
 * end lands it exactly on the 540 canvas width: 360 * 1.5 = 540, with the window centred at (270, 480).
 * A 480-wide window (the landscape size) would be cropped left and right at the end of the push.
 */
const PORTRAIT_TERMINAL = {x: 90, y: 280, w: 360, h: 400} as const;

const WORDMARK = {left: 20, top: 250, scale: 2} as const;
const SUBTITLE_SCALE = 3;
const BUTTON_TOP = 620;
const CENTRE = {x: VERTICAL_W / 2, y: VERTICAL_H / 2} as const;
/** The subtitle's top under the wordmark; its width is centred on the canvas separately. */
const SUBTITLE_TOP = subtitlePlacement(WORDMARK.left, WORDMARK.top, WORDMARK.scale).top;

const TITLE_BURST = themeBurstColors(TITLE_THEME);

type VerticalCamera = {zoom: number; x: number; y: number};
type VerticalCameraKey = {at: number; camera: VerticalCamera; move?: number};

/**
 * The 16:9 camera's eased move, around the vertical canvas centre instead of (480, 270). The
 * screen centre stays on (270, 480) for the whole move, and the zoom is whole at every key.
 */
function verticalCameraAt(keys: readonly VerticalCameraKey[], frame: number): VerticalCamera {
  const index = keys.findLastIndex((key) => key.at - (key.move ?? 0) <= frame);
  if (index < 0) return keys[0].camera;
  const key = keys[index];
  const start = key.at - (key.move ?? 0);
  if (frame >= key.at || index === 0) return key.camera;
  const from = verticalCameraAt(keys.slice(0, index), start);
  const t = (frame - start) / (key.at - start);
  const pos = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const zoom = from.zoom * (key.camera.zoom / from.zoom) ** pos;
  const centre = (camera: VerticalCamera) => ({
    x: (CENTRE.x - camera.x) / camera.zoom,
    y: (CENTRE.y - camera.y) / camera.zoom,
  });
  const a = centre(from);
  const b = centre(key.camera);
  return {
    zoom,
    x: CENTRE.x - (a.x + (b.x - a.x) * pos) * zoom,
    y: CENTRE.y - (a.y + (b.y - a.y) * pos) * zoom,
  };
}

const CAMERA_START = {zoom: 1, x: 0, y: 0} as const;
/** Zoom 1.5 with the canvas centre fixed: x = 270 - 270*1.5, y = 480 - 480*1.5. */
const CAMERA_END = {zoom: 1.5, x: -VERTICAL_W / 4, y: -VERTICAL_H / 4} as const;

function LaunchTitle({age, buttonAge, pressed}: {age: number; buttonAge: number; pressed: boolean}) {
  return <>
    <KitWordmark theme={TITLE_THEME} scale={WORDMARK.scale} frame={age} particles="seeded"
      style={{left: WORDMARK.left, top: WORDMARK.top}} />
    <KitSubtitle theme={TITLE_THEME} scale={SUBTITLE_SCALE} frame={age}
      style={{left: CENTRE.x, top: SUBTITLE_TOP, transform: 'translateX(-50%)'}} />
    {buttonAge >= 0 && <KitButton theme={TITLE_THEME} scale={2} frame={buttonAge} pressed={pressed}
      style={{left: CENTRE.x, top: BUTTON_TOP, transform: 'translate(-50%, -50%)'}} />}
  </>;
}

export default function VerticalColdOpen({cut, startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const map = getBeatMap('main');
  const local = (ref: CueRef) => cueFrame(map, ref) - startFrame;
  const slam = local(cues.slam);
  const showStart = local(cues.startVisible);
  const press = local(cues.startPress);
  const plates = useTitleRoomPlates();

  const launch = <AbsoluteFill style={{background: 'radial-gradient(ellipse, #3e2344, #111222 67%)'}}>
    {plates && <ThemeStage theme={TITLE_THEME} layer={titleLayer(TITLE_THEME)} dim={0.2}
      width={VERTICAL_W} height={VERTICAL_H} />}
    <Shake at={slam} duration={9} strength={12} seed={`launch:${cut}`}>
      <LaunchTitle age={frame - slam} buttonAge={frame - showStart} pressed={frame >= press && frame < press + 5} />
      <ParticleBurst at={slam} duration={30} x={CENTRE.x} y={400} count={120} colors={TITLE_BURST} seed="logo-big" />
      <ParticleBurst at={slam} duration={24} x={CENTRE.x} y={400} count={60} colors={TITLE_BURST} seed="logo" />
      <ParticleBurst at={showStart} duration={24} x={CENTRE.x} y={700} count={70} colors={TITLE_BURST} seed="start-big" />
      <ParticleBurst at={press} duration={15} x={CENTRE.x} y={700} count={18}
        colors={['#fff6db', '#ffc769']} seed="start" />
    </Shake>
    <Flash at={slam} duration={4} opacity={0.55} />
  </AbsoluteFill>;

  if (frame >= slam) return launch;

  const crt = local(cues.crt);
  const crtFull = local(cues.crtFull);
  const keyFrames = KEY_REFS.map(local);
  const enterAt = local(ENTER_REF);
  const logFrames = LOG_REFS.map(local);
  const cameraKeys: VerticalCameraKey[] = [
    {at: 0, camera: {...CAMERA_START}},
    {
      at: local(CAMERA_END_REF),
      camera: {...CAMERA_END},
      move: local(CAMERA_END_REF) - local(CAMERA_START_REF),
    },
  ];
  const camera = verticalCameraAt(cameraKeys, frame);
  // The cursor is solid while the command is being typed and blinks once per half-beat when the terminal is idle.
  const typing = frame >= keyFrames[0] && frame <= keyFrames[keyFrames.length - 1];
  const blinks = map.beats
    .flatMap(({frame: at, halfBeat}) => (halfBeat ? [at, halfBeat.frame] : [at]))
    .map((at) => at - startFrame)
    .filter((at) => at >= crt && at <= frame).length;
  const cursorOn = typing || blinks % 2 === 0;

  return <CRT width={VERTICAL_W} height={VERTICAL_H} powerOnFrame={crt}
    powerOnDuration={Math.max(1, crtFull - crt)}>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse, #182b44, #0a0f1c 68%)'}}>
      <div style={{position: 'absolute', inset: 0, overflow: 'hidden'}}>
        <div style={{
          position: 'absolute', inset: 0, transformOrigin: '0 0',
          transform: `translate(${Math.round(camera.x)}px, ${Math.round(camera.y)}px) scale(${camera.zoom})`,
        }}>
          <Terminal frame={frame} layout={PORTRAIT_TERMINAL} keyFrames={keyFrames} enterAt={enterAt}
            logFrames={logFrames} cursorOn={cursorOn} />
        </div>
      </div>
    </AbsoluteFill>
  </CRT>;
}
