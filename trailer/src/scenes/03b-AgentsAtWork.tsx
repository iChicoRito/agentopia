// Scene 03b — Agents at Work (prompt-22; the app-UI shots were removed in prompt-23). Main cut (prompt-24): activity
// monitoring. One live operations floor whose crew changes work on the beat, with the app's Activity feed (a
// pixel-art concept) beside it listing the same changes; a ring pings on each agent as its row lands.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {beat} from "../effects/cues.ts";
import {DustPuff, PixelBurst, PixelFlash, RingPulse} from "../effects/pixelVfx.tsx";
import {frameOf} from "../office/sim.ts";
import {OfficeShot, officeSim} from "../office/OfficeShot.tsx";
import {officeCast, settleWarmup} from "../office/cast.ts";
import {cameraAt, frameOn} from "../office/camera.ts";
import {tileToScreen} from "../office/iso.ts";
import {officeLights} from "../office/lights.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import {cueFrame, getBeatMap} from "../timing";
import type {SceneProps} from "../types.ts";
import {agentColor} from "../../../src/ui/palette";
import {PANEL, PANEL_SHIFT} from "./02/AgentsPanel.tsx";
import {ActivityPanel} from "./03b/ActivityPanel.tsx";
import {activityRows} from "./gui/agentRows.ts";
import {scene03bCast, SCENE_03B_LIVE, type LiveShot} from "./03b/script.ts";
import {ShortOfficeMontage} from "./shared/ShortOfficeMontage.tsx";

const FOLDER = "agentopia";
const NAME_OFFSET = 20;

/** A slow glide across the work area; the office sits left of the Activity panel. */
function liveCamera(shot: LiveShot, local: number, length: number) {
  const [fx, fy] = shot.focus;
  const move = Math.min(120, Math.max(12, length - 8));
  const camera = cameraAt(
    [
      {at: 0, camera: frameOn(fx - 1.5, fy - 1, 2)},
      {at: move, camera: frameOn(fx + 1.5, fy + 1, 2), move},
    ],
    local,
  );
  return {...camera, x: camera.x - PANEL_SHIFT};
}

export default function AgentsAtWork({cut, startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;
  if (cut !== "main") {
    return (
      <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
        <ShortOfficeMontage assets={assets} offices={["Server Ops", "Open Bullpen", "QA Test Lab"]} frame={frame} durationInFrames={durationInFrames} />
      </AbsoluteFill>
    );
  }

  const map = getBeatMap(cut);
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
  const camera = liveCamera(shot, local, length);
  const base = officeCast(entry.app, {leads: shot.leads, helpers: shot.helpers, warmup: shot.warmup < 0 ? shot.warmup : settleWarmup(entry.app), every: 10, offset: active * 4});
  const cast = scene03bCast(base, beats);
  const enterAt = cueFrame(map, beat(17, 2)) - startFrame - from;
  // Each live row pings its agent where it stands as the row lands.
  const pings = activityRows(cast, length, FOLDER, NAME_OFFSET).filter((row) => row.at > 0).flatMap((row) => {
    const pose = frameOf(officeSim(assets, shot.office, cast, length), row.at).poses.find((p) => p.key === row.key);
    if (!pose) return [];
    const cam = liveCamera(shot, row.at, length);
    const point = tileToScreen(pose.x, pose.y);
    return [{row, x: Math.round(cam.x + point.x * cam.zoom), y: Math.round(cam.y + (point.y - 10) * cam.zoom)}];
  });
  const focus = tileToScreen(shot.focus[0], shot.focus[1]);
  const cam = liveCamera(shot, Math.min(10, length - 1), length);
  const fx = Math.round(cam.x + focus.x * cam.zoom);
  const fy = Math.round(cam.y + focus.y * cam.zoom);
  const door = entry.map.areas.find((area) => area.id === "entrance") ?? entry.map.areas[0];
  const doorPoint = tileToScreen(door ? door.tx + door.w / 2 : 1, door ? door.ty + door.h / 2 : 1);
  const camDoor = liveCamera(shot, Math.min(4, length - 1), length);
  const lightAt = from + Math.min(10, length - 1);
  const doorAt = from + Math.min(4, length - 1);
  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <OfficeShot
        assets={assets}
        office={shot.office}
        scripts={cast}
        length={length}
        frame={local}
        camera={camera}
        lights={officeLights(entry.map.areas)}
      />
      <PixelBurst at={lightAt} x={fx} y={fy} count={18} seed={`03b-light-${active}`} />
      <DustPuff at={doorAt} x={Math.round(camDoor.x + doorPoint.x * camDoor.zoom)} y={Math.round(camDoor.y + doorPoint.y * camDoor.zoom)} count={9} seed={`03b-door-${active}`} />
      <PixelFlash at={lightAt} duration={4} opacity={0.14} />
      {pings.map(({row, x, y}) => x < PANEL.x - 4 && (
        <RingPulse key={`ping-${row.key}-${row.at}`} at={from + row.at} x={x} y={y} radius={22} duration={12} color={agentColor(row.color)} />
      ))}
      <ActivityPanel scripts={cast} frame={local} enterAt={enterAt} folder={FOLDER} nameOffset={NAME_OFFSET} />
    </AbsoluteFill>
  );
}
