import { createLogoCanvas, paintBackground, resolveLogoTheme, type FxPreset } from "../logo/logoCore";
import { oklchToRgb, parseOklch } from "../theme/color";

/** The internal pixel size of an artwork frame: rows show it 1:1, the hero at 2x. */
export const ARTWORK_FIELD = 56;

/** One static frame per theme (and per neutral brand colour); the live hero and current row are not cached. */
const FRAMES = new Map<string, HTMLCanvasElement>();

/** The cache key for a track's artwork: the theme id, or the neutral tile's brand colour. */
export function artworkKey(theme: string | null, neutralBrand: string = ""): string {
  return theme === null ? `neutral:${neutralBrand}` : `theme:${theme}`;
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

function channels(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Mix two 6-digit hex colours; `t` is the share of `b`. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  return toHex((ar + (br - ar) * t) / 255, (ag + (bg - ag) * t) / 255, (ab + (bb - ab) * t) / 255);
}

const FALLBACK_BRAND = "#c98235";

function cssHex(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const color = parseOklch(value);
  if (!color) return fallback;
  const [r, g, b] = oklchToRgb(color);
  return toHex(r, g, b);
}

/** The current app brand colour (the logo theme's palette), as hex. */
export function neutralBrand(): string {
  return cssHex("--brand", FALLBACK_BRAND);
}

/** A palette for the neutral "A": dark outline, white highlights and brand-tinted letters. */
export function neutralPalette(brand: string): string[] {
  const outline = mixHex(brand, "#000000", 0.45);
  const glow = mixHex(brand, "#ffffff", 0.62);
  const vivid = [glow, brand, mixHex(brand, "#ffffff", 0.3)];
  return Array.from({ length: 37 }, (_, i) => {
    if (i < 4) return outline;
    if (i < 7) return "#ffffff";
    return vivid[i % vivid.length];
  });
}

/** Brand-toned particles for the neutral tile. */
export function neutralFx(brand: string): FxPreset {
  const glow = mixHex(brand, "#ffffff", 0.5);
  return {
    burst: [brand, glow, "#ffffff"],
    emit: [
      { type: "sparkle", rate: 4, colors: [glow, brand, "#ffffff"] },
      { type: "glint", rate: 2, colors: ["#ffffff"] },
    ],
  };
}

function paintNeutral(ctx: CanvasRenderingContext2D, brand: string, w: number, h: number): void {
  const top = mixHex(brand, "#000000", 0.58);
  const bottom = mixHex(brand, "#000000", 0.88);
  const lin = ctx.createLinearGradient(0, 0, 0, h);
  lin.addColorStop(0, top);
  lin.addColorStop(1, bottom);
  ctx.fillStyle = lin;
  ctx.fillRect(0, 0, w, h);
  const [r, g, b] = channels(brand);
  const rad = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.62);
  rad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.5)`);
  rad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);
  const [hr, hg, hb] = channels(mixHex(brand, "#ffffff", 0.45));
  const high = ctx.createRadialGradient(w * 0.78, h * 0.78, 0, w * 0.78, h * 0.78, Math.max(w, h) * 0.5);
  high.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 0.3)`);
  high.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = high;
  ctx.fillRect(0, 0, w, h);
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/** The neutral tile background for the live canvas, matching `paintNeutral`. */
export function neutralBackgroundCSS(brand: string): string {
  const top = mixHex(brand, "#000000", 0.58);
  const bottom = mixHex(brand, "#000000", 0.88);
  const [r, g, b] = channels(brand);
  const [hr, hg, hb] = channels(mixHex(brand, "#ffffff", 0.45));
  return `radial-gradient(ellipse 55% 55% at 78% 78%, rgba(${hr}, ${hg}, ${hb}, 0.3) 0%, rgba(${hr}, ${hg}, ${hb}, 0) 100%), radial-gradient(ellipse 70% 70% at 50% 42%, rgba(${r}, ${g}, ${b}, 0.5) 0%, rgba(${r}, ${g}, ${b}, 0) 100%), linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`;
}

/**
 * One static, offscreen frame per theme (or neutral brand) and motion setting: gradient, the "A"
 * and, unless reduced motion is on, one pre-warmed particle snapshot. Rows reuse the cached canvas;
 * the reduced-motion hero draws the same frame at 2x.
 */
export function staticArtwork(theme: string | null, withParticles: boolean): HTMLCanvasElement {
  const brand = theme === null ? neutralBrand() : "";
  const key = `${artworkKey(theme, brand)}:${withParticles ? "p" : "s"}`;
  const cached = FRAMES.get(key);
  if (cached) return cached;

  const out = document.createElement("canvas");
  out.width = ARTWORK_FIELD;
  out.height = ARTWORK_FIELD;
  const ctx = out.getContext("2d");
  if (!ctx) return out;

  if (theme === null) {
    paintNeutral(ctx, brand, ARTWORK_FIELD, ARTWORK_FIELD);
  } else {
    paintBackground(ctx, resolveLogoTheme(theme), ARTWORK_FIELD, ARTWORK_FIELD);
  }
  const core = createLogoCanvas({
    theme: theme === null ? neutralPalette(brand) : resolveLogoTheme(theme),
    fx: theme === null ? neutralFx(brand) : undefined,
    mode: "A",
    bounce: false,
    shine: false,
    particles: withParticles,
    width: ARTWORK_FIELD,
    height: ARTWORK_FIELD,
    maxParticles: 48,
  });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(core.canvas, 0, 0);
  FRAMES.set(key, out);
  return out;
}

/** Drop the static cache (used when a caller needs the neutral brand re-read; tests may call it). */
export function clearArtworkCache(): void {
  FRAMES.clear();
}
