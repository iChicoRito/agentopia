// Scene 02 — The Offices Come Alive (prompt-22, livelier in prompt-23). Three approved offices in the full-groove
// bars: each one lights up and fills with leads and robot sub-agents arriving from Reception, while the camera,
// centred on the whole office, punches in on a room and back out twice on the beat. A pixel wipe carries the cut.
// In the main cut the app's Agents panel (pixel-art concept, prompt-24) sits on the right and lists the same agents.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {DustPuff, PixelBurst, PixelFlash, PixelWipe, RingPulse} from "../effects/pixelVfx.tsx";
import {OfficeShot} from "../office/OfficeShot.tsx";
import {tileToScreen} from "../office/iso.ts";
import {officeLights} from "../office/lights.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import {beat} from "../effects/cues.ts";
import {cueFrame, getBeatMap} from "../timing";
import type {SceneProps} from "../types.ts";
import {SCENE_02_OFFICES, scene02Cast, shotCamera, ZOOM_BEATS} from "./02/script.ts";
import {AgentsPanel, PANEL_SHIFT} from "./02/AgentsPanel.tsx";
import {ShortOfficeMontage} from "./shared/ShortOfficeMontage.tsx";

const WIPE = 4;
/** The project folder each office's agents work in, as the Agents panel groups them. */
const FOLDERS = ["agentopia", "web-shop", "mobile-app"];
/** The office moves left so the panel does not hide it. */
const clear = <T extends {x: number}>(camera: T): T => ({...camera, x: camera.x - PANEL_SHIFT});

export default function OfficeAlive({cut, startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;
  if (cut !== "main") {
    return (
      <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
        <ShortOfficeMontage assets={assets} offices={["Garage Startup", "Design Studio"]} frame={frame} durationInFrames={durationInFrames} />
      </AbsoluteFill>
    );
  }

  const map = getBeatMap(cut);
  const shots = SCENE_02_OFFICES.map((shot) => {
    const from = cueFrame(map, shot.from);
    const to = cueFrame(map, shot.to);
    const beats = map.beats.filter((beat) => beat.frame >= from && beat.frame < to).map((beat) => beat.frame - from);
    return {shot, beats, from: from - startFrame, to: to - startFrame};
  });
  const active = Math.max(0, shots.findLastIndex((s) => s.from <= frame));
  const {shot, beats, from, to} = shots[active];
  const local = frame - from;
  const localEnd = Math.max(1, to - from);
  const entry = assets.offices[shot.office];
  const camera = clear(shotCamera(shot, entry.map, beats, local));
  const cast = scene02Cast(entry.app, shot, active);

  // The activation burst lands on the first room as the first punch-in arrives; the dust puff on the door the
  // entering agent walks in from.
  const lightLocal = Math.min(beats[ZOOM_BEATS[0].beat] ?? 10, localEnd - 1);
  const lightCam = clear(shotCamera(shot, entry.map, beats, lightLocal));
  const lightAt = from + lightLocal;
  const doorAt = from + Math.min(4 + active * 2, localEnd - 1);
  const focus = tileToScreen(shot.zooms[0][0] + 0.5, shot.zooms[0][1] + 0.5);
  const fx = Math.round(lightCam.x + focus.x * lightCam.zoom);
  const fy = Math.round(lightCam.y + focus.y * lightCam.zoom);
  const door = entry.map.areas.find((area) => area.id === "entrance") ?? entry.map.areas[0];
  const doorCam = clear(shotCamera(shot, entry.map, beats, 4));
  const doorPoint = tileToScreen(door ? door.tx + door.w / 2 : 1, door ? door.ty + door.h / 2 : 1);
  const dx = Math.round(doorCam.x + doorPoint.x * doorCam.zoom);
  const dy = Math.round(doorCam.y + doorPoint.y * doorCam.zoom);

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <OfficeShot
        assets={assets}
        office={shot.office}
        scripts={cast}
        length={localEnd}
        frame={local}
        camera={camera}
        lights={officeLights(entry.map.areas)}
      />
      <RingPulse at={lightAt} x={fx} y={fy} radius={54} color="#7ee0ff" />
      <PixelBurst at={lightAt} x={fx} y={fy} count={22} seed={`02-light-${active}`} />
      <PixelFlash at={lightAt} duration={4} opacity={0.16} />
      <DustPuff at={doorAt} x={dx} y={dy} count={10} seed={`02-door-${active}`} />
      {shots.map((s, i) =>
        i === 0 ? null : (
          <PixelWipe
            key={`wipe-${i}`}
            coverAt={s.from - WIPE}
            coverDuration={WIPE}
            revealAt={s.from + 1}
            revealDuration={5}
            seed={`02-wipe-${i}`}
          />
        ),
      )}
      <AgentsPanel scripts={cast} local={local} sceneFrame={frame} enterAt={cueFrame(map, beat(6, 2)) - startFrame} folder={FOLDERS[active]} folders={FOLDERS.length} nameOffset={active * 6} />
    </AbsoluteFill>
  );
}
