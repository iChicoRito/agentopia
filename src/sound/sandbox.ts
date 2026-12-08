import type { UiSoundEvent } from "./scope";
import { play } from "./play";
import { UI_VOLUME } from "./ui";
import hushSound from "../assets/sounds/ui/hush.wav";
import assetPick from "../assets/sounds/sandbox/pick.mp3";
import back001 from "../assets/sounds/sandbox/back-001.mp3";
import click002 from "../assets/sounds/sandbox/click-002.mp3";
import click003 from "../assets/sounds/sandbox/click-003.mp3";
import closeSound from "../assets/sounds/sandbox/close.mp3";
import deleteSound from "../assets/sounds/sandbox/delete.mp3";
import drop001 from "../assets/sounds/sandbox/drop-001.mp3";
import drop002 from "../assets/sounds/sandbox/drop-002.mp3";
import drop003 from "../assets/sounds/sandbox/drop-003.mp3";
import drop004 from "../assets/sounds/sandbox/drop-004.mp3";
import errorSound from "../assets/sounds/sandbox/error.mp3";
import maximize006 from "../assets/sounds/sandbox/maximize-006.mp3";
import maximize007 from "../assets/sounds/sandbox/maximize-007.mp3";
import maximize008 from "../assets/sounds/sandbox/maximize-008.mp3";
import maximize009 from "../assets/sounds/sandbox/maximize-009.mp3";
import minimize006 from "../assets/sounds/sandbox/minimize-006.mp3";
import moveSound from "../assets/sounds/sandbox/move.mp3";
import notifySound from "../assets/sounds/sandbox/notify.mp3";
import openSound from "../assets/sounds/sandbox/open.mp3";
import paintSound from "../assets/sounds/sandbox/paint.mp3";
import rotateSound from "../assets/sounds/sandbox/rotate.mp3";
import select001 from "../assets/sounds/sandbox/select-001.mp3";
import select002 from "../assets/sounds/sandbox/select-002.mp3";
import successSound from "../assets/sounds/sandbox/success.mp3";
import tabSound from "../assets/sounds/sandbox/tab.mp3";
import toggleSound from "../assets/sounds/sandbox/toggle.mp3";

/** A fixed file, or the variants one event picks from at random. */
export type SoundFile = string | readonly string[];

/**
 * SoundCN sounds for the office builder sandbox. Sounds are CC0 (Kenney, kenney.nl) from soundcn.xyz; the shared
 * controls play these through SoundScope. One builder action, cancel (Escape), plays a Nexus UI sound instead.
 */
export const SANDBOX_SOUNDS: Partial<Record<UiSoundEvent, SoundFile>> = {
  click: [click002, click003],
  toggle: toggleSound,
  toggleOff: toggleSound,
  tab: [select001, select002],
  open: openSound,
  close: closeSound,
  notify: notifySound,
  success: successSound,
  error: errorSound,
};

/** The successful placement sound, shared by placing and by choosing a background. */
const PLACE_SOUNDS = [drop001, drop002, drop003, drop004] as const;

/** Office builder actions with their own sound, outside the shared control events. */
export type SandboxAction =
  | "place"
  | "background"
  | "drop-invalid"
  | "move"
  | "rotate"
  | "delete"
  | "paint"
  | "room-draw"
  | "room-remove"
  | "tool-switch"
  | "toggle-on"
  | "toggle-off"
  | "asset-pick"
  | "preset"
  | "office-new"
  | "office-save"
  | "office-delete"
  | "tour-step"
  | "cancel"
  | "undo"
  | "redo";

export type SandboxSoundEvent = UiSoundEvent | SandboxAction;

/**
 * Every builder action has a file, so a new action cannot stay silent by accident. Cancel (Escape) is the one
 * Nexus UI file: a soft close/back sound instead of the SoundCN close the spec called laser-like.
 */
export const SANDBOX_ACTIONS: Record<SandboxAction, SoundFile> = {
  place: PLACE_SOUNDS,
  background: PLACE_SOUNDS,
  "drop-invalid": back001,
  move: moveSound,
  rotate: rotateSound,
  delete: maximize006,
  paint: paintSound,
  "room-draw": maximize008,
  "room-remove": minimize006,
  "tool-switch": [click002, click003],
  "toggle-on": maximize007,
  "toggle-off": maximize009,
  "asset-pick": assetPick,
  preset: toggleSound,
  "office-new": openSound,
  "office-save": successSound,
  "office-delete": deleteSound,
  "tour-step": tabSound,
  cancel: hushSound,
  undo: back001,
  redo: maximize007,
};

/** One file for an event: a fixed file, or a random variant. */
export function oneOf(src: SoundFile): string {
  return typeof src === "string" ? src : src[Math.floor(Math.random() * src.length)];
}

/** The SoundCN file for a shared control event, variants included; undefined when unmapped. */
export function sandboxSound(e: UiSoundEvent): string | undefined {
  const src = SANDBOX_SOUNDS[e];
  return src === undefined ? undefined : oneOf(src);
}

const VOLUME = 0.4;
/** A repeat of the same event inside this gap stays silent, so fast clicks do not stutter one sound. */
const GAP_MS = 120;
const lastAt = new Map<SandboxSoundEvent, number>();

/** Plays one sandbox sound. For builder actions and non-React code such as scene.ts. Never throws. */
export function playSandbox(e: SandboxSoundEvent): void {
  const now = Date.now();
  if (now - (lastAt.get(e) ?? 0) < GAP_MS) return;
  lastAt.set(e, now);
  const src = e in SANDBOX_SOUNDS ? sandboxSound(e as UiSoundEvent) : oneOf(SANDBOX_ACTIONS[e as SandboxAction]);
  // The Nexus UI files are peak-normalized for the general-UI volume, not the SoundCN builder volume.
  if (src) play(src, e === "cancel" ? UI_VOLUME : VOLUME);
}
