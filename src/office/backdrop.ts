import { Container, Sprite, Texture, TilingSprite } from "pixi.js";
import { useLogoTheme } from "../store/logoTheme";
import { LOGO_THEMES, paintBackground, paintScene, paintSceneMatched } from "../ui/logo/logoCore";
import { createParticleField, type ParticleField } from "../ui/logo/particleField";
import { whenRoomPlates } from "../ui/logo/roomPlates";
import { ACTIVE_LOGO_THEME, AGENTOPIA_PATTERN, fieldAction, MOTIONS, PARTICLES_DEFAULT, PARTICLES_MAX, PARTICLES_MIN, patternById, sceneBackdropSize, tileCanvas, tintById, type Background, type BackgroundVariant, type Pattern } from "./backgrounds";

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** The stored particle amount, kept inside the contract's range; anything unknown is the default. */
const particleAmount = (particles: number | undefined): number =>
  typeof particles === "number" && Number.isFinite(particles) ? Math.min(PARTICLES_MAX, Math.max(PARTICLES_MIN, particles)) : PARTICLES_DEFAULT;

/** The Agentopia gradient is painted once at this size and stretched to the screen. */
const GRADIENT_SIZE = 512;

/** How long a resized particle field waits for the office size to stop changing before it is rebuilt. */
const FIELD_SETTLE_MS = 120;

/** A stored theme id, or `active` for the one picked in Settings (also when the id is not one this app knows). */
const logoTheme = (theme: string | undefined): string =>
  theme && LOGO_THEMES.some((t) => t.id === theme) ? theme : ACTIVE_LOGO_THEME;

/**
 * An office's background on screen: one layer at the back of the stage, fixed to the screen, so it never covers the
 * floor and does not move with the camera. My Office and the live office both draw one.
 *
 * A pattern (prompt-10) is a tiling sprite of its tile's frames. The Agentopia background (prompt-13) is a logo theme's
 * gradient stretched behind everything, plus that theme's particle field at art-pixel resolution, scaled up with
 * nearest-neighbour; a click in the office sparkles there. Hidden for the plain backdrop, which the page shows
 * through the transparent canvas.
 */
export class Backdrop {
  /** The layer the scenes add to the stage, behind the world. */
  readonly sprite = new Container();
  private readonly tiles = new TilingSprite({ texture: Texture.EMPTY });
  private readonly gradient = new Sprite({ texture: Texture.EMPTY });
  private readonly particles = new Sprite({ texture: Texture.EMPTY });
  private frames: Texture[] = [];
  private key = "";
  private pattern: Pattern | null = null;
  private speed = 0;
  /** Pattern seconds so far (real seconds × speed), so a new speed carries on from where the pattern is. */
  private time = 0;
  private last = performance.now();
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  /** The office size in CSS pixels, as the scenes resize the backdrop. */
  private width = 0;
  private height = 0;
  private dpr = window.devicePixelRatio || 1;
  /** The Agentopia background: whether it is shown, its theme, its variant, its particle amount, and what it draws with. */
  private agentopia = false;
  private theme = "";
  private variant: BackgroundVariant = "gradient";
  private amount = PARTICLES_DEFAULT;
  /** The painted scene: what it is keyed by, and the scene size its texture holds. */
  private sceneAt = "";
  private sceneSize: { k: number; width: number; height: number } | null = null;
  private gradientTexture: Texture | null = null;
  private field: ParticleField | null = null;
  private fieldTexture: Texture | null = null;
  /** A field size waiting for a resize to settle; the stretched field keeps drawing until then. */
  private fieldPending: { width: number; height: number; art: number } | null = null;
  private fieldDueAt = 0;
  private unsubscribeTheme: (() => void) | null = null;

  constructor() {
    this.sprite.addChild(this.gradient, this.tiles, this.particles);
    this.sprite.visible = false;
    this.tiles.visible = false;
    this.gradient.visible = false;
    this.particles.visible = false;
  }

  /** The pattern or Agentopia background, its colours and its speed; undefined or "none" shows the plain backdrop. */
  set(bg: Background | undefined): void {
    const agentopia = bg?.pattern === AGENTOPIA_PATTERN;
    const pattern = bg && !agentopia ? (patternById(bg.pattern) ?? null) : null;
    const theme = agentopia ? logoTheme(bg.theme) : "";
    const variant: BackgroundVariant = agentopia ? (bg.variant ?? "gradient") : "gradient";
    const key = agentopia ? `${AGENTOPIA_PATTERN}:${theme}:${variant}` : pattern && bg ? `${pattern.id}:${bg.tint}` : "";
    if (key !== this.key) {
      this.clear();
      if (agentopia) this.buildAgentopia(theme, variant, key);
      else if (pattern && bg) {
        const tint = tintById(bg.tint);
        this.frames = Array.from({ length: pattern.frames }, (_, f) => Texture.from(tileCanvas(pattern, tint, f)));
        this.tiles.texture = this.frames[0];
        this.tiles.visible = true;
      }
      this.key = key;
    }
    this.pattern = pattern;
    this.agentopia = agentopia;
    this.speed = MOTIONS.find((m) => m.id === bg?.motion)?.speed ?? 0;
    this.sprite.visible = agentopia || this.frames.length > 0;
    if (agentopia) {
      // Live: a slider changes the amount without a new field or gradient.
      this.amount = particleAmount(bg.particles);
      this.layout();
    }
  }

