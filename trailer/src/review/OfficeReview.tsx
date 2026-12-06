// Review composition (prompt-22, Phase 10): one trailer office with a working cast, every agent moved by the
// app's own movement code (sim.ts) and drawn the way the app draws it.
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {OfficeShot} from "../office/OfficeShot.tsx";
import {fitCamera, frameOn} from "../office/camera.ts";
import {workingCast} from "../office/cast.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";

export type OfficeReviewProps = {office: string; zoom: number; leads: number; helpers: number; warmup: number; focus?: [number, number]};

export function OfficeReview({office, zoom, leads, helpers, warmup, focus}: OfficeReviewProps) {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const assets = useOfficeAssets();
  const entry = assets?.offices[office];
  if (!assets || !entry) return null;
  return (
    <AbsoluteFill>
      <div className="trailer-design">
        <OfficeShot assets={assets} office={office} scripts={workingCast(entry.app, {leads, helpers, warmup})} length={durationInFrames}
          frame={frame} camera={focus ? frameOn(focus[0], focus[1], zoom) : fitCamera(entry.map, zoom)} />
      </div>
    </AbsoluteFill>
  );
}
