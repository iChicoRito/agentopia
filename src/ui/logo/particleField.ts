import { PARTICLES_DEFAULT, PARTICLES_MAX, PARTICLES_MIN } from "../../office/backgrounds";
import { createLogoCanvas, resolveLogoTheme, type LogoCore } from "./logoCore";

export interface ParticleField {
  /** Field pixels; draw it scaled up with nearest-neighbour. */
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  /** Switches the particle kind live, like the logo. */
  setTheme(id: string): void;
  /** Sets the ambient particle amount live; 0 stops them, 1 is normal, `PARTICLES_MAX` doubles them. Bursts still work at 0. */
  setAmount(m: number): void;
  /** Steps and paints particles only: no letters, transparent elsewhere. */
  draw(t: number): void;
  /** Field-pixel coordinates; the same sparkle burst as the logo's click burst. */
  burst(x: number, y: number): void;
}

/** The canvas the particle presets were tuned on: 206 x 51 art plus 22 x 14 margins. */
const BASE_AREA = 250 * 79;
const BASE_MAXP = 400;
/** Most a bigger field may raise density and the cap, so the always-on Home office stays cheap. */
const MAX_FIELD_SCALE = 8;

export interface FieldParticles {
  /** Emit-rate multiplier, from the field's area against the logo canvas. */
  density: number;
  /** Particle cap, raised by the same factor. */
  maxParticles: number;
}

/** Particle amount for a field: scaled from the logo canvas by area, both values capped. */
export function fieldParticles(width: number, height: number): FieldParticles {
  const scale = Math.min(MAX_FIELD_SCALE, Math.max(1, (width * height) / BASE_AREA));
  return { density: scale, maxParticles: Math.round(BASE_MAXP * scale) };
}

/**
 * The logo's themed particle engine as a background field: the same emitters and sparkle burst,
 * no letters. The canvas is transparent apart from the particles; the theme gradient is the
 * caller's to paint. Recreation is cheap, so a resize makes a new field instead of resizing.
 * With `particles: false` (reduced motion) nothing is emitted and bursts are ignored.
 * The amount can change live with `setAmount`, without a new field: the cap is sized for the maximum.
 */
export function createParticleField(opts: { theme: string; width: number; height: number; particles?: boolean }): ParticleField {
  // CSS sizes can be fractional; the backing canvas and its ImageData must be whole pixels.
  const width = Math.max(1, Math.round(opts.width));
  const height = Math.max(1, Math.round(opts.height));
  const canvas = document.createElement("canvas");
  const { density, maxParticles } = fieldParticles(width, height);
  const on = opts.particles ?? true;
  const logo: LogoCore = createLogoCanvas({
    canvas,
    theme: resolveLogoTheme(opts.theme),
    width,
    height,
    letters: false,
    bounce: false,
    shine: false,
    particles: on,
    density,
    // Room for the amount to be raised to PARTICLES_MAX without a rebuild.
    maxParticles: maxParticles * PARTICLES_MAX,
  });
  return {
    canvas,
    width: logo.width,
    height: logo.height,
    setTheme: (id) => logo.setTheme(resolveLogoTheme(id)),
    setAmount: (m) => {
      const amount = Number.isFinite(m) ? Math.min(PARTICLES_MAX, Math.max(PARTICLES_MIN, m)) : PARTICLES_DEFAULT;
      logo.state.density = density * amount;
    },
    draw: (t) => logo.draw(t),
    burst: (x, y) => {
      if (on) logo.burst(x, y);
    },
  };
}
