import { BACKGROUNDS, FX, THEMES, paintScene, paintSceneMatched, sceneFrame } from "./imports.ts";
import type { ThemeLayer } from "./types.ts";

export const DESIGN_WIDTH = 960;
export const DESIGN_HEIGHT = 540;
export const FPS = 30;

/** A known theme id; unknown ids fall back to golden, as the app does. */
export function themeId(theme: string): string {
  return THEMES.includes(theme) ? theme : "golden";
}

/** Copy of the kit's paintBackground, including its optional patterns and vignette. */
export function paintThemeGradient(
  ctx: CanvasRenderingContext2D,
  theme: string,
  width = DESIGN_WIDTH,
  height = DESIGN_HEIGHT,
): void {
  const [top, bottom, glow, pattern] = BACKGROUNDS[themeId(theme)] ?? BACKGROUNDS.golden;
  const line = ctx.createLinearGradient(0, 0, 0, height);
  line.addColorStop(0, top);
  line.addColorStop(1, bottom);
  ctx.fillStyle = line;
  ctx.fillRect(0, 0, width, height);

  const radius = Math.max(width, height) * 0.55;
  const radial = ctx.createRadialGradient(width / 2, height * 0.48, 0, width / 2, height * 0.48, radius);
  radial.addColorStop(0, `${glow}8c`);
  radial.addColorStop(1, `${glow}00`);
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  if (pattern === "grid") {
    const step = Math.max(8, Math.round(Math.min(width, height) / 18));
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let x = 0; x <= width; x += step) ctx.fillRect(x, 0, 1, height);
    for (let y = 0; y <= height; y += step) ctx.fillRect(0, y, width, 1);
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    for (let x = 0; x <= width; x += step * 5) ctx.fillRect(x, 0, 1, height);
    for (let y = 0; y <= height; y += step * 5) ctx.fillRect(0, y, width, 1);
  } else if (pattern === "glitch") {
    let seed = 1234567;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 120; i++) {
      const y = random() * height;
      const bandHeight = 1 + random() ** 3 * height * 0.1;
      const x = random() * width * 0.9 - width * 0.1;
      const bandWidth = width * (0.05 + random() * 0.55);
      const colour = random() < 0.5 ? "34,242,255" : "255,42,216";
      ctx.fillStyle = `rgba(${colour},${(0.05 + random() * 0.28).toFixed(3)})`;
      ctx.fillRect(x, y, bandWidth, bandHeight);
    }
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let i = 0; i < 18; i++) ctx.fillRect(random() * width * 0.7, random() * height, width * (0.1 + random() * 0.4), 1);
  } else if (pattern === "scan") {
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    const step = Math.max(3, Math.round(height / 160));
    for (let y = 0; y < height; y += step) ctx.fillRect(0, y, width, 1);
  }

  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

/** The layer's pixels, or null for the gradient (which has no pixel buffer). */
export function themePixels(
  theme: string,
  layer: Exclude<ThemeLayer, "gradient">,
  frame: number,
  width = DESIGN_WIDTH,
  height = DESIGN_HEIGHT,
  speed = 1,
): Uint32Array {
  const id = themeId(theme);
  if (layer === "scene") return new Uint32Array(paintScene(id, width, height));
  if (layer === "matched") return new Uint32Array(paintSceneMatched(id, width, height));
  // The kit reuses this buffer between calls, so copy it before another call.
  return new Uint32Array(sceneFrame(id, width, height, (frame / FPS) * 1000, layer === "moving-matched", speed));
}

/** Draw one theme layer at the design resolution. The caller owns clearing and any underlay. */
export function drawThemeLayer(
  ctx: CanvasRenderingContext2D,
  theme: string,
  layer: ThemeLayer,
  frame: number,
  width = DESIGN_WIDTH,
  height = DESIGN_HEIGHT,
  speed = 1,
): void {
  ctx.imageSmoothingEnabled = false;
  if (layer === "gradient") {
    paintThemeGradient(ctx, theme, width, height);
    return;
  }
  const pixels = themePixels(theme, layer, frame, width, height, speed);
  const image = ctx.createImageData(width, height);
  new Uint32Array(image.data.buffer).set(pixels);
  ctx.putImageData(image, 0, 0);
}

/** Exact burst colours for a theme, from the kit's FX preset. */
export function themeBurstColors(theme: string): readonly string[] {
  const preset = FX[themeId(theme)] ?? FX.golden;
  return preset.burst.map((hex) => `#${hex.replace("#", "")}`);
}

/** FX emitter colours, used by the seeded ambient particles. */
export function themeEmitterColors(theme: string): readonly string[] {
  const preset = FX[themeId(theme)] ?? FX.golden;
  return preset.emit.flatMap((emit) => emit.colors.map((hex) => `#${hex.replace("#", "")}`));
}
