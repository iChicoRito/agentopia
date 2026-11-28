import { Texture, TilingSprite } from "pixi.js";
import { MOTIONS, patternById, tileCanvas, tintById, type Background, type Pattern } from "./backgrounds";

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * An office's background on screen (prompt-10): one tiling sprite at the back of the stage, fixed to the screen, so it
 * never covers the floor and does not move with the camera. My Office and the live office both draw one. Hidden for
 * the plain backdrop, which the page shows through the transparent canvas.
 */
export class Backdrop {
  readonly sprite = new TilingSprite({ texture: Texture.EMPTY });
  private frames: Texture[] = [];
  private key = "";
  private pattern: Pattern | null = null;
  private speed = 0;
  /** Pattern seconds so far (real seconds × speed), so a new speed carries on from where the pattern is. */
  private time = 0;
  private last = performance.now();
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  constructor() {
    this.sprite.visible = false;
  }

  /** The pattern, its tint and its speed; undefined or "none" shows the plain backdrop. */
  set(bg: Background | undefined): void {
    const pattern = bg ? (patternById(bg.pattern) ?? null) : null;
    const key = pattern && bg ? `${pattern.id}:${bg.tint}` : "";
    if (key !== this.key) {
      // Let go of the old frames before they are destroyed: the sprite must never point at a destroyed texture.
      this.sprite.texture = Texture.EMPTY;
      for (const t of this.frames) t.destroy(true);
      const tint = tintById(bg?.tint ?? "");
      this.frames = pattern ? Array.from({ length: pattern.frames }, (_, f) => Texture.from(tileCanvas(pattern, tint, f))) : [];
      if (this.frames.length) this.sprite.texture = this.frames[0];
      this.key = key;
    }
    this.pattern = pattern;
    this.speed = MOTIONS.find((m) => m.id === bg?.motion)?.speed ?? 0;
    this.sprite.visible = this.frames.length > 0;
  }

  /** The canvas size in CSS pixels. */
  resize(width: number, height: number): void {
    this.sprite.width = width;
    this.sprite.height = height;
  }

  /** Drift and frame at `now`. Still, or reduced motion in Windows, holds the pattern where it is. */
  step(now: number, dpr: number): void {
    // Capped, so the pattern does not leap after the window was hidden and the ticker paused.
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const p = this.pattern;
    if (!p || !this.sprite.visible) return;
    if (!this.reducedMotion.matches) this.time += dt * this.speed;
    // Whole device pixels per art pixel, as the camera's integer zoom: the pattern moves smoothly and stays crisp.
    const art = Math.max(2, Math.round(2 * dpr));
    const t = this.time;
    this.sprite.tileScale.set(art / dpr);
    this.sprite.tilePosition.set(Math.round(mod(p.drift[0] * t, p.w) * art) / dpr, Math.round(mod(p.drift[1] * t, p.h) * art) / dpr);
    const tex = this.frames[p.frames > 1 ? Math.floor(t * p.fps) % p.frames : 0];
    if (tex && this.sprite.texture !== tex) this.sprite.texture = tex;
  }

  /** Frees the pattern's textures; the sprite itself goes with the stage. */
  destroy(): void {
    this.sprite.texture = Texture.EMPTY;
    for (const t of this.frames) t.destroy(true);
    this.frames = [];
  }
}
