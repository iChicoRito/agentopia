import { create } from "zustand";
import type { StoreApi, UseBoundStore } from "zustand";
import type { View } from "../ui/NavRail";
import { BGM_TRACKS } from "../assets/bgm/manifest";
import clockInChimes from "../assets/music/clock-in-chimes.ogg";
import cubicleSync from "../assets/music/cubicle-sync.ogg";
import deskLampSunrise from "../assets/music/desk-lamp-sunrise.ogg";
import floorPlanShuffle from "../assets/music/floor-plan-shuffle.ogg";
import theNineAmHustle from "../assets/music/the-9-am-hustle.ogg";

export { BGM_TRACKS };

export interface Track {
  id: string;
  title: string;
  /** Logo theme id for background music, or null for the office tracks and the title track. */
  theme: string | null;
  /** Vite asset URL of the Ogg Opus file. */
  src: string;
}

/** The five office tracks; their indices stay 0..4 so saved choices still line up. */
export const LIBRARY_TRACKS: readonly Track[] = [
  { id: "clock-in-chimes", title: "Clock-In Chimes", theme: null, src: clockInChimes },
  { id: "cubicle-sync", title: "Cubicle Sync", theme: null, src: cubicleSync },
  { id: "desk-lamp-sunrise", title: "Desk Lamp Sunrise", theme: null, src: deskLampSunrise },
  { id: "floor-plan-shuffle", title: "Floor Plan Shuffle", theme: null, src: floorPlanShuffle },
  { id: "the-9-am-hustle", title: "The 9 AM Hustle", theme: null, src: theNineAmHustle },
];

/** Every playable track: the office library first, then the title track and one per logo theme. */
export const TRACKS: readonly Track[] = [...LIBRARY_TRACKS, ...BGM_TRACKS];

const BY_ID = new Map(TRACKS.map((track) => [track.id, track]));

/** The track with this id, or undefined when the id is unknown. */
export function trackById(id: string): Track | undefined {
  return BY_ID.get(id);
}

/** The background track for a logo theme, or the title track when the theme is unknown. */
export function themeTrack(theme: string): Track | undefined {
  return TRACKS.find((track) => track.theme === theme) ?? trackById(TITLE_TRACK_ID);
}

export type LoopMode = "off" | "all" | "one";
export type MusicRoute = View;

export interface MusicState {
  current: number | null;
  playing: boolean;
  /** True while the app is hidden, minimized or unfocused: music pauses and starts make no sound. */
  suspended: boolean;
  /** Whether entering the game starts a random track. Default on. */
  autoplay: boolean;
  /** The owner's explicit library pick, or null until a known row is clicked. */
  pick: string | null;
  loop: LoopMode;
  shuffle: boolean;
  /** The user's base volume, 0..1. */
  volume: number;
  position: number;
  duration: number;
  route: MusicRoute;
  choose(i: number): void;
  /** Start the track with this id and remember it as the owner's pick; an unknown id changes nothing. */
  chooseById(id: string): void;
  /** Start an exact track by id, idempotently; an unknown id changes nothing. */
  playTrack(id: string, fadeMs?: number): string;
  play(): void;
  pause(): void;
  /** Pauses when the app loses activity; resumes only if the user meant to play. */
  setSuspended(suspended: boolean): void;
  toggle(): void;
  /** No argument stops at once; a fade length (ms) ramps down first. Overloaded so `onClick={stop}` stays valid. */
  stop: {
    (): void;
    (fadeMs: number): void;
  };
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  setLoop(m: LoopMode): void;
  cycleLoop(): void;
  setShuffle(on: boolean): void;
  setAutoplay(on: boolean): void;
  setVolume(v: number): void;
  setRoute(r: MusicRoute): void;
  /** Home start: replay the saved explicit pick when it still exists, else a random Office track; returns the played id. */
  playRandom(fadeMs?: number): string;
  /** Start the track for a logo theme, falling back to the title track; returns the played id. */
  playTheme(theme: string, fadeMs?: number): string;
}

const HALF_GAIN = 0.5;
const PREV_RESTART_S = 3;
const TIME_UPDATE_MS = 250;
const FADE_MS = 200;
const FADE_STEP_MS = 20;
const TITLE_TRACK_ID = "default-title-screen";
const AUTOPLAY_KEY = "music.autoplay";
const VOLUME_KEY = "music.volume";
const PICK_KEY = "music.pick";
const DEFAULT_VOLUME = 1;

/** Full volume in the office (Home) and the builder; half everywhere else. */
export function routeGain(route: MusicRoute): number {
  return route === "office" || route === "myoffice" ? 1 : HALF_GAIN;
}

/**
 * The title screen track: the Agentopia Title track until the user has chosen a theme, and
 * that theme's track afterwards, with the usual unknown fallback to the title track.
 */
export function titleTrackId(theme: string, hasChosenTheme: boolean): string {
  if (!hasChosenTheme) return TITLE_TRACK_ID;
  return themeTrack(theme)?.id ?? TITLE_TRACK_ID;
}

