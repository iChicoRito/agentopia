import {AbsoluteFill, useCurrentFrame} from "remotion";
import {Flash} from "../effects";
import {OfficeStage} from "../office/OfficeStage.tsx";
import {assertBuildCoversMap, buildCues} from "../office/buildScript.ts";
import {fitCamera, frameOn} from "../office/camera.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import {SeatedOffice} from "./shared/SeatedOffice.tsx";
import type {Camera} from "../office/types.ts";
import {cueFrame, getBeatMap} from "../timing";
import type {SceneProps} from "../types.ts";
import {CapturedShot} from "./shared/CapturedShot.tsx";
import {PlaceholderCard} from "./shared/PlaceholderCard.tsx";
import {SCENE_04_CUES} from "./04/cues.ts";
import {SHOT_DEFS} from "./04/shots.ts";

export default function BuildOffice({cut, startFrame, recap}: SceneProps & {recap?: boolean}) {
  const frame = useCurrentFrame();
  const absolute = startFrame + frame;
  const map = getBeatMap(cut);
  const frames: Record<string, number> = {};
  if (cut === "main") for (const cue of SCENE_04_CUES) frames[cue.id] = cueFrame(map, cue.ref);
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;
  if (cut !== "main") {
    return <AbsoluteFill style={{backgroundColor: "#0b1020"}}><SeatedOffice assets={assets} frame={frame} startFrame={startFrame} /></AbsoluteFill>;
  }

  const build = buildCues(assets.map, assets.tiles, {
    // S04-01 covers the first bar, so the composed floor is ready when the recording ends.
    floor: frames["04-walls"],
    floorDuration: 0,
    walls: frames["04-walls"],
    wallsDuration: frames["04-desks"] - frames["04-walls"],
    structure: frames["04-walls"],
    desks: frames["04-desks"],
    seating: frames["04-seating"],
    storage: frames["04-equipment"],
    decor: frames["04-equipment"],
    equipment: frames["04-equipment"],
    other: frames["04-equipment"],
    rooms: frames["04-rooms"],
  });
  assertBuildCoversMap(assets.map, build);

  const wide = fitCamera(assets.map, 2);
  const cuts: {at: number; camera: Camera}[] = [
    {at: startFrame, camera: wide},
    {at: frames["04-walls"], camera: wide},
    {at: frames["04-desks"], camera: frameOn(7, 3, 3)},
    {at: frames["04-seating"], camera: frameOn(5, 8, 3)},
    {at: frames["04-equipment"], camera: wide},
    {at: frames["04-rooms"], camera: wide},
    {at: frames["04-pan"], camera: frameOn(3, 9, 3)},
    {at: frames["04-wide"], camera: wide},
  ];
  const camera = [...cuts].reverse().find((c) => c.at <= absolute)?.camera ?? wide;
  const local = (id: string) => frames[id] - startFrame;

  const shots = SHOT_DEFS.map((def) => ({
    def,
    spec: {
      id: def.id,
      file: def.file,
      start: cueFrame(map, def.from) - startFrame,
      end: cueFrame(map, def.to) - startFrame,
      available: def.available ?? false,
      note: def.note,
      crop: def.crop,
    },
  }));

  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <OfficeStage assets={assets} frame={absolute} camera={camera} build={build} background="void" showBubbles={false} roomsAt={recap ? undefined : frames["04-rooms"]} />
      {!recap && shots.map(({def, spec}) => {
        if (!def.inset) return <CapturedShot key={spec.id} spec={spec} frame={frame} />;
        if (frame < spec.start || frame >= spec.end) return null;
        return (
          <div
            key={spec.id}
            style={{
              position: "absolute",
              left: def.inset.x,
              top: def.inset.y,
              width: def.inset.w,
              height: def.inset.h,
              overflow: "hidden",
              border: "2px solid #d97757",
              boxSizing: "border-box",
            }}
          >
            {spec.available ? (
              <div
                style={{
                  width: 960,
                  height: 540,
                  transform: `scale(${def.inset.w / 960})`,
                  transformOrigin: "top left",
                }}
              >
                <CapturedShot spec={spec} frame={frame} />
              </div>
            ) : (
              <PlaceholderCard shot={spec.id} note={spec.note} frame={frame - spec.start} compact />
            )}
          </div>
        );
      })}
      <Flash at={local("04-desks")} duration={3} color="#fff6dc" opacity={0.18} />
      <Flash at={local("04-rooms")} duration={3} color="#fff6dc" opacity={0.15} />
    </AbsoluteFill>
  );
}
