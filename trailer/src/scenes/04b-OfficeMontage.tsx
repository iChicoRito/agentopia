// Scene 04 Part B. The 60 s and 15 s cuts show a short office montage. The main cut (prompt-24) shows the
// Integrations page as a pixel-art concept GUI instead (04b/Integrations.tsx).
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import {getBeatMap} from "../timing";
import type {SceneProps} from "../types.ts";
import {Integrations} from "./04b/Integrations.tsx";
import {ShortOfficeMontage} from "./shared/ShortOfficeMontage.tsx";

export default function OfficeMontage({cut, startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  if (!assets) return <AbsoluteFill style={{backgroundColor: "#0b1020"}} />;
  if (cut !== "main") {
    return (
      <AbsoluteFill style={{backgroundColor: "#0b1020"}}>
        <ShortOfficeMontage
          assets={assets}
          offices={cut === "15" ? ["Maker Workshop", "Research Library"] : ["Maker Workshop", "Research Library", "Open Bullpen"]}
          frame={frame}
          durationInFrames={durationInFrames}
        />
      </AbsoluteFill>
    );
  }

  const map = getBeatMap(cut);
  const beats = map.beats.map((b) => b.frame - startFrame).filter((at) => at >= 0 && at < durationInFrames);
  return <Integrations frame={frame} beats={beats} />;
}
