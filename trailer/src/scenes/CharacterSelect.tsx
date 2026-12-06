import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { ROBOTS } from "../../../src/office/characters/identity";
import { PixelBurst, SparkShower } from "../effects/pixelVfx.tsx";
import { Label } from "../kit/Label.tsx";
import { ThemeStage } from "../kit/ThemeStage.tsx";
import { useOfficeAssets } from "../office/useOfficeAssets.ts";
import { cueFrame, getBeatMap, selectionCues } from "../timing";
import type { SceneProps } from "../types";
import AnnounceStinger from "./shared/AnnounceStinger.tsx";
import { AgentCarousel } from "./03a/AgentCarousel.tsx";
import { Portrait } from "./03a/Portrait.tsx";

const LEADS = [
  { id: "claude", name: "Claude" }, { id: "codex", name: "Codex" },
  { id: "gemini", name: "Gemini" }, { id: "deepseek", name: "DeepSeek" },
  { id: "robot", name: "+ more" },
] as const;
const GOLD = "#ffd34d";
const TEAL = "#74ebdc";

export default function CharacterSelect(props: SceneProps) {
  // The main trailer uses the carousel layout (prompt-23); the social cuts keep the lineup row.
  return props.cut === "main" ? <AgentCarousel {...props} /> : <Lineup {...props} />;
}

function Lineup({ cut, startFrame, durationInFrames, recap }: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  const map = getBeatMap(cut);
  const end = startFrame + durationInFrames;
  const beats = map.beats.filter(beat => beat.frame >= startFrame && beat.frame < end);
  const locks = selectionCues(cut).map(cue => cueFrame(map, cue.ref) - startFrame);
  const current = locks.findLastIndex(at => at <= frame);
  // Two robot groups on destination beats 6 and 7, the ready stinger on beat 9.
  const robotsAt = [beats[5]?.frame ?? end, beats[6]?.frame ?? end];
  const ready = (beats[8]?.frame ?? end) - startFrame;

  return (
    <AbsoluteFill style={{ background: "#070a16", overflow: "hidden" }}>
      <ThemeStage theme="arcade" layer="gradient" />
      {!recap && <Label text="SELECT YOUR AGENTS" x={480} y={40} scale={4} center color={GOLD} />}
      <Label text="PRIMARY AGENTS" x={68} y={96} color="#e5eaf7" />
      {LEADS.map(({ id, name }, index) => {
        const x = 68 + index * 168;
        const locked = index <= current;
        const active = index === current && frame < robotsAt[0] - startFrame;
        const age = frame - locks[index];
        return <div key={id}>
          {active && <Label text="P1" x={x + 76} y={114} center color={GOLD} />}
          <div style={{
            position: "absolute", left: x, top: 140, width: 152, height: 166,
            boxSizing: "border-box", border: `3px solid ${active ? GOLD : locked ? "#7b81a8" : "#343e5c"}`,
            background: active ? "#2a2748" : "#171d33", overflow: "hidden",
          }}>
            <div style={{
              position: "absolute", left: 20, right: 20, top: 108, height: 3,
              background: active ? GOLD : "#323e61",
            }} />
            {locked && assets && <Portrait sheet={assets.characters[id]} age={age} x={73} y={105} scale={4} />}
            <Label text={name} x={73} y={124} center color={active ? GOLD : "#e5eaf7"} />
          </div>
          <SparkShower at={locks[index]} duration={12} x={x + 76} y={217} count={12} speed={3}
            colors={[GOLD, "#fff6dc", "#b0a6ff"]} seed={`lock-${id}`} />
        </div>;
      })}

      <Label text="ROBOT SUB-AGENTS" x={68} y={340} color={TEAL} />
      {ROBOTS.map((id, index) => {
        const group = Math.floor(index / 6);
        const at = robotsAt[group] - startFrame;
        const x = 29 + index * 76;
        const revealed = frame >= at;
        return <div key={id}>
          <div style={{
            position: "absolute", left: x, top: 373, width: 66, height: 105, overflow: "hidden",
            boxSizing: "border-box", border: `2px solid ${revealed ? "#4b7e91" : "#27384e"}`,
            background: revealed ? "#152d40" : "#122035",
          }}>
            <div style={{
              position: "absolute", left: 9, right: 9, top: 75, height: 2,
              background: revealed ? TEAL : "#27384e",
            }} />
            {revealed && assets && <Portrait sheet={assets.characters[id]} age={frame - at} x={31} y={73} scale={2} />}
          </div>
          <PixelBurst at={at} duration={10} x={x + 33} y={425} count={8} speed={3}
            colors={[TEAL, "#f2fff7"]} seed={`reveal-${id}`} />
        </div>;
      })}
      {!recap && ready < durationInFrames && (
        <Sequence from={ready} durationInFrames={durationInFrames - ready} name="Your agent is ready">
          <AnnounceStinger text="YOUR AGENT IS READY" durationInFrames={durationInFrames - ready} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
