/**
 * Seeded, frame-only particles. No Math.random, no mutable state: every call
 * returns the same dots for the same spec and frame.
 */

export interface BurstSpec {
  /** Scene-local frame where the burst starts. */
  at: number;
  /** Design-pixel origin (960x540 layer). */
  x: number;
  y: number;
  count: number;
  colors: readonly string[];
  seed: string | number;
  /** Frames the burst lives; default 18. */
  life?: number;
  /** Pixels per frame at age 0; default 6. */
  speed?: number;
  /** Downward acceleration in pixels per frame squared; default 0.25. */
  gravity?: number;
  /** Largest dot edge in design pixels; default 2. */
  size?: number;
}

export interface ParticleDot {
  x: number;
  y: number;
  color: string;
  size: number;
}

export function hashSeed(seed: string | number): number {
  if (typeof seed === "number") return seed | 0;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
}

/** Small deterministic PRNG; the same seed always gives the same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededBurst(spec: BurstSpec, frame: number): ParticleDot[] {
  const age = frame - spec.at;
  const life = spec.life ?? 18;
  if (age < 0 || age > life || spec.count <= 0 || spec.colors.length === 0) return [];
  const dots: ParticleDot[] = [];
  const base = hashSeed(spec.seed);
  const gravity = spec.gravity ?? 0.25;
  const speed = spec.speed ?? 6;
  const maxSize = spec.size ?? 2;
  for (let i = 0; i < spec.count; i++) {
    const random = mulberry32(base + Math.imul(i + 1, 0x9e3779b1));
    const angle = random() * Math.PI * 2;
    const velocity = speed * (0.35 + random() * 0.65);
    const vx = Math.cos(angle) * velocity;
    const vy = Math.sin(angle) * velocity - 1.5;
    const x = Math.round(spec.x + vx * age);
    const y = Math.round(spec.y + vy * age + 0.5 * gravity * age * age);
    const size = age > life * 0.72 ? Math.max(1, maxSize - 1) : maxSize;
    dots.push({ x, y, color: spec.colors[i % spec.colors.length], size });
  }
  return dots;
}

export interface AmbientSpec {
  seed: string | number;
  count: number;
  width: number;
  height: number;
  colors: readonly string[];
  /** Vertical pixels per frame; default 0.35. */
  speed?: number;
  /** Dot edge in design pixels; default 1. */
  size?: number;
}

/** Slow, looping field for the end card. Position is a pure function of frame. */
export function seededAmbient(spec: AmbientSpec, frame: number): ParticleDot[] {
  if (spec.count <= 0 || spec.colors.length === 0) return [];
  const base = hashSeed(spec.seed);
  const speed = spec.speed ?? 0.35;
  const size = spec.size ?? 1;
  const dots: ParticleDot[] = [];
  for (let i = 0; i < spec.count; i++) {
    const random = mulberry32(base + Math.imul(i + 1, 0x85ebca6b));
    const startX = Math.round(random() * spec.width);
    const startY = random() * spec.height;
    const drift = speed * (0.4 + random() * 1.2);
    const x = (startX + Math.round(Math.sin((frame + i * 17) * 0.035) * 7) + spec.width) % spec.width;
    const y = Math.round((startY + frame * drift) % spec.height);
    dots.push({ x, y, color: spec.colors[i % spec.colors.length], size });
  }
  return dots;
}

/** Draw dots into a 2D context at design pixels; no smoothing. */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  dots: readonly ParticleDot[],
  offsetX = 0,
  offsetY = 0,
): void {
  for (const dot of dots) {
    ctx.fillStyle = dot.color;
    ctx.fillRect(offsetX + dot.x, offsetY + dot.y, dot.size, dot.size);
  }
}
