import { create } from "zustand";
import type { StoreApi, UseBoundStore } from "zustand";
import type { View } from "../ui/NavRail";
import clockInChimes from "../assets/music/clock-in-chimes.ogg";
import cubicleSync from "../assets/music/cubicle-sync.ogg";
import deskLampSunrise from "../assets/music/desk-lamp-sunrise.ogg";
import floorPlanShuffle from "../assets/music/floor-plan-shuffle.ogg";
import theNineAmHustle from "../assets/music/the-9-am-hustle.ogg";

export interface Track {
  id: string;
  title: string;
  /** Vite asset URL of the Ogg Opus file. */
  src: string;
}

export const TRACKS: readonly Track[] = [
  { id: "clock-in-chimes", title: "Clock-In Chimes", src: clockInChimes },
  { id: "cubicle-sync", title: "Cubicle Sync", src: cubicleSync },
  { id: "desk-lamp-sunrise", title: "Desk Lamp Sunrise", src: deskLampSunrise },
  { id: "floor-plan-shuffle", title: "Floor Plan Shuffle", src: floorPlanShuffle },
  { id: "the-9-am-hustle", title: "The 9 AM Hustle", src: theNineAmHustle },
];

export type LoopMode = "off" | "all" | "one";
export type MusicRoute = View;

export interface MusicState {
  current: number | null;
  playing: boolean;
  loop: LoopMode;
  shuffle: boolean;
  /** The user's base volume, 0..1. */
  volume: number;
  position: number;
  duration: number;
  route: MusicRoute;
  choose(i: number): void;
  play(): void;
  pause(): void;
  toggle(): void;
  stop(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  setLoop(m: LoopMode): void;
  cycleLoop(): void;
  setShuffle(on: boolean): void;
  setVolume(v: number): void;
  setRoute(r: MusicRoute): void;
}

const HALF_GAIN = 0.5;
const PREV_RESTART_S = 3;
const TIME_UPDATE_MS = 250;

/** Full volume in the office (Home) and the builder; half everywhere else. */
export function routeGain(route: MusicRoute): number {
  return route === "office" || route === "myoffice" ? 1 : HALF_GAIN;
}

const cycle: LoopMode[] = ["off", "all", "one"];

/** One music store and its single audio element; tests make a fresh one per case. */
export function createMusicStore(): UseBoundStore<StoreApi<MusicState>> {
  let el: HTMLAudioElement | null = null;
  let lastTimeUpdate = 0;

  return create<MusicState>()((set, get) => {
    const syncVolume = () => {
      if (el) el.volume = get().volume * routeGain(get().route);
    };

    const start = (i: number) => {
      const audio = ensure();
      set({ current: i, playing: true, position: 0, duration: 0 });
      audio.src = TRACKS[i].src;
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
      const audio = ensure();
      set({ playing: true });
      void audio.play().catch(() => set({ playing: false }));
    };

    const pause = () => {
      el?.pause();
      set({ playing: false });
    };

    const stop = () => {
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
      set({ playing: false, position: 0 });
    };

    return {
      current: null,
      playing: false,
      loop: "all",
      shuffle: false,
      volume: 1,
      position: 0,
      duration: 0,
      route: "office",

      choose: (i) => {
        if (i < 0 || i >= TRACKS.length) return;
        start(i);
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
      setVolume: (volume) => {
        set({ volume: Math.min(1, Math.max(0, volume)) });
        syncVolume();
      },
      setRoute: (route) => {
        set({ route });
        syncVolume();
      },
    };
  });
}

/** The app-wide music player; one element that keeps playing across views. */
export const useMusic = createMusicStore();
