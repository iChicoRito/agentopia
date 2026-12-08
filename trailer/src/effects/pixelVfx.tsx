// Original pixel VFX components (prompt-22, Phase 5): crisp, frame-driven, deterministic. Every effect reads
// the current frame only; the maths lives in ./pixelVfx.ts. Use these for hits, office activation, arrivals,
// object placement, office changes and theme changes. They draw over the office; keep them clear of UI text.
import type {CSSProperties} from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {
  burst, dust, sparks, wipeBlocks, WIPE, GOLD, DUST, type VfxParticle,
} from "./pixelVfx.ts";

const blockStyle = (p: VfxParticle): CSSProperties => ({
  position: "absolute",
  left: p.x,
  top: p.y,
  width: p.size,
  height: p.size,
  backgroundColor: p.color,
  opacity: p.alpha,
  pointerEvents: "none",
});

function Blocks({particles}: {particles: VfxParticle[]}) {
  return (
    <>
      {particles.map((p, i) => (
        <div key={i} style={blockStyle(p)} />
      ))}
    </>
  );
}

/** A radial burst of square blocks. `x`/`y` are design px on the 960x540 canvas. */
export function PixelBurst({at, x, y, duration = 16, count = 24, colors = GOLD, seed, speed = 6, gravity = 0.35}: {
  at: number; x: number; y: number; duration?: number; count?: number; colors?: readonly string[];
  seed: string; speed?: number; gravity?: number;
}) {
  const age = useCurrentFrame() - at;
  const particles = burst(seed, count, age, {x, y, duration, colors, speed, gravity});
  if (!particles.length) return null;
  return <AbsoluteFill style={{pointerEvents: "none"}}><Blocks particles={particles} /></AbsoluteFill>;
}

/** Upward sparks with gravity and a two-block streak each. */
export function SparkShower({at, x, y, duration = 18, count = 14, colors = GOLD, seed, speed = 8, gravity = 0.5}: {
  at: number; x: number; y: number; duration?: number; count?: number; colors?: readonly string[];
  seed: string; speed?: number; gravity?: number;
}) {
  const age = useCurrentFrame() - at;
  const particles = sparks(seed, count, age, {x, y, duration, colors, speed, gravity});
  if (!particles.length) return null;
  return <AbsoluteFill style={{pointerEvents: "none"}}><Blocks particles={particles} /></AbsoluteFill>;
}

/** A low, slow dust puff: an object landing, a desk arriving, an agent dropping in. */
export function DustPuff({at, x, y, duration = 14, count = 12, colors = DUST, seed, speed = 2.2}: {
  at: number; x: number; y: number; duration?: number; count?: number; colors?: readonly string[];
  seed: string; speed?: number;
}) {
  const age = useCurrentFrame() - at;
  const particles = dust(seed, count, age, {x, y, duration, colors, speed});
  if (!particles.length) return null;
  return <AbsoluteFill style={{pointerEvents: "none"}}><Blocks particles={particles} /></AbsoluteFill>;
}

/** A full-screen flash in stepped pixel opacity, never a smooth fade. */
export function PixelFlash({at, duration = 4, color = "#fff6dc", opacity = 0.35}: {
  at: number; duration?: number; color?: string; opacity?: number;
}) {
  const age = useCurrentFrame() - at;
  if (age < 0 || age >= duration) return null;
  const steps = [1, 0.6, 0.3, 0.12];
  return <AbsoluteFill style={{backgroundColor: color, opacity: opacity * (steps[Math.min(steps.length - 1, age)] ?? 0), pointerEvents: "none"}} />;
}

/** An expanding isometric diamond ring: an office or a desk switching on. */
export function RingPulse({at, x, y, duration = 14, radius = 56, color = "#fff6dc", thickness = 2, opacity = 0.9}: {
  at: number; x: number; y: number; duration?: number; radius?: number; color?: string; thickness?: number; opacity?: number;
}) {
  const age = useCurrentFrame() - at;
  if (age < 0 || age >= duration) return null;
  const t = age / duration;
  const r = Math.max(2, Math.round(radius * (1 - (1 - t) ** 2)));
  const alpha = opacity * (1 - t);
  const blocks: {x: number; y: number}[] = [];
  // The diamond |dx|/r + |dy|/(r/2) = 1, walked in whole 2 px steps.
  for (let dx = -r; dx <= r; dx += 2) {
    const dy = Math.round(((r - Math.abs(dx)) / 2) / 2) * 2;
    blocks.push({x: x + dx, y: y + dy}, {x: x + dx, y: y - dy});
  }
  return (
    <AbsoluteFill style={{pointerEvents: "none", opacity: alpha}}>
      {blocks.map((b, i) => (
        <div key={i} style={{position: "absolute", left: b.x, top: b.y, width: thickness + 1, height: thickness + 1, backgroundColor: color}} />
      ))}
    </AbsoluteFill>
  );
}

/**
 * A pixel-block dissolve that covers the whole screen and clears again. `coverAt` starts the cover,
 * `revealAt` starts the clear; hold an office change under the full cover between the two.
 */
export function PixelWipe({coverAt, coverDuration = 6, revealAt, revealDuration = 6, seed, color = "#0b1020", accent = "#1b2440", cols = WIPE.cols, rows = WIPE.rows, size = WIPE.size}: {
  coverAt: number; coverDuration?: number; revealAt: number; revealDuration?: number;
  seed: string; color?: string; accent?: string;
  cols?: number; rows?: number; size?: number;
}) {
  const frame = useCurrentFrame();
  if (frame < coverAt || frame >= revealAt + revealDuration) return null;
  const covered = frame < revealAt;
  const progress = covered ? (frame - coverAt) / Math.max(1, coverDuration) : (frame - revealAt) / Math.max(1, revealDuration);
  const blocks = wipeBlocks(seed, progress, covered ? "cover" : "reveal", {cols, rows, size});
  return (
    <AbsoluteFill style={{pointerEvents: "none", overflow: "hidden"}}>
      {blocks.map((b) => (
        <div key={b.index} style={{position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, backgroundColor: b.index % 5 === 0 ? accent : color}} />
      ))}
    </AbsoluteFill>
  );
}
