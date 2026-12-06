import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { drawThemeLayer, paintThemeGradient } from "./themeFrame.ts";
import type { ThemeLayer } from "./types.ts";

export interface ThemeStageProps {
  theme: string;
  layer: ThemeLayer;
  /** Moving only; 1 = normal. */
  speed?: number;
  /** Design pixels, default 960x540. */
  width?: number;
  height?: number;
  /** 0..1 black overlay. */
  dim?: number;
  /** Solid underlay for scene layers; default the theme gradient. */
  fill?: string;
  /** Optional local frame override for tests and stills. */
  frame?: number;
  style?: CSSProperties;
}

export function ThemeStage({
  theme,
  layer,
  speed = 1,
  width = 960,
  height = 540,
  dim = 0,
  fill,
  frame: frameOverride,
  style,
}: ThemeStageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useCurrentFrame();
  const frame = frameOverride ?? current;

  useLayoutEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, width, height);
    } else {
      paintThemeGradient(ctx, theme, width, height);
    }
    if (layer !== "gradient") drawThemeLayer(ctx, theme, layer, frame, width, height, speed);
    if (dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, dim))})`;
      ctx.fillRect(0, 0, width, height);
    }
  }, [theme, layer, frame, speed, width, height, dim, fill]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={width}
      height={height}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        imageRendering: "pixelated",
        ...style,
      }}
    />
  );
}
