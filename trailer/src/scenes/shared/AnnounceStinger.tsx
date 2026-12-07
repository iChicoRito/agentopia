import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { PixelBurst, PixelFlash } from "../../effects/pixelVfx.tsx";
import { Label } from "../../kit/Label.tsx";
import { ThemeStage } from "../../kit/ThemeStage.tsx";
import type { ThemeLayer } from "../../kit/types.ts";

/** Each card's look. The builder card sits on the Agent Command Center title screen (prompt-24). */
const CARDS = {
  "YOUR AGENT IS READY": { theme: "arcade", layer: "moving", dim: 0.75, color: "#ffd34d", width: 704, bursts: [185, 775] },
  "FEATURING OFFICE BUILDER": { theme: "command", layer: "matched", dim: 0.1, color: "#74ebdc", width: 792, bursts: [144, 816] },
  "CHOOSE YOUR THEMES": { theme: "rainbow", layer: "moving-matched", dim: 0.35, color: "#ffd34d", width: 704, bursts: [185, 775] },
} satisfies Record<string, { theme: string; layer: ThemeLayer; dim: number; color: string; width: number; bursts: number[] }>;

type Announcement = keyof typeof CARDS;

export default function AnnounceStinger({ text, durationInFrames }: {
  text: Announcement;
  durationInFrames: number;
}) {
  const frame = useCurrentFrame();
  const card = CARDS[text];
  const color = card.color;
  const edge = Math.max(1, Math.min(7, Math.floor(durationInFrames / 3)));
  const entrance = interpolate(frame, [0, edge], [0, 1], {
    easing: Easing.out(Easing.cubic), extrapolateRight: "clamp",
  });
  const exit = interpolate(frame, [durationInFrames - edge, durationInFrames], [1, 0], {
    easing: Easing.in(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const width = Math.round(card.width * entrance * exit);

  return (
    <AbsoluteFill style={{ background: "#070a16", overflow: "hidden" }}>
      <ThemeStage theme={card.theme} layer={card.layer} dim={card.dim} />
      <div style={{
        position: "absolute", left: Math.round((960 - width) / 2), top: 211, width, height: 118,
        boxSizing: "border-box", overflow: "hidden",
        background: "#141c30", borderBlock: `4px solid ${color}`,
      }}>
        <Label text={text} x={Math.round(width / 2)} y={38} center scale={4} color={color} />
      </div>
      <PixelBurst at={0} duration={22} x={card.bursts[0]} y={212} count={18}
        colors={[color, "#fff6dc"]} seed={`${text}-left`} />
      <PixelBurst at={0} duration={22} x={card.bursts[1]} y={328} count={18}
        colors={[color, "#fff6dc"]} seed={`${text}-right`} />
      <PixelFlash at={0} duration={4} color={color} opacity={0.18} />
    </AbsoluteFill>
  );
}
