// One palette per logo theme, for both light and dark mode.
//
// Each logo theme already carries a set of colours (src/ui/logo/logoCore.ts): its
// most chromatic ones are the theme's signature hues. We take the strongest hue as
// the brand colour and the most different strong hue as the secondary accent, then
// build every UI token from them. Surfaces stay near-neutral with a light tint, so
// text keeps its contrast; the strong colour goes on brand, primary, ring and the
// active sidebar states. The default logo theme keeps today's neutral tokens exactly.

import { LOGO, LOGO_THEMES } from "../logo/logoCore";
import { contrastOklch, formatOklch, hexToOklch, maxChroma } from "./color";

export type ThemeMode = "light" | "dark";

/** The tokens the logo theme controls. Names match the CSS custom properties in index.css. */
export interface ThemeTokens {
  background: string;
  foreground: string;
  card: string;
  "card-foreground": string;
  primary: string;
  "primary-foreground": string;
  secondary: string;
  "secondary-foreground": string;
  muted: string;
  "muted-foreground": string;
  accent: string;
  "accent-foreground": string;
  brand: string;
  "brand-foreground": string;
  "surface-raised": string;
  border: string;
  input: string;
  ring: string;
}

/** The first logo theme is the default (the golden "A") and keeps the app neutral, as today. */
export const DEFAULT_THEME_ID = LOGO_THEMES[0].id;

/** Every CSS custom property the palette controls, in the order index.css declares them. */
export const THEME_TOKEN_KEYS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "brand",
  "brand-foreground",
  "surface-raised",
  "border",
  "input",
  "ring",
] as const satisfies readonly (keyof ThemeTokens)[];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const WHITE = "oklch(1.000 0.000 0.0)";

/** The exact REUI tokens index.css ships for the default theme. */
const DEFAULT_PALETTE: Record<ThemeMode, ThemeTokens> = {
  light: {
    background: "oklch(0.985 0.000 0.0)",
    foreground: "oklch(0.145 0.000 0.0)",
    card: "oklch(1.000 0.000 0.0)",
    "card-foreground": "oklch(0.145 0.000 0.0)",
    primary: "oklch(0.205 0.000 0.0)",
    "primary-foreground": "oklch(0.985 0.000 0.0)",
    secondary: "oklch(0.970 0.000 0.0)",
    "secondary-foreground": "oklch(0.205 0.000 0.0)",
    muted: "oklch(0.970 0.000 0.0)",
    "muted-foreground": "oklch(0.556 0.000 0.0)",
    accent: "oklch(0.970 0.000 0.0)",
    "accent-foreground": "oklch(0.205 0.000 0.0)",
    brand: "oklch(0.205 0.000 0.0)",
    "brand-foreground": "oklch(0.985 0.000 0.0)",
    "surface-raised": "oklch(1.000 0.000 0.0)",
    border: "oklch(0.922 0.000 0.0)",
    input: "oklch(0.922 0.000 0.0)",
    ring: "oklch(0.708 0.000 0.0)",
  },
  dark: {
    background: "oklch(0.145 0.000 0.0)",
    foreground: "oklch(0.985 0.000 0.0)",
    card: "oklch(0.195 0.000 0.0)",
    "card-foreground": "oklch(0.985 0.000 0.0)",
    primary: "oklch(0.922 0.000 0.0)",
    "primary-foreground": "oklch(0.205 0.000 0.0)",
    secondary: "oklch(0.269 0.000 0.0)",
    "secondary-foreground": "oklch(0.985 0.000 0.0)",
    muted: "oklch(0.269 0.000 0.0)",
    "muted-foreground": "oklch(0.708 0.000 0.0)",
    accent: "oklch(0.269 0.000 0.0)",
    "accent-foreground": "oklch(0.985 0.000 0.0)",
    brand: "oklch(0.922 0.000 0.0)",
    "brand-foreground": "oklch(0.205 0.000 0.0)",
    "surface-raised": "oklch(0.240 0.000 0.0)",
    border: "oklch(1.000 0.000 0.0 / 10%)",
    input: "oklch(1.000 0.000 0.0 / 15%)",
    ring: "oklch(0.556 0.000 0.0)",
  },
};

/** Angular distance between two hues, 0-180 degrees. */
function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** The theme's signature hue (strongest chroma) and a second, different hue for accents. */
function signatureHues(colors: string[]): { hue: number; accentHue: number; chroma: number } {
  // Indices 0-6 are the logo's dark outline and pale highlight; 7+ are the vivid letters.
  const vivid = colors
    .slice(7)
    .map(hexToOklch)
    .filter((c) => c.C > 0.03)
    .sort((a, b) => b.C - a.C);
  const strongest = vivid[0];
  if (!strongest) return { hue: 0, accentHue: 0, chroma: 0 };

  let accentHue = (strongest.H + 32) % 360;
  let best = 0;
  for (const c of vivid) {
    const d = hueDistance(c.H, strongest.H);
    // A visible but related second hue: not a near-duplicate, not an unrelated one.
    if (d >= 18 && d <= 150) {
      const score = c.C * d;
      if (score > best) {
        best = score;
        accentHue = c.H;
      }
    }
  }
  return { hue: strongest.H, accentHue, chroma: strongest.C };
}

