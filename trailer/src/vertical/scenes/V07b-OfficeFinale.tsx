// Vertical scene 07b — nine live offices share one moving camera on an isometric grid, drawn in the
// 540x960 portrait design. The 16:9 cut's framing is scaled to the portrait width, so the whole 2:1
// neighbourhood band stays visible between the full-bleed pattern crossfades.
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {PixelBurst} from "../../effects/pixelVfx.tsx";
import {officeSim} from "../../office/OfficeShot.tsx";
import {OfficeStage} from "../../office/OfficeStage.tsx";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {officeCast, settleWarmup} from "../../office/cast.ts";
import {DESIGN_W, type DesignSize} from "../../office/camera.ts";
import {frameOf} from "../../office/sim.ts";
import {tileToScreen} from "../../office/iso.ts";
import type {Camera, OfficeAssets} from "../../office/types.ts";
import {useOfficeAssets} from "../../office/useOfficeAssets.ts";
import {finaleCues} from "../../effects/cues.ts";
import {cueFrame, getBeatMap} from "../../timing";
import type {SceneProps} from "../../types.ts";
import {BACKDROPS, NEIGHBOURHOOD, officeOrigin, plotCentre, type Plot, zoomAt} from "../../scenes/07b/plan.ts";
import {SAFE, VERTICAL_H, VERTICAL_W} from "../design.ts";

const FINALE_BACKGROUND = "#0b1020";
const SPAWN_COLORS = ["#fff6dc", "#f9d56f", "#9ae8df", "#aac8ff"];
/** The landscape cut is framed for 960x540. Scaling that framing to the portrait width keeps the
 * opening close-up and the closing 3x3 band identical to the 16:9 shot, now 492 design px wide. */
const PORTRAIT_DESIGN: DesignSize = {width: VERTICAL_W, height: VERTICAL_H};

/** The shared camera at a landscape zoom, centred on the middle plot at (270, 480). */
function cameraFor(zoom: number, design: DesignSize = PORTRAIT_DESIGN): Camera {
  const centre = plotCentre(NEIGHBOURHOOD[0]);
  const scaled = zoom * (design.width / DESIGN_W);
  return {
    zoom: scaled,
    x: design.width / 2 - centre.x * scaled,
    y: design.height / 2 - centre.y * scaled,
  };
}

function LiveOffice({plot, assets, camera, frame, duration, scale, opacity, index}: {
  plot: Plot; assets: OfficeAssets; camera: Camera; frame: number; duration: number;
  scale: number; opacity: number; index: number;
}) {
  const {map, app} = assets.offices[plot.office];
  const scripts = officeCast(app, {leads: plot.leads, helpers: plot.helpers, warmup: settleWarmup(app), every: 10, offset: index * 3});
  const {poses, doors} = frameOf(officeSim(assets, plot.office, scripts, duration), frame);
  const origin = tileToScreen(...officeOrigin(plot, map));
  const centre = plotCentre(plot);
  const zoom = camera.zoom * scale;
  const officeCamera = {
    zoom,
    x: camera.x + origin.x * zoom + centre.x * (camera.zoom - zoom),
    y: camera.y + origin.y * zoom + (centre.y - 10) * (camera.zoom - zoom),
  };
  return (
    <AbsoluteFill style={{opacity}}>
      <OfficeStage assets={assets} frame={frame} map={map} camera={officeCamera} agents={poses} openDoors={doors}
        width={VERTICAL_W} height={VERTICAL_H} />
    </AbsoluteFill>
  );
}

export default function OfficeFinaleVertical({startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: FINALE_BACKGROUND}} />;

  const map = getBeatMap("main");
  // The recap flicker covers the last part of the scene segment; the camera must finish its pull-back
  // on the shot's cut, as the 16:9 cut does, not on the segment's later end frame.
  const shotLength = Math.max(1, cueFrame(map, finaleCues.cut) - startFrame);
  const camera = cameraFor(zoomAt(frame, shotLength));
  const visible = NEIGHBOURHOOD.map((plot, index) => ({plot, index, at: cueFrame(map, plot.at) - startFrame}))
    .filter(({at}) => at <= frame)
    .map((entry) => {
      const age = frame - entry.at;
      const pop = entry.index === 0 ? 1 : spring({frame: age, fps, durationInFrames: 9, config: {damping: 13}});
      return {...entry, scale: 0.68 + 0.32 * pop, opacity: Math.min(1, 0.4 + 0.6 * pop)};
    });
  const newest = visible.at(-1)!;
  const progress = Math.min(1, (frame - newest.at) / 10);
  const backdropBlend = newest.index === 0 ? 1 : progress * progress * (3 - 2 * progress);
  const byDepth = visible.toSorted((a, b) => a.plot.block[0] + a.plot.block[1] - b.plot.block[0] - b.plot.block[1]);

  return (
    <AbsoluteFill style={{backgroundColor: FINALE_BACKGROUND}}>
      {backdropBlend < 1 && <PatternBackdrop background={BACKDROPS[newest.index - 1]} frame={frame} />}
      <AbsoluteFill style={{opacity: backdropBlend}}>
        <PatternBackdrop background={BACKDROPS[newest.index]} frame={frame} />
      </AbsoluteFill>
      {byDepth.map(({plot, index, scale, opacity}) => (
        <LiveOffice key={index} plot={plot} assets={assets} camera={camera} frame={frame}
          duration={durationInFrames} scale={scale} opacity={opacity} index={index} />
      ))}
      {visible.slice(1).map(({plot, at, index}) => {
        const centre = plotCentre(plot);
        const x = Math.round(camera.x + centre.x * camera.zoom);
        const y = Math.round(camera.y + (centre.y - 12) * camera.zoom);
        return <PixelBurst key={index} at={at} seed={`neighbour-${index}`} colors={SPAWN_COLORS} count={26}
          x={Math.max(SAFE.left, Math.min(SAFE.right, x))} y={Math.max(24, Math.min(VERTICAL_H - 24, y))} />;
      })}
    </AbsoluteFill>
  );
}
