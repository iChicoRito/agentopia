import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { LOGO } from "../../../src/ui/logo/logoCore";
import { SUBTITLE_GLYPH } from "./subtitleGlyph.ts";

const ALPH = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
// The kit's fixed subtitle colours by palette letter; B is the theme's outline colour.
const FIXED: Record<string, string> = { C: "#ffffff", F: "#a9b0be", G: "#8b93a4", I: "#d3d8e2" };
/** Half pixels the letters may hop up, as in the kit. */
const HOP = 2;
/** Where the subtitle sits in a KitWordmark box (default 22/14 margins), in logo pixels: under the g-p gap. */
export const SUBTITLE_OFFSET = { x: 22 + 118 / 2, y: 14 + 90 / 2 } as const;

const shine = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).map((v) => Math.round(v + (255 - v) * 0.6));
  return `rgb(${c.join(",")})`;
};

export interface KitSubtitleProps {
  theme: string;
  /** The wordmark's scale; the subtitle's half pixels are half of it (use an even number of output pixels). */
  scale?: number;
  frame?: number;
  style?: CSSProperties;
}

/**
 * "YOUR AI AGENT OFFICE" as the logo kit's 'sub' mode draws it: half-size chunky letters in white, outlined in the
 * theme's outline colour, hopping in the title's bounce wave and caught by the same shine sweep. Place it at the
 * wordmark's left/top plus SUBTITLE_OFFSET * scale, minus HOP half pixels for the hop room.
 */
export function KitSubtitle({ theme, scale = 3, frame: frameOverride, style }: KitSubtitleProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useCurrentFrame();
  const frame = frameOverride ?? current;
  const { w, h, rows, letters } = SUBTITLE_GLYPH;

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h + HOP);
    const outline = `#${(LOGO.themes[theme] ?? LOGO.themes.golden)[0].replace("#", "")}`;
    // The same clock as KitWordmark's logo.draw(frame * 1000 / 30) at speed 1 and amplitude 2.
    const s = frame / 30;
    const cyc = (s % 3.2) / 1.4;
    const band = cyc < 1 ? -40 + cyc * (LOGO.w + 80) : -1e9;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = rows[y][x];
        if (cell === ".") continue;
        const li = ALPH.indexOf(letters[y][x]);
        const dy = Math.round(-Math.max(0, Math.sin(s * 3 - li * 0.55)) * HOP);
        const base = cell === "B" ? outline : FIXED[cell];
        const d = (118 + x) / 2 + ((90 + y) / 2) * 0.6 - band;
        const lit = cell !== "B" && ((d >= 0 && d < 6) || (d >= 9 && d < 11));
        ctx.fillStyle = lit ? shine(base) : base;
        ctx.fillRect(x, y + HOP + dy, 1, 1);
      }
    }
  }, [frame, theme, w, h, rows, letters]);

  const half = scale / 2;
  return (
    <canvas
      ref={canvas}
      aria-label="YOUR AI AGENT OFFICE"
      width={w}
      height={h + HOP}
      style={{
        position: "absolute",
        width: w * half,
        height: (h + HOP) * half,
        imageRendering: "pixelated",
        ...style,
      }}
    />
  );
}

/** CSS left/top for the subtitle under a KitWordmark placed at (left, top) with `scale`. */
export function subtitlePlacement(left: number, top: number, scale = 3) {
  return { left: left + SUBTITLE_OFFSET.x * scale, top: top + SUBTITLE_OFFSET.y * scale - (HOP * scale) / 2 };
}
