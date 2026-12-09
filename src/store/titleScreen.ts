import { create, type StoreApi, type UseBoundStore } from "zustand";

/** Where the title screen preferences are kept: one JSON value, next to `appearance.theme`. */
export const TITLE_SCREEN_KEY = "appearance.titleScreen";

/** Where the title screen draws its particles against the letters. */
export type ParticleLayer = "back" | "both" | "front";

/** How the title screen paints behind the logo: the matched scene, still or moving, or the theme's gradient. */
export type TitleBackdrop = "moving-matched" | "matched" | "gradient";

/** How fast the moving scene scrolls: slow, normal or fast. */
export const SCENE_SPEEDS = [0.5, 1, 2.5] as const;
export type SceneSpeed = (typeof SCENE_SPEEDS)[number];

/** The title screen options the user picks in Settings. */
export interface TitleScreenPrefs {
  /** Letters hop in a wave. */
  bounce: boolean;
  /** A light pass sweeps the logo every few seconds. */
  shine: boolean;
  /** Emitter types hidden from the theme (e.g. "glint"). */
  off: string[];
  /** Particle amount, percent 0..300 step 10. */
  amount: number;
  /** Particle speed, percent 25..300 step 5. */
  speed: number;
  /** Wind in logo pixels per second, -40..40 step 2; 0 is none. */
  wind: number;
  /** Click burst size, 0..150 step 2. */
  burstSize: number;
  /** Where particles draw against the letters. */
  layer: ParticleLayer;
  /** Sparkles at the clicked point on the title screen. */
  clickBurst: boolean;
  /** The backdrop behind the logo; the matched scene moves by default, and an unknown stored value reads as that default. */
  backdrop: TitleBackdrop;
  /** The scene or matched backdrop scrolls sideways in parallax layers. Off by default. */
  sceneMotion: boolean;
  /** How fast the moving scene scrolls. */
  sceneSpeed: SceneSpeed;
}

/** A fresh install: everything on, 100%, no wind and a 24 sparkle burst. */
export const TITLE_DEFAULTS: TitleScreenPrefs = {
  bounce: true,
  shine: true,
  off: [],
  amount: 100,
  speed: 100,
  wind: 0,
  burstSize: 24,
  layer: "both",
  clickBurst: true,
  backdrop: "moving-matched",
  sceneMotion: false,
  sceneSpeed: 1,
};

/**
 * What the title screen's logo canvas paints: `false` leaves the gradient showing, and every scene
 * backdrop (Moving Matched Scene or Matched) uses the matched scene layer.
 */
export const titleSceneLayer = (backdrop: TitleBackdrop): boolean | "matched" => backdrop === "gradient" ? false : "matched";

/** Whether that scene layer scrolls: Moving Matched Scene always does, Matched only when its switch is on. */
export const titleSceneMoving = (backdrop: TitleBackdrop, sceneMotion: boolean): boolean =>
  backdrop === "moving-matched" || (backdrop === "matched" && sceneMotion);

interface TitleScreenState {
  prefs: TitleScreenPrefs;
  /** Whether the title screen is showing. Not stored: App decides it at launch. */
  open: boolean;
  /** Applies a change, clamped and snapped to the control ranges, and saves it. */
  setPrefs(patch: Partial<TitleScreenPrefs>): void;
  /** Restores the particle options; letter bounce and shine stay as they are. */
  resetParticles(): void;
  setOpen(open: boolean): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Clamps to `min`..`max` and snaps to `step`, counting from `min`. */
function snap(value: number, min: number, max: number, step: number): number {
  return Math.round((Math.min(max, Math.max(min, value)) - min) / step) * step + min;
}

/** A stored number, clamped and snapped; anything that is not a number reads as `fallback`. */
function numberField(value: unknown, fallback: number, min: number, max: number, step: number): number {
  return typeof value === "number" && Number.isFinite(value) ? snap(value, min, max, step) : fallback;
}

/** Reads any stored value field by field: a bad or missing field takes its default. */
function normalizePrefs(value: unknown): TitleScreenPrefs {
  const o = isRecord(value) ? value : {};
  return {
    bounce: typeof o.bounce === "boolean" ? o.bounce : TITLE_DEFAULTS.bounce,
    shine: typeof o.shine === "boolean" ? o.shine : TITLE_DEFAULTS.shine,
    off: Array.isArray(o.off) ? o.off.filter((type): type is string => typeof type === "string") : [...TITLE_DEFAULTS.off],
    amount: numberField(o.amount, TITLE_DEFAULTS.amount, 0, 300, 10),
    speed: numberField(o.speed, TITLE_DEFAULTS.speed, 25, 300, 5),
    wind: numberField(o.wind, TITLE_DEFAULTS.wind, -40, 40, 2),
    burstSize: numberField(o.burstSize, TITLE_DEFAULTS.burstSize, 0, 150, 2),
    layer: o.layer === "back" || o.layer === "both" || o.layer === "front" ? o.layer : TITLE_DEFAULTS.layer,
    clickBurst: typeof o.clickBurst === "boolean" ? o.clickBurst : TITLE_DEFAULTS.clickBurst,
    backdrop:
      o.backdrop === "moving-matched" || o.backdrop === "matched" || o.backdrop === "gradient"
        ? o.backdrop
        : TITLE_DEFAULTS.backdrop,
    sceneMotion: typeof o.sceneMotion === "boolean" ? o.sceneMotion : TITLE_DEFAULTS.sceneMotion,
    sceneSpeed: SCENE_SPEEDS.find((speed) => speed === o.sceneSpeed) ?? TITLE_DEFAULTS.sceneSpeed,
  };
}

function loadPrefs(): TitleScreenPrefs {
  try {
    const raw = localStorage.getItem(TITLE_SCREEN_KEY);
    return normalizePrefs(raw === null ? null : JSON.parse(raw));
  } catch {
    return normalizePrefs(null);
  }
}

function savePrefs(prefs: TitleScreenPrefs): void {
  try {
    localStorage.setItem(TITLE_SCREEN_KEY, JSON.stringify(prefs));
  } catch {
    // storage can be unavailable; the choice still applies for this run
  }
}

/** One title screen store; tests make a fresh one per case. */
export const createTitleScreenStore = (): UseBoundStore<StoreApi<TitleScreenState>> =>
  create<TitleScreenState>()((set, get) => ({
    prefs: loadPrefs(),
    open: false,

    setPrefs: (patch) => {
      const prefs = normalizePrefs({ ...get().prefs, ...patch });
      savePrefs(prefs);
      set({ prefs });
    },

    resetParticles: () => {
      const prefs = normalizePrefs({
        ...get().prefs,
        off: [...TITLE_DEFAULTS.off],
        amount: TITLE_DEFAULTS.amount,
        speed: TITLE_DEFAULTS.speed,
        wind: TITLE_DEFAULTS.wind,
        burstSize: TITLE_DEFAULTS.burstSize,
        layer: TITLE_DEFAULTS.layer,
        clickBurst: TITLE_DEFAULTS.clickBurst,
      });
      savePrefs(prefs);
      set({ prefs });
    },

    setOpen: (open) => set({ open }),
  }));

/** The title screen options shared by Settings and the title screen itself. */
export const useTitleScreen = createTitleScreenStore();

/** How a wind value reads in Settings: "None", "← 6" or "→ 6". */
export function windLabel(wind: number): string {
  const n = Math.round(wind);
  if (!Number.isFinite(n) || n === 0) return "None";
  return n < 0 ? `← ${Math.abs(n)}` : `→ ${n}`;
}
