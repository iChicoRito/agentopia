import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { renderStinger } from "./imports.ts";

export interface KitStingerProps {
  theme: string;
  /** Scene-local frame where p = 0. */
  startFrame: number;
  /** Scene-local frame where p = 0.5; the visual cut. */
  cutFrame: number;
  /** Scene-local frame where p = 1. */
  endFrame: number;
  width?: number;
  height?: number;
  frame?: number;
  opacity?: number;
  style?: CSSProperties;
}

/** Piecewise progress: 0 at start, 0.5 at cut, 1 at end. */
export function stingerProgress(frame: number, start: number, cut: number, end: number): number {
  if (frame <= start) return 0;
  if (frame >= end) return 1;
  if (frame < cut) return 0.5 * ((frame - start) / Math.max(1, cut - start));
  return 0.5 + 0.5 * ((frame - cut) / Math.max(1, end - cut));
}

/** Pure stinger pixels for one progress value; W4's Stinger can call this. */
export function renderStingerFrame(
  theme: string,
  progress: number,
  width = 960,
  height = 540,
): Uint32Array {
  return new Uint32Array(renderStinger(theme, Math.max(0, Math.min(1, progress)), width, height));
}

export function KitStinger({
  theme,
  startFrame,
  cutFrame,
  endFrame,
  width = 960,
  height = 540,
  frame: frameOverride,
  opacity = 1,
  style,
}: KitStingerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useCurrentFrame();
  const frame = frameOverride ?? current;
  const visible = frame >= startFrame && frame <= endFrame;
  // The kit is authored for a ~300 px grid. Render at that native grid and let
  // the browser scale the canvas up by a whole factor with nearest-neighbour.
  const factor = Math.max(1, Math.round(Math.max(width, height) / 300));
  const gridWidth = Math.max(8, Math.ceil(width / factor));
  const gridHeight = Math.max(8, Math.ceil(height / factor));

  useLayoutEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    if (!visible) {
      ctx.clearRect(0, 0, gridWidth, gridHeight);
      return;
    }
    const pixels = renderStingerFrame(theme, stingerProgress(frame, startFrame, cutFrame, endFrame), gridWidth, gridHeight);
    const image = ctx.createImageData(gridWidth, gridHeight);
    new Uint32Array(image.data.buffer).set(pixels);
    ctx.putImageData(image, 0, 0);
  }, [theme, startFrame, cutFrame, endFrame, frame, gridWidth, gridHeight, visible]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={gridWidth}
      height={gridHeight}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        pointerEvents: "none",
        imageRendering: "pixelated",
        opacity,
        ...style,
      }}
    />
  );
}
