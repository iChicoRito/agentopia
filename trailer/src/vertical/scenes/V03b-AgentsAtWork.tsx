// Vertical scene 03b — Agents at Work. The same live Server Ops floor and 03b cast as the 16:9 cut,
// seen through a portrait 540x420 camera at y=30, with the full-bleed office pattern behind it and
// the Activity feed as a 540x330 bottom sheet. Cues, focus, bursts, flashes and the per-row ring pings
// follow the landscape scene exactly; the panel's rows use the shared activityRows helpers.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {patternById} from "../../../../src/office/backgrounds";
import {beat} from "../../effects/cues.ts";
import {DustPuff, PixelBurst, PixelFlash, RingPulse} from "../../effects/pixelVfx.tsx";
import {frameOf} from "../../office/sim.ts";
import {OfficeShot, officeSim} from "../../office/OfficeShot.tsx";
import {officeCast, settleWarmup} from "../../office/cast.ts";
import {fitCamera, type DesignSize} from "../../office/camera.ts";
import {tileToScreen} from "../../office/iso.ts";
import {officeLights} from "../../office/lights.ts";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {useOfficeAssets} from "../../office/useOfficeAssets.ts";
import {activityRows} from "../../scenes/gui/agentRows.ts";
import {scene03bCast, SCENE_03B_LIVE, type LiveShot} from "../../scenes/03b/script.ts";
import {cueFrame, getBeatMap} from "../../timing/index.ts";
import {agentColor} from "../../../../src/ui/palette.ts";
import type {SceneProps} from "../../types.ts";
import {PortraitActivityPanel} from "../components/PortraitActivityPanel.tsx";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

const FOLDER = "agentopia";
const NAME_OFFSET = 20;
const OFFICE_TOP = 30;
const OFFICE_W = 540;
const OFFICE_H = 420;
const OFFICE_DESIGN: DesignSize = {width: OFFICE_W, height: OFFICE_H};

/**
 * The full-bleed pattern is shifted up by the remainder of the office offset over the pattern tile,
 * so its repeat lines up with the PatternBackdrop inside OfficeShot. Without the shift the 540x420
 * office window would show a pattern seam along its top edge.
 */
function backdropAlign(background: {pattern: string} | undefined): {top: number; height: number} {
  const pattern = background ? patternById(background.pattern) : undefined;
  const offset = pattern ? (pattern.h - (OFFICE_TOP % pattern.h)) % pattern.h : 0;
  return {top: -offset, height: VERTICAL_H + offset};
}

export function V03bAgentsAtWork({startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;

  const map = getBeatMap("main");
  const live = SCENE_03B_LIVE.map((shot) => ({
    shot,
    from: cueFrame(map, shot.from) - startFrame,
    to: cueFrame(map, shot.to) - startFrame,
  }));
  const active = Math.max(0, live.findLastIndex((s) => s.from <= frame));
  const {shot, from, to} = live[active];
  const beats = map.beats.map((b) => b.frame - startFrame - from).filter((at) => at >= 0 && at < to - from);
  const local = frame - from;
  const length = Math.max(1, to - from);
  const entry = assets.offices[shot.office];
  // The whole Server Ops floor (walls included) fits the 540x420 window at zoom 1. The landscape scene's
  // zoom-2 glide is deliberately not used here: it clipped the office at the top and sides of the portrait frame.
  const camera = fitCamera(entry.map, 1, OFFICE_DESIGN);
  const base = officeCast(entry.app, {
    leads: shot.leads, helpers: shot.helpers,
    warmup: shot.warmup < 0 ? shot.warmup : settleWarmup(entry.app),
    every: 10, offset: active * 4,
  });
  const cast = scene03bCast(base, beats);
  const sim = officeSim(assets, shot.office, cast, length);
  const enterAt = cueFrame(map, beat(17, 2)) - startFrame - from;
  // Each live row pings its agent where it stands, as the row lands. Only pings inside the viewport show.
  const pings = activityRows(cast, local, FOLDER, NAME_OFFSET).filter((row) => row.at > 0).flatMap((row) => {
    const pose = frameOf(sim, row.at).poses.find((p) => p.key === row.key);
    if (!pose) return [];
    const point = tileToScreen(pose.x, pose.y);
    const x = Math.round(camera.x + point.x * camera.zoom);
    const y = Math.round(camera.y + (point.y - 10) * camera.zoom);
    if (x < 0 || x >= OFFICE_W || y < 0 || y >= OFFICE_H) return [];
    return [{row, x, y}];
  });
  const focus = tileToScreen(shot.focus[0], shot.focus[1]);
  const fx = Math.round(camera.x + focus.x * camera.zoom);
  const fy = Math.round(camera.y + focus.y * camera.zoom);
  const door = entry.map.areas.find((area) => area.id === "entrance") ?? entry.map.areas[0];
  const doorPoint = tileToScreen(door ? door.tx + door.w / 2 : 1, door ? door.ty + door.h / 2 : 1);
  const lightAt = from + Math.min(10, length - 1);
  const doorAt = from + Math.min(4, length - 1);
  const backdrop = backdropAlign(entry.app.background);

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020", overflow: "hidden"}}>
      {/* The current office pattern fills the whole portrait behind the 540x420 office window and the sheet. */}
      <div style={{position: "absolute", left: 0, top: backdrop.top, width: VERTICAL_W, height: backdrop.height}}>
        <PatternBackdrop background={entry.app.background} frame={local} />
      </div>
      <div style={{
        position: "absolute", left: 0, top: OFFICE_TOP, width: OFFICE_W, height: OFFICE_H, overflow: "hidden",
      }}>
        <OfficeShot
          assets={assets}
          office={shot.office}
          scripts={cast}
          length={length}
          frame={local}
          camera={camera}
          lights={officeLights(entry.map.areas)}
          width={OFFICE_W}
          height={OFFICE_H}
        />
        <PixelBurst at={lightAt} x={fx} y={fy} count={18} seed={`03b-light-${active}`} />
        <DustPuff at={doorAt} x={Math.round(camera.x + doorPoint.x * camera.zoom)}
          y={Math.round(camera.y + doorPoint.y * camera.zoom)} count={9} seed={`03b-door-${active}`} />
        {pings.map(({row, x, y}) => (
          <RingPulse key={`ping-${row.key}-${row.at}`} at={from + row.at} x={x} y={y} radius={22}
            duration={12} color={agentColor(row.color)} />
        ))}
      </div>
      <PixelFlash at={lightAt} duration={4} opacity={0.14} />
      <PortraitActivityPanel scripts={cast} frame={local} enterAt={enterAt}
        folder={FOLDER} nameOffset={NAME_OFFSET} />
    </AbsoluteFill>
  );
}

export default V03bAgentsAtWork;
