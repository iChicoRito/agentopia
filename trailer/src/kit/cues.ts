import type { SceneCue } from "./types.ts";

/**
 * Pure cue tables for the hit-list generator and for the scenes. Every entry is
 * a bar/beat reference (or a W3 hit/section id); no frame constants live here.
 */

/** 01 intro: nine keystrokes on the beat, Enter on bar 3 beat 4, four launch ticks on bar 4. */
export const CUES_01: readonly SceneCue[] = [
  { id: "intro-key-1", bar: 1, beatInBar: 3 },
  { id: "intro-key-2", bar: 1, beatInBar: 4 },
  { id: "intro-key-3", bar: 2, beatInBar: 1 },
  { id: "intro-key-4", bar: 2, beatInBar: 2 },
  { id: "intro-key-5", bar: 2, beatInBar: 3 },
  { id: "intro-key-6", bar: 2, beatInBar: 4 },
  { id: "intro-key-7", bar: 3, beatInBar: 1 },
  { id: "intro-key-8", bar: 3, beatInBar: 2 },
  { id: "intro-key-9", bar: 3, beatInBar: 3 },
  { id: "intro-enter", bar: 3, beatInBar: 4 },
  { id: "intro-launch-1", bar: 4, beatInBar: 1 },
  { id: "intro-launch-2", bar: 4, beatInBar: 2 },
  { id: "intro-launch-3", bar: 4, beatInBar: 3 },
  { id: "intro-launch-4", bar: 4, beatInBar: 4 },
];

/** 03a: bars 12-16 of the v2 track. Each model locks on its bar's first beat and its three robots follow one per
 * beat; "+ more" locks on bar 16 and START is pressed on bar 16 beat 3. The five `lock-` cues drive the select SFX. */
export const CUES_03A: readonly SceneCue[] = [
  { id: "title", bar: 12, beatInBar: 1 },
  { id: "lock-claude", bar: 12, beatInBar: 1 },
  { id: "crew-claude-1", bar: 12, beatInBar: 2 },
  { id: "crew-claude-2", bar: 12, beatInBar: 3 },
  { id: "crew-claude-3", bar: 12, beatInBar: 4 },
  { id: "lock-codex", bar: 13, beatInBar: 1 },
  { id: "crew-codex-1", bar: 13, beatInBar: 2 },
  { id: "crew-codex-2", bar: 13, beatInBar: 3 },
  { id: "crew-codex-3", bar: 13, beatInBar: 4 },
  { id: "lock-gemini", bar: 14, beatInBar: 1 },
  { id: "crew-gemini-1", bar: 14, beatInBar: 2 },
  { id: "crew-gemini-2", bar: 14, beatInBar: 3 },
  { id: "crew-gemini-3", bar: 14, beatInBar: 4 },
  { id: "lock-deepseek", bar: 15, beatInBar: 1 },
  { id: "crew-deepseek-1", bar: 15, beatInBar: 2 },
  { id: "crew-deepseek-2", bar: 15, beatInBar: 3 },
  { id: "crew-deepseek-3", bar: 15, beatInBar: 4 },
  { id: "lock-more", bar: 16, beatInBar: 1 },
  { id: "start", bar: 16, beatInBar: 3 },
];

/** 05: rebuild bars 45-51, four stations then a half-beat montage. */
export const CUES_05: readonly SceneCue[] = [
  { id: "title", bar: 45, beatInBar: 1 },
  { id: "theme-neon", bar: 45, beatInBar: 2 },
  { id: "theme-sakura", bar: 45, beatInBar: 3 },
  { id: "theme-arcade", bar: 45, beatInBar: 4 },
  { id: "theme-galaxy", bar: 46, beatInBar: 1 },
  { id: "start-golden", bar: 46, beatInBar: 2 },
  { id: "start-neon", bar: 46, beatInBar: 3 },
  { id: "start-ice", bar: 46, beatInBar: 4 },
  { id: "start-arcade", bar: 47, beatInBar: 1 },
  { id: "particles-snow", bar: 47, beatInBar: 2 },
  { id: "particles-embers", bar: 47, beatInBar: 3 },
  { id: "particles-petals", bar: 47, beatInBar: 4 },
  { id: "particles-code", bar: 48, beatInBar: 1 },
  { id: "background-scene", bar: 48, beatInBar: 2 },
  { id: "background-matched", bar: 48, beatInBar: 3 },
  { id: "background-gradient", bar: 48, beatInBar: 4 },
  { id: "moving-slow", bar: 49, beatInBar: 1 },
  { id: "moving-normal", bar: 49, beatInBar: 2 },
  { id: "moving-fast", bar: 49, beatInBar: 3 },
  { id: "moving-hold", bar: 49, beatInBar: 4 },
  { id: "montage-1", bar: 50, beatInBar: 1 },
  { id: "montage-2", bar: 50, beatInBar: 1, half: true },
  { id: "montage-3", bar: 50, beatInBar: 2 },
  { id: "montage-4", bar: 50, beatInBar: 2, half: true },
  { id: "montage-5", bar: 50, beatInBar: 3 },
  { id: "montage-6", bar: 50, beatInBar: 3, half: true },
  { id: "montage-7", bar: 50, beatInBar: 4 },
  { id: "montage-8", bar: 50, beatInBar: 4, half: true },
  { id: "montage-9", bar: 51, beatInBar: 1 },
  { id: "montage-10", bar: 51, beatInBar: 1, half: true },
  { id: "montage-11", bar: 51, beatInBar: 2 },
  { id: "montage-12", bar: 51, beatInBar: 2, half: true },
  { id: "montage-13", bar: 51, beatInBar: 3 },
  { id: "montage-14", bar: 51, beatInBar: 3, half: true },
  { id: "montage-15", bar: 51, beatInBar: 4 },
  { id: "montage-16", bar: 51, beatInBar: 4, half: true },
];