  /** The canvas size in CSS pixels. */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.layout();
  }

  /** Drift and frame at `now`. Still, or reduced motion in Windows, holds the pattern where it is. */
  step(now: number, dpr: number): void {
    // Capped, so the pattern does not leap after the window was hidden and the ticker paused.
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (dpr !== this.dpr) {
      this.dpr = dpr;
      this.layout();
    }
    if (this.agentopia) {
      // A resize rebuilds the field once it has settled: a panel drag would otherwise rebuild it every frame.
      if (this.fieldPending && now >= this.fieldDueAt) {
        const { width, height, art } = this.fieldPending;
        this.fieldPending = null;
        this.rebuildField(width, height, art);
      }
      // Reduced motion holds the particles and their bursts, as the logo does; the gradient stays.
      const on = !this.reducedMotion.matches;
      this.particles.visible = on;
      if (this.field && on) {
        this.field.draw(now);
        this.fieldTexture?.source.update();
      }
      return;
    }
    const p = this.pattern;
    if (!p || !this.sprite.visible) return;
    if (!this.reducedMotion.matches) this.time += dt * this.speed;
    // Whole device pixels per art pixel, as the camera's integer zoom: the pattern moves smoothly and stays crisp.
    const art = Math.max(2, Math.round(2 * dpr));
    const t = this.time;
    this.tiles.tileScale.set(art / dpr);
    this.tiles.tilePosition.set(Math.round(mod(p.drift[0] * t, p.w) * art) / dpr, Math.round(mod(p.drift[1] * t, p.h) * art) / dpr);
    const tex = this.frames[p.frames > 1 ? Math.floor(t * p.fps) % p.frames : 0];
    if (tex && this.tiles.texture !== tex) this.tiles.texture = tex;
  }

  /** Whether the background moves on its own: particles, or a pattern that drifts. A still one needs no frames. */
  animating(): boolean {
    if (this.agentopia) return !this.reducedMotion.matches;
    return this.pattern !== null && this.speed > 0;
  }

  /** A sparkle burst at the pointer, in CSS px inside the office; nothing for the other backgrounds. */
  burst(cssX: number, cssY: number): void {
    if (!this.agentopia || !this.field || this.width <= 0 || this.height <= 0 || this.reducedMotion.matches) return;
    this.field.burst(
      Math.min(this.field.width - 1, Math.max(0, Math.floor((cssX / this.width) * this.field.width))),
      Math.min(this.field.height - 1, Math.max(0, Math.floor((cssY / this.height) * this.field.height))),
    );
  }

  /** Frees every texture and the live theme subscription; the layer itself goes with the stage. */
  destroy(): void {
    this.clear();
  }

  /** Start the Agentopia background: the backdrop at once, the particle field once the size is known. */
  private buildAgentopia(themeChoice: string, variant: BackgroundVariant, key: string): void {
    this.agentopia = true;
    this.variant = variant;
    this.gradient.visible = true;
    if (themeChoice === ACTIVE_LOGO_THEME) {
      this.applyTheme(useLogoTheme.getState().theme);
      this.unsubscribeTheme = useLogoTheme.subscribe((s, prev) => {
        if (s.theme !== prev.theme) this.applyTheme(s.theme);
      });
    } else {
      this.applyTheme(themeChoice);
    }
    // The hq, library and lounge plates arrive after the app starts: repaint those scenes, and only while this
    // background is still the one shown (clear() resets the key).
    void whenRoomPlates.then(() => {
      if (this.key === key && this.agentopia && this.variant !== "gradient") {
        this.sceneAt = ""; // force a repaint: the plate load cleared the kit's cache, not this texture
        this.paintBackdrop(this.theme);
      }
    });
  }

  /** One theme's backdrop and particles. A theme change swaps both. */
  private applyTheme(theme: string): void {
    this.theme = theme;
    this.paintBackdrop(theme);
    this.field?.setTheme(theme);
  }

  /** The chosen variant: the theme gradient, or its pixel-art scene (normal or matched), then sized for the office. */
  private paintBackdrop(theme: string): void {
    if (this.variant === "gradient") this.paintGradient(theme);
    else this.paintSceneBackdrop(theme);
    this.sizeBackdrop();
  }

  /** The theme gradient in a small canvas, stretched smoothly to the screen. */
  private paintGradient(theme: string): void {
    const canvas = document.createElement("canvas");
    canvas.width = GRADIENT_SIZE;
    canvas.height = GRADIENT_SIZE;
    paintBackground(canvas.getContext("2d")!, theme, GRADIENT_SIZE, GRADIENT_SIZE);
    const texture = Texture.from(canvas);
    texture.source.scaleMode = "linear";
    this.setBackdropTexture(texture);
  }

  /** The theme's scene at most 400 px on its longest side, drawn with nearest-neighbour at whole art-pixel scale. */
  private paintSceneBackdrop(theme: string): void {
    if (this.width <= 0 || this.height <= 0) return;
    const size = sceneBackdropSize(this.width, this.height, this.artSize());
    const key = `${theme}:${this.variant}:${size.k}:${size.width}x${size.height}`;
    this.sceneSize = size;
    if (key === this.sceneAt) return;
    const src = this.variant === "matched" ? paintSceneMatched(theme, size.width, size.height) : paintScene(theme, size.width, size.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.createImageData(size.width, size.height);
    new Uint32Array(img.data.buffer).set(src);
    ctx.putImageData(img, 0, 0);
    const texture = Texture.from(canvas);
    texture.source.scaleMode = "nearest";
    this.setBackdropTexture(texture);
    this.sceneAt = key;
  }

  private setBackdropTexture(texture: Texture): void {
    this.gradient.texture = Texture.EMPTY;
    this.gradientTexture?.destroy(true);
    this.gradientTexture = texture;
    this.gradient.texture = texture;
  }

  /** One scene pixel covers k art pixels; the gradient fills the office. */
  private sizeBackdrop(): void {
    if (this.variant === "gradient") {
      this.gradient.width = this.width;
      this.gradient.height = this.height;
      return;
    }
    if (!this.sceneSize) return;
    const { k } = this.sceneSize;
    this.gradient.width = this.sceneSize.width * k * this.artSize();
    this.gradient.height = this.sceneSize.height * k * this.artSize();
  }

  /** One office art pixel in CSS pixels; the particle field uses the same size, so it stays as crisp as the office. */
  private artSize(): number {
    return Math.max(2, Math.round(2 * this.dpr)) / this.dpr;
  }

  /** Size every layer for the current office size and scale, and give the field that size (once, and on a change). */
  private layout(): void {
    this.tiles.width = this.width;
    this.tiles.height = this.height;
    if (!this.agentopia || this.width <= 0 || this.height <= 0) {
      this.sizeBackdrop();
      return;
    }
    if (this.variant !== "gradient") this.paintSceneBackdrop(this.theme);
    this.sizeBackdrop();
    const art = this.artSize();
    const width = Math.max(1, Math.ceil(this.width / art));
    const height = Math.max(1, Math.ceil(this.height / art));
    // Stretch or shrink the field on screen at once; the field's own canvas waits for the size to settle.
    this.particles.width = width * art;
    this.particles.height = height * art;
    this.particles.visible = !this.reducedMotion.matches;
    const action = fieldAction(this.field, width, height);
    if (action === "keep") {
      this.fieldPending = null;
      this.field!.setAmount(this.amount);
      return;
    }
    if (action === "build") {
      this.rebuildField(width, height, art);
      return;
    }
    // Deferred: the stretched field keeps showing until `step` rebuilds it (the last resize waits FIELD_SETTLE_MS).
    this.fieldPending = { width, height, art };
    this.fieldDueAt = performance.now() + FIELD_SETTLE_MS;
  }

  /** A particle field for exactly this art size, with the current theme and amount. */
  private rebuildField(width: number, height: number, art: number): void {
    this.fieldTexture?.destroy(true);
    this.fieldTexture = null;
    this.particles.texture = Texture.EMPTY;
    this.field = createParticleField({ theme: this.theme, width, height });
    this.fieldTexture = Texture.from(this.field.canvas);
    this.fieldTexture.source.scaleMode = "nearest";
    this.particles.texture = this.fieldTexture;
    this.particles.width = width * art;
    this.particles.height = height * art;
    // A new field starts at 100% of the amount in use.
    this.field.setAmount(this.amount);
  }

  /** Drop every texture and the live theme subscription, whichever background was shown. */
  private clear(): void {
    this.sprite.visible = false;
    this.tiles.visible = false;
    this.gradient.visible = false;
    this.particles.visible = false;
    this.tiles.texture = Texture.EMPTY;
    for (const t of this.frames) t.destroy(true);
    this.frames = [];
    this.pattern = null;
    this.agentopia = false;
    this.unsubscribeTheme?.();
    this.unsubscribeTheme = null;
    this.gradient.texture = Texture.EMPTY;
    this.gradientTexture?.destroy(true);
    this.gradientTexture = null;
    this.particles.texture = Texture.EMPTY;
    this.fieldTexture?.destroy(true);
    this.fieldTexture = null;
    this.field = null;
    this.fieldPending = null;
    this.fieldDueAt = 0;
    this.theme = "";
    this.variant = "gradient";
    this.sceneAt = "";
    this.sceneSize = null;
    this.key = "";
  }
}
