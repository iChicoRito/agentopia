// Review composition (W3): one of the office scenes at any frame, with the real main-map start, so a still can be
// rendered before or after W4 wires it into Main. Use `--props='{"scene":"04b"}' --frame=<n>`.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {mainSceneStarts, overlayCues} from "../effects/cues";
import {cueFrame, getBeatMap} from "../timing";
import ColdOpen from "../scenes/ColdOpen";
import OfficeAlive from "../scenes/02-OfficeAlive";
import AgentsAtWork from "../scenes/03b-AgentsAtWork";
import OfficeMontage from "../scenes/04b-OfficeMontage";
import OfficeFinale from "../scenes/07b-OfficeFinale";
import type {CueRef} from "../timing/types.ts";

export type SceneReviewProps = {scene: "01" | "02" | "03b" | "04b" | "07b"};

const END: Record<SceneReviewProps["scene"], CueRef> = {
  "01": mainSceneStarts["02"], "02": mainSceneStarts["03a"], "03b": mainSceneStarts["04"],
  "04b": mainSceneStarts["06"], "07b": overlayCues.recapStart,
};

const COMPONENTS = {
  "01": ColdOpen, "02": OfficeAlive, "03b": AgentsAtWork, "04b": OfficeMontage, "07b": OfficeFinale,
} as const;

export function SceneReview({scene}: SceneReviewProps) {
  const frame = useCurrentFrame();
  const map = getBeatMap("main");
  const startFrame = cueFrame(map, mainSceneStarts[scene]);
  const endFrame = cueFrame(map, END[scene]);
  const Component = COMPONENTS[scene];
  return (
    <AbsoluteFill>
      <div className="trailer-design">
        <Component cut="main" startFrame={startFrame} durationInFrames={endFrame - startFrame} />
      </div>
      <div style={{position: "absolute", right: 8, bottom: 6, font: "12px monospace", color: "#8fa3c8"}}>
        {scene} · frame {frame}
      </div>
    </AbsoluteFill>
  );
}
