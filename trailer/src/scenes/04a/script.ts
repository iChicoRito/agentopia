// Scene 04 Part A on each cut's beats: the hero screen builds Garage Startup (the office approved for the builder
// demo), then the camera eases out without a cut to the 3x3 wall while the other eight screens build theirs.
import {getBeatMap} from "../../timing/map.ts";
import type {BeatMap} from "../../timing/types.ts";
import type {CameraKey} from "../../office/camera.ts";
import type {Cut} from "../../types.ts";
import {SCREEN, type PhaseWindow, type Tab} from "./plan.ts";

/** The wall, row by row; the hero sits in the centre. */
export const GRID_OFFICES = [
  "Corner Cafe", "Research Library", "Maker Workshop",
  "Zen Retreat", "Garage Startup", "Design Studio",
  "QA Test Lab", "Corporate HQ", "Server Ops",
] as const;
export const HERO = 4;
const GAP = 16;
export const WORLD = {w: 3 * SCREEN.w + 2 * GAP, h: 3 * SCREEN.h + 2 * GAP};
export const screenAt = (i: number) => ({x: (i % 3) * (SCREEN.w + GAP), y: Math.floor(i / 3) * (SCREEN.h + GAP)});
// Design px per art px around the wall's centre: 1.5 shows the hero at 3 output px per art px, 0.5 the whole wall
// at 1. Both rest on whole output pixels.
const view = (zoom: number) => ({zoom, x: 480 - (WORLD.w / 2) * zoom, y: 270 - (WORLD.h / 2) * zoom});
export const HERO_CAMERA = view(1.5);
export const WALL_CAMERA = view(0.5);

/** Frames from the scene start of beat `b` after it (halves allowed), extended past either end of the map. */
export function beatClock(map: BeatMap, startFrame: number): (b: number) => number {
  const beats = map.beats;
  const first = beats.findIndex((beat) => beat.frame >= startFrame);
  const span = (beats[beats.length - 1].frame - beats[0].frame) / (beats.length - 1);
  const whole = (j: number) => j < 0 ? beats[0].frame + j * span
    : j >= beats.length ? beats[beats.length - 1].frame + (j - beats.length + 1) * span
    : beats[j].frame;
  return (b) => {
    const k = Math.floor(b);
    const j = first + k;
    const half = b - k === 0.5 ? beats[j]?.halfBeat?.frame : undefined;
    return Math.round(half ?? whole(j) + (whole(j + 1) - whole(j)) * (b - k)) - startFrame;
  };
}

type Span = [Tab, number, number];
type CutScript = {
  /** Beats from the scene start. */
  setup: number;
  hero: Span[];
  /** Each other screen's build, in GRID_OFFICES order without the hero. */
  others: [number, number][];
  zoom: [number, number];
  /** Every screen flashes together once all are built. */
  pulse: number | null;
};

const SCRIPTS: Record<Cut, CutScript> = {
  // Bars 21-28 (prompt-23): the camera eases out to the wall while the hero is still placing its furniture, so the
  // other screens' tiles show while it builds. The wall lands on bar 25, the hero finishes on bar 27 and every office before bar 28. The
  // other screens start at different times, so the wall shows every step at once.
  main: {
    setup: 0,
    hero: [["floor", 1, 4], ["walls", 4, 6.5], ["furniture", 6.5, 16.5], ["decor", 16.5, 21.5], ["rooms", 21.5, 24.5], ["theme", 24.5, 25.5]],
    others: [[2, 24], [0, 23], [4, 25], [-2, 22], [3, 24], [6, 26], [1, 24], [8, 26]],
    zoom: [10, 16],
    pulse: 27,
  },
  // Bars 17-20: a quick build that goes on through the zoom; the wall lands on bar 20.
  "60": {
    setup: 0,
    hero: [["floor", 0.5, 4], ["walls", 4, 6], ["furniture", 6, 10], ["decor", 10, 12], ["theme", 12, 13]],
    others: [[-6, 13], [-8, 12.5], [-4, 14], [-10, 12], [-7, 13.5], [-3, 14.5], [-5, 14], [-2, 15]],
    zoom: [8, 12],
    pulse: 15,
  },
  // Bar 65: the hero places its decor and background while the camera pulls out to the wall.
  "15": {
    setup: -30,
    hero: [["floor", -28, -24], ["walls", -24, -22], ["furniture", -22, -1], ["decor", -1, 2], ["theme", 2, 3]],
    others: [[-24, 4], [-26, 3.5], [-22, 4.5], [-28, 3], [-25, 4], [-20, 5], [-23, 4.5], [-18, 5]],
    zoom: [1.5, 3.5],
    pulse: null,
  },
};

/** How the other screens share their window between the six steps. */
const SPLIT: [Tab, number][] = [["floor", 3], ["walls", 2], ["furniture", 8], ["decor", 3], ["rooms", 2], ["theme", 1]];

export type ScreenScript = {office: string; index: number; setup: number; phases: PhaseWindow[]};
export type BuilderScript = {screens: ScreenScript[]; cameraKeys: CameraKey[]; pulse: number | null};

export function builderScript(cut: Cut, startFrame: number): BuilderScript {
  const script = SCRIPTS[cut];
  const clock = beatClock(getBeatMap(cut), startFrame);
  const phases = (spans: readonly Span[]): PhaseWindow[] => spans.map(([tab, from, to]) => {
    const slots: number[] = [];
    for (let b = from; b < to; b += 0.5) slots.push(clock(b));
    return {tab, slots, end: clock(to)};
  });
  const halves = (b: number) => Math.round(b * 2) / 2;
  const total = SPLIT.reduce((sum, [, w]) => sum + w, 0);
  const split = ([start, end]: [number, number]): Span[] => {
    let c = 0;
    return SPLIT.map(([tab, w]) => {
      const from = halves(start + ((end - start) * c) / total);
      c += w;
      return [tab, from, halves(start + ((end - start) * c) / total)];
    });
  };
  let other = 0;
  const screens = GRID_OFFICES.map((office, index): ScreenScript => {
    if (index === HERO) return {office, index, setup: clock(script.setup), phases: phases(script.hero)};
    const window = script.others[other++];
    return {office, index, setup: clock(window[0] - 2), phases: phases(split(window))};
  });
  const [from, to] = script.zoom.map(clock);
  return {
    screens,
    cameraKeys: [{at: 0, camera: HERO_CAMERA}, {at: to, move: to - from, camera: WALL_CAMERA}],
    pulse: script.pulse === null ? null : clock(script.pulse),
  };
}
