// Vertical scene 08 — End card. The 16:9 end card adapted to 540x960: the moving theme backdrop
// flips through the showcase order to golden on the end accent, then holds the wordmark, subtitle,
// DOWNLOAD NOW button, split trademark lines, golden border pulse and two-pulse heartbeat.
import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Flash, ParticleBurst } from "../../effects";
import { cueFrame, frameOfTime, getBeatMap } from "../../timing";
import type { SceneProps } from "../../types";
import { KitButton } from "../../kit/KitButton";
import { KitSubtitle, subtitlePlacement } from "../../kit/KitSubtitle";
import { KitWordmark } from "../../kit/KitWordmark";
import { Label } from "../../kit/Label";
import { ThemeStage } from "../../kit/ThemeStage";
import { GRID_THEMES } from "../../kit/blitz";
import { CUES_08 } from "../../kit/cues";
import { cueFrameOf } from "../../kit/sceneTiming";
import { themeBurstColors } from "../../kit/themeFrame";
import { useTitleRoomPlates } from "../../kit/titleComposition";
import { VERTICAL_H, VERTICAL_W } from "../design";
import {
  endCardLayer,
  FLIP_SLOW_SECONDS,
  flipIndexAt,
  GOLDEN_FLASH_FRAMES,
  GOLDEN_FLASH_OPACITY,
  heartbeatScaleAt,
} from "../../scenes/08/plan";

/** Every theme but golden, in the showcase order; the main end card flips through them before landing on golden. */
const FLIP_THEMES = GRID_THEMES.filter((theme) => theme !== "golden");

const WORDMARK = {left: 20, top: 250, scale: 2} as const;
const SUBTITLE_SCALE = 3;
const CENTRE_X = VERTICAL_W / 2;
const BUTTON_TOP = 620;
/** The subtitle's top under the wordmark; its width is centred on the canvas separately. */
const SUBTITLE_TOP = subtitlePlacement(WORDMARK.left, WORDMARK.top, WORDMARK.scale).top;

/** The trademark line split in two so it keeps the main card's width on the narrower canvas. */
const TRADEMARK = [
  "All product names and logos are trademarks",
  "of their respective owners.",
] as const;

export default function VerticalEndCard({ startFrame, recap = false }: SceneProps) {
  const frame = useCurrentFrame();
  const abs = startFrame + frame;
  const map = getBeatMap("main");
  const timing = useMemo(() => {
    const frames = Object.fromEntries(
      CUES_08.map((cue) => [cue.id, cueFrameOf(map, cue)]),
    ) as Record<string, number>;
    return {frames, accent: cueFrame(map, {kind: "hit", id: "end-accent"})};
  }, [map]);

  const at = (id: string) => (timing.frames[id] ?? startFrame) - startFrame;
  const visible = (id: string) => abs >= (timing.frames[id] ?? Number.MAX_SAFE_INTEGER);
  const card = timing.frames.card ?? startFrame;
  const pressAt = timing.frames["press-start"] ?? startFrame;
  // The golden accent's border pulse: 1 at the accent, gone in ten frames.
  const pulseAge = abs - timing.accent;
  const pulse = pulseAge >= 0 && pulseAge < 10 ? 1 - pulseAge / 10 : 0;

  // From the card to the end accent the whole title screen flips through the theme order, one or two
  // frames each, then steps through the last nine themes so they visibly linger before golden lands.
  const ready = useTitleRoomPlates();
  const slowFrom = frameOfTime(FLIP_SLOW_SECONDS);
  const flipping = ready && abs >= card && abs < pressAt;
  const theme = flipping
    ? FLIP_THEMES[flipIndexAt(abs, card, pressAt, FLIP_THEMES.length, slowFrom)]
    : "golden";
  const goldenPulse = heartbeatScaleAt(abs, pressAt);
  const buttonFrame = Math.max(0, abs - card);
  const showing = visible("card");

  return (
    <AbsoluteFill style={{
      backgroundColor: "#05040b",
      overflow: "hidden",
      transform: goldenPulse === 1 ? undefined : `scale(${goldenPulse})`,
      transformOrigin: "50% 50%",
    }}>
      <ThemeStage theme={theme} layer={endCardLayer(true, flipping)} dim={0.2}
        width={VERTICAL_W} height={VERTICAL_H} />

      {showing ? (
        <KitWordmark theme={theme} scale={WORDMARK.scale} particles="seeded"
          style={{left: WORDMARK.left, top: WORDMARK.top}} />
      ) : null}
      {showing ? (
        <KitSubtitle theme={theme} scale={SUBTITLE_SCALE}
          style={{left: CENTRE_X, top: SUBTITLE_TOP, transform: "translateX(-50%)"}} />
      ) : null}

      {!recap && showing ? (
        <KitButton theme={theme} label="Download Now" scale={2} frame={buttonFrame}
          pressed={abs >= pressAt && abs < pressAt + 5}
          style={{left: CENTRE_X, top: BUTTON_TOP, transform: "translate(-50%, -50%)"}} />
      ) : null}

      {!recap ? TRADEMARK.map((line, index) => (
        <Label key={line} text={line} x={CENTRE_X} y={855 + index * 26} scale={2} center color="#a8b0c8"
          style={{transform: "translateX(-50%) scale(0.75)", transformOrigin: "top center"}} />
      )) : null}

      <Flash at={at("card")} duration={8} color="#fff6dc" opacity={0.15} />
      <ParticleBurst at={at("card")} duration={30} x={CENTRE_X} y={300} count={110}
        colors={themeBurstColors("golden")} seed="08-card" />
      <ParticleBurst at={at("press-start")} duration={24} x={CENTRE_X} y={680} count={60}
        colors={themeBurstColors("golden")} seed="08-start" />
      {pulse > 0 ? <div style={{
        position: "absolute", inset: 10, border: "8px solid #ffd34d", opacity: pulse, pointerEvents: "none",
      }} /> : null}
      <Flash at={at("press-start")} duration={GOLDEN_FLASH_FRAMES} color="#ffffff" opacity={GOLDEN_FLASH_OPACITY} />
    </AbsoluteFill>
  );
}
