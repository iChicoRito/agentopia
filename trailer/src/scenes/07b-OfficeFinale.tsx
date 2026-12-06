// Scene 07b — nine live offices share one moving camera on an isometric grid.
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {PixelBurst} from "../effects/pixelVfx.tsx";
import {officeSim} from "../office/OfficeShot.tsx";
import {OfficeStage} from "../office/OfficeStage.tsx";
import {PatternBackdrop} from "../office/PatternBackdrop.tsx";
import {officeCast, settleWarmup} from "../office/cast.ts";
import {DESIGN_H, DESIGN_W} from "../office/camera.ts";
import {frameOf} from "../office/sim.ts";
import {tileToScreen} from "../office/iso.ts";
import type {Camera, OfficeAssets} from "../office/types.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import {cueFrame, getBeatMap} from "../timing";
import type {SceneProps} from "../types.ts";
import {BACKDROPS, cameraFor, NEIGHBOURHOOD, officeOrigin, plotCentre, type Plot, zoomAt} from "./07b/plan.ts";
import {ShortOfficeMontage} from "./shared/ShortOfficeMontage.tsx";

const FINALE_BACKGROUND = "#0b1020";
const SPAWN_COLORS = ["#fff6dc", "#f9d56f", "#9ae8df", "#aac8ff"];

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
      <OfficeStage assets={assets} frame={frame} map={map} camera={officeCamera} agents={poses} openDoors={doors} />
    </AbsoluteFill>
  );
}

export default function OfficeFinale({cut, startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: FINALE_BACKGROUND}} />;
  if (cut !== "main") {
    return (
      <AbsoluteFill style={{backgroundColor: FINALE_BACKGROUND}}>
        <ShortOfficeMontage assets={assets} offices={["Open Bullpen", "Corporate HQ", "Garage Startup"]} frame={frame} durationInFrames={durationInFrames} leads={5} helpers={5} />
      </AbsoluteFill>
    );
  }

  const map = getBeatMap(cut);
  const camera = cameraFor(zoomAt(frame, durationInFrames));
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
          x={Math.max(24, Math.min(DESIGN_W - 24, x))} y={Math.max(24, Math.min(DESIGN_H - 24, y))} />;
      })}
    </AbsoluteFill>
  );
}
