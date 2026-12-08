// Original pixel VFX maths (prompt-22, Phase 5). Pure functions: every particle and every wipe block is a
// deterministic function of its seed, frame age and options, on whole design pixels. The components live in
// ./pixelVfx.tsx; this file has no React or Remotion import, so `node --test` can prove the shapes.
export type VfxParticle = {
  /** Whole design px. */
  x: number;
  y: number;
  /** Whole design px; square blocks only. */
  size: number;
  color: string;
  /** Stepped fade (1, .8, .6, .4, .2), so a burst dies in pixel steps rather than a smooth blur. */
  alpha: number;
};

export const GOLD = ["#fff6dc", "#ffe27a", "#ffb45e", "#d97757"] as const;
export const CYAN = ["#e6fbff", "#7ee0ff", "#38bdf8", "#2dd4bf"] as const;
export const DUST = ["#e8e2d4", "#cfc7b8", "#a9a196", "#7d776f"] as const;
export const GREEN = ["#f2ffd9", "#b9f27c", "#5fd46a", "#2f9e5a"] as const;

const hash32 = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** mulberry32: a tiny seeded generator, so the same seed gives the same pixels on every machine and render. */
const generator = (seed: string): (() => number) => {
  let a = hash32(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const stepAlpha = (age: number, duration: number): number => 1 - Math.min(4, Math.floor((Math.max(0, age) / Math.max(1, duration)) * 5)) / 5;

export type BurstOptions = {
  x: number;
  y: number;
  duration: number;
  /** Design px per frame at full speed. */
  speed?: number;
  /** Downward pull, design px per frame squared. */
  gravity?: number;
  colors?: readonly string[];
  /** Smallest and largest block, whole px. */
  sizes?: readonly [number, number];
};

/** An even, radial burst of square blocks: hits, activations, office lights. */
export function burst(seed: string, count: number, age: number, opts: BurstOptions): VfxParticle[] {
  const {x, y, duration, speed = 6, gravity = 0.35, colors = GOLD, sizes = [2, 3]} = opts;
  if (age < 0 || age >= duration || count <= 0) return [];
  const next = generator(seed);
  const out: VfxParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = next() * Math.PI * 2;
    const pace = speed * (0.45 + next() * 0.9);
    const size = sizes[0] + Math.floor(next() * (sizes[1] - sizes[0] + 1));
    out.push({
      x: Math.round(x + Math.cos(angle) * pace * age),
      y: Math.round(y + Math.sin(angle) * pace * age + 0.5 * gravity * age * age),
      size,
      color: colors[Math.floor(next() * colors.length)],
      alpha: stepAlpha(age, duration),
    });
  }
  return out;
}

export type SparkOptions = {
  x: number;
  y: number;
  duration: number;
  /** Design px per frame across the fan and up. */
  speed?: number;
  gravity?: number;
  colors?: readonly string[];
};

/** Upward sparks in a narrow fan; each spark draws a two-block streak. */
export function sparks(seed: string, count: number, age: number, opts: SparkOptions): VfxParticle[] {
  const {x, y, duration, speed = 8, gravity = 0.5, colors = GOLD} = opts;
  if (age < 0 || age >= duration || count <= 0) return [];
  const next = generator(seed);
  const out: VfxParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (next() - 0.5) * (Math.PI * 0.8);
    const pace = speed * (0.5 + next() * 0.9);
    const color = colors[Math.floor(next() * colors.length)];
    const px = x + Math.cos(angle) * pace * age;
    const py = y + Math.sin(angle) * pace * age + 0.5 * gravity * age * age;
    const alpha = stepAlpha(age, duration);
    out.push({x: Math.round(px), y: Math.round(py), size: 2, color, alpha});
    if (age > 0) out.push({x: Math.round(px), y: Math.round(py + 3), size: 2, color, alpha: alpha * 0.6});
  }
  return out;
}

export type DustOptions = {
  x: number;
  y: number;
  duration: number;
  /** Design px per frame, outwards. */
  speed?: number;
  colors?: readonly string[];
};

/** A low, slow puff of grey blocks: object placement, landings, a desk being built. */
export function dust(seed: string, count: number, age: number, opts: DustOptions): VfxParticle[] {
  const {x, y, duration, speed = 2.2, colors = DUST} = opts;
  if (age < 0 || age >= duration || count <= 0) return [];
  const next = generator(seed);
  const out: VfxParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = next() * Math.PI * 2;
    const pace = speed * (0.4 + next() * 0.8);
    const size = 2 + Math.floor(next() * 3);
    out.push({
      x: Math.round(x + Math.cos(angle) * pace * age),
      y: Math.round(y + Math.sin(angle) * pace * age * 0.35 - (next() * 1.2 + 0.4) * Math.min(age, duration / 2)),
      size,
      color: colors[Math.floor(next() * colors.length)],
      alpha: stepAlpha(age, duration) * 0.85,
    });
  }
  return out;
}

/** A seeded threshold per wipe block in [0, 1). */
export function wipeThreshold(seed: string, index: number): number {
  const next = generator(`${seed}:block:${index}`);
  return next();
}

/** Whether block `index` of a wipe is covered on this progress (0 = clear, 1 = full cover). */
export function wipeBlock(seed: string, index: number, progress: number, mode: "cover" | "reveal"): boolean {
  const p = Math.max(0, Math.min(1, progress));
  const threshold = wipeThreshold(seed, index);
  return mode === "cover" ? threshold < p : threshold >= p;
}

/** Wipe grid geometry on the 960x540 design canvas: 30 x 17 blocks of 32 px (the last row is clipped). */
export const WIPE = {cols: 30, rows: 17, size: 32} as const;

export type WipeGrid = {cols: number; rows: number; size: number};

/** The blocks of a wipe visible on this frame, as whole-pixel rectangles. */
export function wipeBlocks(seed: string, progress: number, mode: "cover" | "reveal", grid: WipeGrid = WIPE): {x: number; y: number; w: number; h: number; index: number}[] {
  const out: {x: number; y: number; w: number; h: number; index: number}[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const index = row * grid.cols + col;
      if (wipeBlock(seed, index, progress, mode)) {
        out.push({x: col * grid.size, y: row * grid.size, w: grid.size, h: grid.size, index});
      }
    }
  }
  return out;
}
