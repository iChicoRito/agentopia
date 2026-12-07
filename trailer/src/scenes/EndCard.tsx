import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Flash, ParticleBurst } from "../effects";
import { frameOfTime, getBeatMap, hitAt } from "../timing";
import type { SceneProps } from "../types";
import { KitButton } from "../kit/KitButton.tsx";
import { KitSubtitle, subtitlePlacement } from "../kit/KitSubtitle.tsx";
import { KitWordmark } from "../kit/KitWordmark.tsx";
import { Label } from "../kit/Label.tsx";
import { ThemeStage } from "../kit/ThemeStage.tsx";
import { GRID_THEMES } from "../kit/blitz.ts";
import { CUES_08 } from "../kit/cues.ts";
import { cueFrameOf, cutCueFrames } from "../kit/sceneTiming.ts";
import { themeBurstColors } from "../kit/themeFrame.ts";
import { useTitleRoomPlates } from "../kit/titleComposition.ts";
import {
  endCardLayer,
  FLIP_SLOW_SECONDS,
  flipIndexAt,
  GOLDEN_FLASH_FRAMES,
  GOLDEN_FLASH_OPACITY,
  heartbeatScaleAt,
} from "./08/plan.ts";

/** Every theme but golden, in the showcase order; the main end card flips through them before landing on golden. */
const FLIP_THEMES = GRID_THEMES.filter((theme) => theme !== "golden");

type EndCardProps = SceneProps & {recap?: boolean};

export default function EndCard({ cut, startFrame, durationInFrames, recap = false }: EndCardProps) {
  const frame = useCurrentFrame();
  const abs = startFrame + frame;
  const map = getBeatMap(cut);
  const timing = useMemo(() => {
    const frames = cut === "main"
      ? CUES_08.map((cue) => cueFrameOf(map, cue))
      : cutCueFrames(map, startFrame, durationInFrames, CUES_08.length);
    const resolved = Object.fromEntries(CUES_08.map((cue, index) => [cue.id, frames[index]])) as Record<string, number>;
    const cadence = hitAt(map, cut === "main" ? "end-accent" : cut === "60" ? "cadence" : "tagline-3")?.frame;
    return {frames: resolved, cadence};
  }, [cut, map, startFrame, durationInFrames]);

  const at = (id: string) => (timing.frames[id] ?? startFrame) - startFrame;
  const visible = (id: string) => cut !== "main" || abs >= (timing.frames[id] ?? Number.MAX_SAFE_INTEGER);
  const pulseAge = timing.cadence === undefined ? -1 : abs - timing.cadence;
  const pulse = pulseAge >= 0 && pulseAge < 10 ? 1 - pulseAge / 10 : 0;
  // The main button shows with the title and is pressed on the end accent. The cuts reveal it on the accent.
  const main = cut === "main";
  const pressAt = timing.frames["press-start"] ?? startFrame;
  const buttonShown = main ? visible("card") : visible("press-start");
  const buttonFrame = Math.max(0, abs - (main ? timing.frames.card ?? startFrame : pressAt));
  // Main: from the card to the end accent the whole title screen flips through the theme order, one or two frames
  // each. From 1:25.5 the flip steps: the last nine themes hold 3-8 frames each, so they visibly linger before golden lands on the accent.
  const ready = useTitleRoomPlates();
  const card = timing.frames.card ?? startFrame;
  const slowFrom = frameOfTime(FLIP_SLOW_SECONDS);
  const flipping = main && ready && abs >= card && abs < pressAt;
  const theme = flipping ? FLIP_THEMES[flipIndexAt(abs, card, pressAt, FLIP_THEMES.length, slowFrom)] : "golden";
  const goldenPulse = main ? heartbeatScaleAt(abs, pressAt) : 1;

  return (
    <AbsoluteFill style={{
      backgroundColor: "#05040b",
      overflow: "hidden",
      transform: goldenPulse === 1 ? undefined : `scale(${goldenPulse})`,
      transformOrigin: "50% 50%",
    }}>
      <ThemeStage theme={theme} layer={endCardLayer(main, flipping)}
        dim={main ? 0.2 : 0.35} />

      {visible("card") ? (
        <KitWordmark theme={theme} scale={3} particles={main ? "seeded" : "off"} style={{ left: 105, top: 34 }} />
      ) : null}
      {main && visible("card") ? (
        <KitSubtitle theme={theme} scale={3} style={subtitlePlacement(105, 34)} />
      ) : null}

      {!recap && buttonShown ? (
        <KitButton theme={theme} label={main ? "Download Now" : "START"} scale={3} frame={buttonFrame}
          pressed={main && abs >= pressAt && abs < pressAt + 5}
          style={{ left: 480, top: 330, transform: "translateX(-50%)" }} />
      ) : null}

      {!main && !recap && visible("release") ? (
        <Label text="December 6 2026" x={480} y={468} scale={2} center color="#ffd34d" />
      ) : null}
      {!recap ? (
        <Label
          text="All product names and logos are trademarks of their respective owners."
          x={480}
          y={506}
          scale={2}
          center
          color="#a8b0c8"
          style={main ? {transform: "translateX(-50%) scale(0.75)", transformOrigin: "top center"} : undefined}
        />
      ) : null}

      {cut === "main" ? <Flash at={at("card")} duration={8} color="#fff6dc" opacity={0.15} /> : null}
      {main ? <ParticleBurst at={at("card")} duration={30} x={480} y={170} count={110} colors={themeBurstColors("golden")} seed="08-card" /> : null}
      {main ? <ParticleBurst at={at("press-start")} duration={24} x={480} y={380} count={60} colors={themeBurstColors("golden")} seed="08-start" /> : null}
      {pulse > 0 ? <div style={{ position: "absolute", inset: 10, border: "8px solid #ffd34d", opacity: pulse, pointerEvents: "none" }} /> : null}
      {main ? <Flash at={at("press-start")} duration={GOLDEN_FLASH_FRAMES} color="#ffffff" opacity={GOLDEN_FLASH_OPACITY} /> : null}
    </AbsoluteFill>
  );
}
