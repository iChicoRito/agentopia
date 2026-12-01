// Small, dependency-free colour maths for the logo-theme palettes.
// Everything is OKLCh in, sRGB out; the conversion follows the reference OKLab
// matrices (Björn Ottosson) so the contrast test sees the same pixels the browser draws.

export interface Oklch {
  /** Perceptual lightness, 0 (black) to 1 (white). */
  L: number;
  /** Chroma, 0 (grey) upward. */
  C: number;
  /** Hue angle in degrees, 0-360. */
  H: number;
  /** Optional alpha, 0-1. */
  alpha?: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function linearToOklab(r: number, g: number, b: number): { L: number; a: number; b: number } {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** A 6-digit sRGB hex colour as OKLCh. */
export function hexToOklch(hex: string): Oklch {
  const h = hex.replace("#", "");
  const r = srgbToLinear(parseInt(h.slice(0, 2), 16) / 255);
  const g = srgbToLinear(parseInt(h.slice(2, 4), 16) / 255);
  const b = srgbToLinear(parseInt(h.slice(4, 6), 16) / 255);
  const lab = linearToOklab(r, g, b);
  const C = Math.hypot(lab.a, lab.b);
  let H = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L: lab.L, C, H };
}

/** Linear-light sRGB channels; values outside [0, 1] are out of the sRGB gamut. */
export function oklchToLinearRgb({ L, C, H }: Oklch): [number, number, number] {
  const rad = (H * Math.PI) / 180;
  return oklabToLinear(L, C * Math.cos(rad), C * Math.sin(rad));
}

/** sRGB channels 0-1, clamped to the gamut. */
export function oklchToRgb(color: Oklch): [number, number, number] {
  return oklchToLinearRgb(color).map((c) => clamp(linearToSrgb(clamp(c, 0, 1)), 0, 1)) as [number, number, number];
}

/** True when OKLCh lies inside the sRGB gamut (allowing a tiny rounding slack). */
export function inSrgbGamut(L: number, C: number, H: number): boolean {
  return oklchToLinearRgb({ L, C, H }).every((c) => c >= -1e-4 && c <= 1 + 1e-4);
}

/** The largest in-gamut chroma for a lightness and hue, found by bisection. */
export function maxChroma(L: number, H: number, ceiling = 0.5): number {
  if (!inSrgbGamut(L, 0, H)) return 0;
  let lo = 0;
  let hi = ceiling;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inSrgbGamut(L, mid, H)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** WCAG relative luminance of linear-light sRGB channels. */
export function relativeLuminance(linearRgb: [number, number, number]): number {
  const [r, g, b] = linearRgb.map((c) => clamp(c, 0, 1));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two sRGB colours. */
export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a.map(srgbToLinear) as [number, number, number]);
  const lb = relativeLuminance(b.map(srgbToLinear) as [number, number, number]);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Format a colour as an `oklch(...)` CSS value. */
export function formatOklch(L: number, C: number, H: number, alpha?: number): string {
  const base = `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H.toFixed(1)}`;
  return alpha === undefined ? `${base})` : `${base} / ${Math.round(alpha * 100)}%)`;
}

const OKLCH_RE = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)%)?\s*\)$/;

/** Parse the `oklch(...)` strings this module and index.css use. */
export function parseOklch(value: string): Oklch | null {
  const m = OKLCH_RE.exec(value.trim());
  if (!m) return null;
  return {
    L: Number(m[1]),
    C: Number(m[2]),
    H: Number(m[3]),
    alpha: m[4] === undefined ? 1 : Number(m[4]) / 100,
  };
}

/** WCAG contrast of two `oklch(...)` strings; translucent colours are composited over white. */
export function contrastOklch(a: string, b: string): number {
  const ca = parseOklch(a);
  const cb = parseOklch(b);
  if (!ca || !cb) throw new Error(`Not an oklch colour: ${!ca ? a : b}`);
  return contrastRatio(composite(ca), composite(cb));
}

function composite(color: Oklch): [number, number, number] {
  const rgb = oklchToRgb(color);
  const a = color.alpha ?? 1;
  return a >= 1 ? rgb : rgb.map((c) => c * a + (1 - a)) as [number, number, number];
}
