// Scene 02 in the vertical edition: the same three approved offices, each one lighting up and filling with leads and
// robot sub-agents while the camera, centred on the whole office, punches in on a room and back out twice on the beat.
// The 16:9 scene's office shots, cast, camera track and VFX are reused unchanged, but the camera is fitted to a
// 540x440 portrait window and the app's Agents panel becomes a 540x300 bottom sheet instead of a right-hand rail.
// The current office's background pattern fills the whole 540x960 frame behind both.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {patternById} from "../../../../src/office/backgrounds";
import {beat} from "../../effects/cues.ts";
import {DustPuff, PixelBurst, PixelFlash, PixelWipe, RingPulse} from "../../effects/pixelVfx.tsx";
import {tileToScreen} from "../../office/iso.ts";
import {officeLights} from "../../office/lights.ts";
import {OfficeShot} from "../../office/OfficeShot.tsx";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {useOfficeAssets} from "../../office/useOfficeAssets.ts";
import {fitCamera} from "../../office/camera.ts";
import {SCENE_02_OFFICES, scene02Cast, ZOOM_BEATS} from "../../scenes/02/script.ts";
import {cueFrame, getBeatMap} from "../../timing";
import type {SceneProps} from "../../types.ts";
import {PortraitAgentsPanel} from "../components/PortraitAgentsPanel.tsx";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

const WIPE = 4;
/** The office viewport in the 540x960 frame: full width, set below the top margin, clear of the Agents sheet. */
const OFFICE_Y = 40;
const OFFICE_H = 440;
const OFFICE_DESIGN = {width: VERTICAL_W, height: OFFICE_H};
/** The project folder each office's agents work in, as the Agents panel groups them. */
const FOLDERS = ["agentopia", "web-shop", "mobile-app"];

/**
 * The full-bleed pattern is shifted up by the remainder of the office offset over the pattern tile, so its repeat
 * lines up with the PatternBackdrop inside OfficeShot. Without the shift the 540x440 office window would show a
 * pattern seam along its top and bottom edges.
 */
function backdropAlign(background: {pattern: string} | undefined): {top: number; height: number} {
  const pattern = background ? patternById(background.pattern) : undefined;
  const offset = pattern ? (pattern.h - (OFFICE_Y % pattern.h)) % pattern.h : 0;
  return {top: -offset, height: VERTICAL_H + offset};
}

export default function OfficeAliveVertical({startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;

  // The vertical edition only runs the main cut, so every cue resolves through the main beat map.
  const map = getBeatMap("main");
  const shots = SCENE_02_OFFICES.map((shot) => {
    const from = cueFrame(map, shot.from);
    const to = cueFrame(map, shot.to);
    const beats = map.beats.filter((entry) => entry.frame >= from && entry.frame < to).map((entry) => entry.frame - from);
    return {shot, beats, from: from - startFrame, to: to - startFrame};
  });
  const active = Math.max(0, shots.findLastIndex((s) => s.from <= frame));
  const {shot, beats, from, to} = shots[active];
  const local = frame - from;
  const localEnd = Math.max(1, to - from);
  const entry = assets.offices[shot.office];
  // A fit camera at zoom 1 shows the whole office (walls included) inside the 540x440 window. The landscape
  // punch-ins are intentionally removed here: they cropped the office at the top and sides of the portrait frame.
  const camera = fitCamera(entry.map, 1, OFFICE_DESIGN);
  const cast = scene02Cast(entry.app, shot, active);

  // The activation burst lands on the first room as the first beat arrives; the dust puff on the door the
  // entering agent walks in from. Both are positioned in the office viewport, so they move with its camera.
  const lightLocal = Math.min(beats[ZOOM_BEATS[0].beat] ?? 10, localEnd - 1);
  const lightAt = from + lightLocal;
  const doorAt = from + Math.min(4 + active * 2, localEnd - 1);
  const focus = tileToScreen(shot.zooms[0][0] + 0.5, shot.zooms[0][1] + 0.5);
  const fx = Math.round(camera.x + focus.x * camera.zoom);
  const fy = Math.round(camera.y + focus.y * camera.zoom);
  const door = entry.map.areas.find((area) => area.id === "entrance") ?? entry.map.areas[0];
  const doorPoint = tileToScreen(door ? door.tx + door.w / 2 : 1, door ? door.ty + door.h / 2 : 1);
  const dx = Math.round(camera.x + doorPoint.x * camera.zoom);
  const dy = Math.round(camera.y + doorPoint.y * camera.zoom);
  const backdrop = backdropAlign(entry.app.background);

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020", overflow: "hidden"}}>
      {/* The same shot time base as OfficeShot's own backdrop, so the pattern drifts with the office and lines up. */}
      <div style={{position: "absolute", left: 0, top: backdrop.top, width: VERTICAL_W, height: backdrop.height}}>
        <PatternBackdrop background={entry.app.background} frame={local} />
      </div>
      <div style={{position: "absolute", left: 0, top: OFFICE_Y, width: VERTICAL_W, height: OFFICE_H, overflow: "hidden"}}>
        <OfficeShot
          assets={assets}
          office={shot.office}
          scripts={cast}
          length={localEnd}
          frame={local}
          camera={camera}
          lights={officeLights(entry.map.areas)}
          width={VERTICAL_W}
          height={OFFICE_H}
        />
        <RingPulse at={lightAt} x={fx} y={fy} radius={54} color="#7ee0ff" />
        <PixelBurst at={lightAt} x={fx} y={fy} count={22} seed={`02-light-${active}`} />
        <DustPuff at={doorAt} x={dx} y={dy} count={10} seed={`02-door-${active}`} />
      </div>
      <PixelFlash at={lightAt} duration={4} opacity={0.16} />
      {shots.map((s, i) =>
        i === 0 ? null : (
          <PixelWipe
            key={`wipe-${i}`}
            coverAt={s.from - WIPE}
            coverDuration={WIPE}
            revealAt={s.from + 1}
            revealDuration={5}
            seed={`02-wipe-${i}`}
            cols={17}
            rows={30}
            size={32}
          />
        ),
      )}
      <PortraitAgentsPanel
        scripts={cast}
        local={local}
        sceneFrame={frame}
        enterAt={cueFrame(map, beat(6, 2)) - startFrame}
        folder={FOLDERS[active]}
        folders={FOLDERS.length}
        nameOffset={active * 6}
      />
    </AbsoluteFill>
  );
}
