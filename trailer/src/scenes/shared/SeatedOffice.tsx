// A reduced office excerpt for the 60 s and 15 s cuts: the four agents already at work,
// or the completed office. No main-cut cue refs are resolved here, so short-cut maps stay valid.
import {OfficeStage} from "../../office/OfficeStage.tsx";
import {fitCamera} from "../../office/camera.ts";
import type {Actor, BuildCue, OfficeAssets} from "../../office/types.ts";

export function seatedActors(startFrame: number): Actor[] {
  const at = (id: string, character: Actor["character"], tx: number, ty: number, screen: "code" | "tests" | "reading" | "diff"): Actor => ({
    id,
    character,
    spawnAt: startFrame,
    spawn: {tx, ty},
    spawnFacing: "ne",
    keys: [{at: startFrame, tx, ty, facing: "ne", anim: "coding", seated: true, screen}],
  });
  return [
    at("claude", "claude", 10, 1, "code"),
    at("codex", "codex", 9, 1, "tests"),
    at("deepseek", "deepseek", 6, 1, "reading"),
    at("gemini", "gemini", 7, 1, "diff"),
  ];
}

export function SeatedOffice({
  assets,
  frame,
  startFrame,
  build,
}: {
  assets: OfficeAssets;
  frame: number;
  startFrame: number;
  build?: BuildCue[];
}) {
  return (
    <OfficeStage
      assets={assets}
      frame={startFrame + frame}
      camera={fitCamera(assets.map, 2)}
      actors={build ? [] : seatedActors(startFrame)}
      build={build}
      background="void"
      showBubbles={false}
    />
  );
}