const cycle: LoopMode[] = ["off", "all", "one"];

/** Missing or unknown stored values mean on, so the feature works the first time it ships. */
function storedAutoplay(): boolean {
  try {
    return localStorage.getItem(AUTOPLAY_KEY) !== "false";
  } catch {
    return true;
  }
}

/** Clamped stored volume, or full volume when it is missing or unusable. */
function storedVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null || raw.trim() === "") return DEFAULT_VOLUME;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

/** The owner's explicit library pick, or null when none is saved or storage is unavailable. */
function storedPick(): string | null {
  try {
    return localStorage.getItem(PICK_KEY);
  } catch {
    return null;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage can be unavailable; the choice still applies for this run
  }
}

/** One music store and its single audio element; tests make a fresh one per case. */
export function createMusicStore(): UseBoundStore<StoreApi<MusicState>> {
  let el: HTMLAudioElement | null = null;
  let lastTimeUpdate = 0;
  let fadeTimer: ReturnType<typeof setInterval> | null = null;
  /** The pending pause/rewind of a faded stop; survives route and volume changes. */
  let stopFinish: (() => void) | null = null;
  /** Whether the user meant music to play when the app lost activity; only then it resumes. */
  let resumeIntent = false;

  return create<MusicState>()((set, get) => {
    const effectiveVolume = () => get().volume * routeGain(get().route);

    const cancelFade = () => {
      if (fadeTimer !== null) {
        clearInterval(fadeTimer);
        fadeTimer = null;
      }
      stopFinish = null;
    };

    const fadeTo = (target: number, ms: number, done?: () => void) => {
      cancelFade();
      const audio = ensure();
      if (ms <= 0) {
        audio.volume = target;
        done?.();
        return;
      }
      const from = audio.volume;
      const steps = Math.max(1, Math.round(ms / FADE_STEP_MS));
      const stepMs = ms / steps;
      let step = 0;
      fadeTimer = setInterval(() => {
        step += 1;
        const ratio = step / steps;
        audio.volume = Math.min(1, Math.max(0, from + (target - from) * ratio));
        if (step >= steps) {
          cancelFade();
          audio.volume = target;
          done?.();
        }
      }, stepMs);
    };

    const syncVolume = () => {
      // A faded stop must still pause and rewind when the route or volume changes mid-fade.
      if (stopFinish !== null) return;
      cancelFade();
      if (el) el.volume = effectiveVolume();
    };

    const start = (i: number, fadeMs = 0) => {
      const suspended = get().suspended;
      const audio = ensure();
      set({ current: i, playing: !suspended, position: 0, duration: 0 });
      audio.src = TRACKS[i].src;
      const target = effectiveVolume();
      if (suspended) {
        // Selected but silent until the app is active again; the play intent is kept.
        resumeIntent = true;
        cancelFade();
        audio.volume = target;
        return;
      }
      if (fadeMs > 0) {
        audio.volume = 0;
        fadeTo(target, fadeMs);
      } else {
        cancelFade();
        audio.volume = target;
      }
      void audio.play().catch(() => set({ playing: false }));
    };

    const onTime = () => {
      if (!el) return;
      const now = Date.now();
      if (now - lastTimeUpdate < TIME_UPDATE_MS) return;
      lastTimeUpdate = now;
      set({ position: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : get().duration });
    };

    const onMeta = () => {
      if (el && Number.isFinite(el.duration)) set({ duration: el.duration });
    };

    const onEnded = () => {
      // A faded stop leaves the element playing while the volume ramps down; no advance can start.
      if (!get().playing || get().suspended) return;
      const { loop, shuffle, current } = get();
      if (loop === "one") {
        const audio = ensure();
        audio.currentTime = 0;
        set({ playing: true, position: 0 });
        void audio.play().catch(() => set({ playing: false }));
        return;
      }
      if (current === null) return;
      if (shuffle && TRACKS.length > 1) {
        let next = Math.floor(Math.random() * TRACKS.length);
        while (next === current) next = Math.floor(Math.random() * TRACKS.length);
        start(next);
        return;
      }
      if (loop === "all") {
        start((current + 1) % TRACKS.length);
        return;
      }
      if (current < TRACKS.length - 1) start(current + 1);
      else stop();
    };

    const ensure = (): HTMLAudioElement => {
      if (el) return el;
      const audio = new Audio();
      audio.preload = "metadata";
      audio.volume = get().volume * routeGain(get().route);
      audio.addEventListener("timeupdate", onTime);
      audio.addEventListener("loadedmetadata", onMeta);
      audio.addEventListener("ended", onEnded);
      el = audio;
      return audio;
    };

    const play = () => {
      const current = get().current;
      if (current === null) {
        start(0);
        return;
      }
      if (get().suspended) {
        resumeIntent = true;
        set({ playing: false });
        return;
      }
      const audio = ensure();
      cancelFade();
      audio.volume = effectiveVolume();
      set({ playing: true });
      void audio.play().catch(() => set({ playing: false }));
    };

    const pause = () => {
      resumeIntent = false;
      cancelFade();
      el?.pause();
      set({ playing: false });
    };

    const stop = (fadeMs = 0) => {
      resumeIntent = false;
      const audio = el;
      if (!audio) {
        cancelFade();
        set({ playing: false, position: 0 });
        return;
      }
      const finish = () => {
        audio.pause();
        audio.currentTime = 0;
        set({ playing: false, position: 0 });
      };
      if (fadeMs > 0) {
        set({ playing: false });
        fadeTo(0, fadeMs, () => {
          stopFinish = null;
          finish();
        });
        stopFinish = finish;
        return;
      }
      cancelFade();
      finish();
    };

    return {
      current: null,
      playing: false,
      suspended: false,
      autoplay: storedAutoplay(),
      pick: storedPick(),
      loop: "all",
      shuffle: false,
      volume: storedVolume(),
      position: 0,
      duration: 0,
      route: "office",

      choose: (i) => {
        if (i < 0 || i >= TRACKS.length) return;
        start(i);
      },
      chooseById: (id) => {
        const i = TRACKS.findIndex((track) => track.id === id);
        if (i < 0) return;
        set({ pick: id });
        remember(PICK_KEY, id);
        start(i);
      },
      playTrack: (id, fadeMs = FADE_MS) => {
        const i = TRACKS.findIndex((track) => track.id === id);
        if (i < 0) return "";
        if (i === get().current) {
          if (!get().playing) play();
          return id;
        }
        start(i, fadeMs);
        return id;
      },
      play,
      pause,
      toggle: () => (get().playing ? pause() : play()),
      stop,
      next: () => {
        const current = get().current;
        start(current === null ? 0 : (current + 1) % TRACKS.length);
      },
      prev: () => {
        const current = get().current;
        if (current !== null && get().position > PREV_RESTART_S) {
          get().seek(0);
          return;
        }
        start(current === null || current === 0 ? (current === null ? 0 : TRACKS.length - 1) : current - 1);
      },
      seek: (seconds) => {
        const duration = get().duration;
        const position = Math.max(0, duration > 0 ? Math.min(seconds, duration) : seconds);
        if (el) el.currentTime = position;
        set({ position });
      },
      setLoop: (loop) => set({ loop }),
      cycleLoop: () => set({ loop: cycle[(cycle.indexOf(get().loop) + 1) % cycle.length] }),
      setShuffle: (shuffle) => set({ shuffle }),
      setAutoplay: (autoplay) => {
        remember(AUTOPLAY_KEY, String(autoplay));
        set({ autoplay });
      },
      setVolume: (volume) => {
        if (!Number.isFinite(volume)) return;
        const next = Math.min(1, Math.max(0, volume));
        if (next === get().volume) return;
        set({ volume: next });
        syncVolume();
        remember(VOLUME_KEY, String(next));
      },
      setRoute: (route) => {
        if (route === get().route) return;
        set({ route });
        syncVolume();
      },
      setSuspended: (suspended) => {
        if (suspended === get().suspended) return;
        if (suspended) {
          // Only a track the user meant to play resumes; a manual pause or a faded stop stays silent.
          resumeIntent = get().playing;
          cancelFade();
          el?.pause();
          set({ suspended: true, playing: false });
          return;
        }
        set({ suspended: false });
        const resume = resumeIntent;
        resumeIntent = false;
        if (!resume || get().current === null) return;
        const audio = ensure();
        audio.volume = effectiveVolume();
        set({ playing: true });
        void audio.play().catch(() => set({ playing: false }));
      },
      playRandom: (fadeMs = FADE_MS) => {
        // The owner's explicit pick survives restarts, including a theme track; unknown ids fall through.
        // The in-memory pick wins, so a blocked storage write still lasts for this session.
        const saved = get().pick ?? storedPick();
        const picked = trackById(saved ?? "");
        if (picked) return get().playTrack(picked.id, fadeMs);

        // No usable pick: a random Office track only. The title and the 50 theme tracks are never auto-picked.
        const current = get().current;
        const office: number[] = [];
        TRACKS.forEach((track, i) => {
          if (track.theme === null && track.id !== TITLE_TRACK_ID) office.push(i);
        });
        const pool = office.filter((i) => i !== current);
        const choices = pool.length > 0 ? pool : office;
        if (choices.length === 0) return "";
        const pick = choices[Math.floor(Math.random() * choices.length)];
        start(pick, fadeMs);
        return TRACKS[pick].id;
      },
      playTheme: (theme, fadeMs = FADE_MS) => {
        const track = themeTrack(theme) ?? trackById(TITLE_TRACK_ID);
        if (!track) return "";
        return get().playTrack(track.id, fadeMs);
      },
    };
  });
}

/** The app-wide music player; one element that keeps playing across views. */
export const useMusic = createMusicStore();
