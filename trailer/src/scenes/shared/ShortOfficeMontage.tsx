// A live office excerpt for the 60 s and 15 s cuts: real offices with a working cast and an eased drift,
// never the legacy SeatedOffice path and never a main-cut cue.
import {AbsoluteFill} from "remotion";
import {OfficeShot} from "../../office/OfficeShot.tsx";
import {officeCast} from "../../office/cast.ts";
import {cameraAt, fitZoom, frameOn} from "../../office/camera.ts";
import {officeLights} from "../../office/lights.ts";
import type {OfficeAssets} from "../../office/types.ts";

export function ShortOfficeMontage({assets, offices, frame, durationInFrames, leads = 4, helpers = 3}: {
  assets: OfficeAssets;
  offices: readonly string[];
  frame: number;
  durationInFrames: number;
  leads?: number;
  helpers?: number;
}) {
  const count = Math.max(1, offices.length);
  const per = Math.max(1, Math.floor(durationInFrames / count));
  const index = Math.min(count - 1, Math.max(0, Math.floor(frame / per)));
  const office = offices[index];
  const entry = assets.offices[office];
  if (!entry) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;
  const local = frame - index * per;
  const length = index === count - 1 ? Math.max(1, durationInFrames - index * per) : per;
  const zoom = fitZoom(entry.map);
  const cx = entry.map.width / 2;
  const cy = entry.map.height / 2;
  const camera = cameraAt(
    [
      {at: 0, camera: frameOn(cx - 2, cy - 1.5, zoom)},
      {at: length, camera: frameOn(cx + 2, cy + 1.5, zoom), move: length},
    ],
    local,
  );
  return (
    <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
      <OfficeShot
        assets={assets}
        office={office}
        scripts={officeCast(entry.app, {leads, helpers, warmup: -6, every: 8, offset: index * 3})}
        length={length}
        frame={local}
        camera={camera}
        lights={officeLights(entry.map.areas)}
      />
    </AbsoluteFill>
  );
}