/** 06 lead-in: the music change on bar 32, the pickup, and the first theme-blitz frame. */
export const CUES_06_LEADIN: readonly SceneCue[] = [
  { id: "break", bar: 32, beatInBar: 1 },
  { id: "pickup", hit: "drop-pickup" },
  { id: "blitz", section: "theme-blitz" },
];

/** 06 grid: it zooms out from the last showcase tile on bar 40 and lands "50+ more themes" on the final hit. */
export const CUES_06_GRID: readonly SceneCue[] = [
  { id: "grid-zoom", bar: 40, beatInBar: 1 },
  { id: "grid-more-themes", hit: "final-hit" },
];

/**
 * 08 opens on bar 46 beat 3 after the recap. The main Download Now button is pressed on the end accent,
 * then animates through the silent tail. The social cuts use the release line and START.
 */
export const CUES_08: readonly SceneCue[] = [
  { id: "card", bar: 46, beatInBar: 3 },
  { id: "release", bar: 47, beatInBar: 1 },
  { id: "trademark", bar: 47, beatInBar: 3 },
  { id: "press-start", hit: "end-accent" },
  { id: "hold", hit: "end-accent" },
];

/** 04 Part A: the stylised Office Builder, bars 21-28. The hero screen steps of scenes/04a/script.ts (a test keeps
 * them in step): the empty grid, each panel tab, the zoom out to the wall during the furniture, all built. */
export const CUES_04A: readonly SceneCue[] = [
  { id: "04a-grid", bar: 21, beatInBar: 1 },
  { id: "04a-floor", bar: 21, beatInBar: 2 },
  { id: "04a-walls", bar: 22, beatInBar: 1 },
  { id: "04a-furniture", bar: 22, beatInBar: 3, half: true },
  { id: "04a-zoom", bar: 23, beatInBar: 3 },
  { id: "04a-wall", bar: 25, beatInBar: 1 },
  { id: "04a-decor", bar: 25, beatInBar: 1, half: true },
  { id: "04a-rooms", bar: 26, beatInBar: 2, half: true },
  { id: "04a-theme", bar: 27, beatInBar: 1, half: true },
  { id: "04a-all-built", bar: 27, beatInBar: 4 },
];

/** 04 Part B, main cut (prompt-24): the Integrations page, bars 28-31 (bar 31 has three beats). The page pops in on
 * the second beat, the four cards on the next four, the Follow switches on beats 7-8 and the page scrolls to the
 * desktop apps on bar 30 (04b/Integrations.tsx INTEGRATION_BEATS). The themes card follows on bar 32. */
export const CUES_04B: readonly SceneCue[] = [
  { id: "04b-window", bar: 28, beatInBar: 2 },
  { id: "04b-cards", bar: 28, beatInBar: 3 },
  { id: "04b-follow", bar: 29, beatInBar: 3 },
  { id: "04b-scroll", bar: 30, beatInBar: 2 },
  { id: "04b-cut", bar: 32, beatInBar: 1 },
];

/** All cue tables, keyed by scene id, for the hit-list generator. */
export const SCENE_CUES = {
  "01": CUES_01,
  "03a": CUES_03A,
  "04a": CUES_04A,
  "04b": CUES_04B,
  "06-leadin": CUES_06_LEADIN,
  "06-grid": CUES_06_GRID,
  "08": CUES_08,
} as const;
