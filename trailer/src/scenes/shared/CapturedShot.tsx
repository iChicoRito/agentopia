// A captured app screen for scene 03b/04. If the recording has not arrived, a marked placeholder.
import {Video} from "@remotion/media";
import {Sequence, staticFile} from "remotion";
import {PlaceholderCard} from "./PlaceholderCard";

export type ShotSpec = {
  id: string;
  /** Path under public/, for example `media/recordings/S03B-01-home-wide.mp4`. */
  file: string;
  /** Scene-local frames, end exclusive. */
  start: number;
  end: number;
  trimBefore?: number;
  /** Set true only when the recording exists; the placeholder is shown otherwise. */
  available?: boolean;
  /** Crop in 960x540 design px. */
  crop?: {x: number; y: number; w: number; h: number};
  note?: string;
};

export function CapturedShot({spec, frame}: {spec: ShotSpec; frame: number}) {
  const length = spec.end - spec.start;
  if (length <= 0) return null;
  const local = frame - spec.start;
  if (local < 0 || local >= length) return null;
  return (
    <Sequence from={spec.start} durationInFrames={length} name={`shot ${spec.id}`}>
      {spec.available ? (
        <div style={{position: "absolute", inset: 0, overflow: "hidden", background: "#000"}}>
          <Video
            src={staticFile(spec.file)}
            muted
            trimBefore={spec.trimBefore ?? 0}
            style={
              spec.crop
                ? {
                    position: "absolute",
                    width: (960 / spec.crop.w) * 960,
                    height: (540 / spec.crop.h) * 540,
                    left: -spec.crop.x * (960 / spec.crop.w),
                    top: -spec.crop.y * (540 / spec.crop.h),
                  }
                : {width: "100%", height: "100%", objectFit: "cover"}
            }
          />
        </div>
      ) : (
        <PlaceholderCard shot={spec.id} note={spec.note} frame={local} />
      )}
    </Sequence>
  );
}