/** An oklch string with its chroma pulled inside the sRGB gamut. */
function fit(L: number, C: number, H: number): string {
  return formatOklch(L, Math.min(C, maxChroma(L, H)), H);
}

/**
 * The darkest-but-brightest brand colour for light mode: the highest lightness whose
 * colour still holds 4.5:1 against white text and against the themed background.
 */
function lightBrand(hue: number, chroma: number, background: string): string {
  for (let L = 0.58; L >= 0.3; L -= 0.005) {
    const color = fit(L, chroma, hue);
    if (contrastOklch(color, WHITE) >= 4.65 && contrastOklch(color, background) >= 4.6) return color;
  }
  return fit(0.3, chroma, hue);
}

function derivedPalette(colors: string[], mode: ThemeMode): ThemeTokens {
  const { hue, accentHue, chroma } = signatureHues(colors);
  // A monochrome logo theme (e.g. Noir) stays neutral, like the default.
  if (chroma < 0.04) return DEFAULT_PALETTE[mode];
  const brandChroma = clamp(chroma * 0.9, 0.07, 0.16);

  if (mode === "light") {
    const background = formatOklch(0.985, 0.012, hue);
    const foreground = formatOklch(0.16, 0.02, hue);
    const primary = lightBrand(hue, brandChroma, background);
    return {
      background,
      foreground,
      card: formatOklch(0.997, 0.006, hue),
      "card-foreground": foreground,
      primary,
      "primary-foreground": formatOklch(0.99, 0, 0),
      secondary: formatOklch(0.955, 0.03, accentHue),
      "secondary-foreground": formatOklch(0.3, 0.06, accentHue),
      muted: formatOklch(0.955, 0.012, hue),
      "muted-foreground": formatOklch(0.44, 0.03, hue),
      accent: formatOklch(0.945, 0.04, accentHue),
      "accent-foreground": formatOklch(0.28, 0.06, accentHue),
      brand: primary,
      "brand-foreground": formatOklch(0.99, 0, 0),
      "surface-raised": formatOklch(1, 0.003, hue),
      border: formatOklch(0.9, 0.02, hue),
      input: fit(0.64, 0.04, hue),
      ring: fit(0.62, 0.13, hue),
    };
  }

  const background = formatOklch(0.17, 0.02, hue);
  const foreground = formatOklch(0.97, 0.01, hue);
  const primary = fit(0.78, brandChroma, hue);
  return {
    background,
    foreground,
    card: formatOklch(0.22, 0.025, hue),
    "card-foreground": foreground,
    primary,
    "primary-foreground": formatOklch(0.17, 0.02, hue),
    secondary: formatOklch(0.29, 0.045, accentHue),
    "secondary-foreground": formatOklch(0.96, 0.01, accentHue),
    muted: formatOklch(0.28, 0.02, hue),
    "muted-foreground": formatOklch(0.74, 0.03, hue),
    accent: formatOklch(0.31, 0.05, accentHue),
    "accent-foreground": formatOklch(0.96, 0.01, accentHue),
    brand: primary,
    "brand-foreground": formatOklch(0.17, 0.02, hue),
    "surface-raised": formatOklch(0.26, 0.03, hue),
    border: formatOklch(0.34, 0.03, hue),
    input: fit(0.62, 0.04, hue),
    ring: fit(0.72, 0.13, hue),
  };
}

/** The palette a logo theme gives the whole app in one light/dark mode. */
export function paletteFor(themeId: string, mode: ThemeMode): ThemeTokens {
  if (themeId === DEFAULT_THEME_ID) return DEFAULT_PALETTE[mode];
  const colors = LOGO.themes[themeId];
  if (!colors) return DEFAULT_PALETTE[mode];
  return derivedPalette(colors, mode);
}

/** Write a theme's palette onto an element as CSS custom properties. */
export function applyPalette(root: HTMLElement, themeId: string, mode: ThemeMode): void {
  const palette = paletteFor(themeId, mode);
  for (const token of THEME_TOKEN_KEYS) {
    root.style.setProperty(`--${token}`, palette[token]);
  }
}

/** Remove the theme's overrides so the base tokens in index.css apply again. */
export function clearPalette(root: HTMLElement): void {
  for (const token of THEME_TOKEN_KEYS) {
    root.style.removeProperty(`--${token}`);
  }
}

/**
 * Apply the chosen palette, or clear it when the user turned the logo theme's
 * influence on the app colors off (the app then keeps the default Light/Dark colors).
 */
export function applyAppTheme(
  root: HTMLElement,
  themeId: string,
  mode: ThemeMode,
  applyToApp: boolean,
): void {
  if (applyToApp) applyPalette(root, themeId, mode);
  else clearPalette(root);
}
