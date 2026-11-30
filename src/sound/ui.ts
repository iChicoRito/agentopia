import alertSound from "../assets/sounds/ui/alert.wav";
import beaconSound from "../assets/sounds/ui/beacon.wav";
import bootSound from "../assets/sounds/ui/boot.wav";
import bumpSound from "../assets/sounds/ui/bump.wav";
import chargeSound from "../assets/sounds/ui/charge.wav";
import chimeSound from "../assets/sounds/ui/chime.wav";
import completeSound from "../assets/sounds/ui/complete.wav";
import dropSound from "../assets/sounds/ui/drop.wav";
import glideSound from "../assets/sounds/ui/glide.wav";
import hushSound from "../assets/sounds/ui/hush.wav";
import knockSound from "../assets/sounds/ui/knock.wav";
import landedSound from "../assets/sounds/ui/landed.wav";
import latchOffSound from "../assets/sounds/ui/latch-off.wav";
import latchOnSound from "../assets/sounds/ui/latch-on.wav";
import liftSound from "../assets/sounds/ui/lift-nexus.wav";
import loadingSound from "../assets/sounds/ui/loading.wav";
import paidSound from "../assets/sounds/ui/paid-nexus.wav";
import pingSound from "../assets/sounds/ui/ping.wav";
import popSound from "../assets/sounds/ui/pop.wav";
import stepSound from "../assets/sounds/ui/step.wav";
import tapSound from "../assets/sounds/ui/tap.wav";
import tickSound from "../assets/sounds/ui/tick.wav";
import { play } from "./play";
import type { UiSoundEvent } from "./scope";

/** A fixed file, or the variants one event picks from at random. */
export type UiSoundFile = string | readonly string[];

/** Nexus UI free sounds for the general UI (free-item license: src/assets/sounds/ui/LICENSE-NEXUS-UI.txt). Values are Vite asset URLs. */
export const UI_SOUNDS: Partial<Record<UiSoundEvent, UiSoundFile>> = {
  click: [tapSound, tickSound, popSound],
  toggle: latchOnSound,
  toggleOff: latchOffSound,
  tab: [stepSound, glideSound],
  open: liftSound,
  close: [dropSound, hushSound],
  notify: [chimeSound, pingSound, beaconSound, knockSound],
  success: [completeSound, landedSound, paidSound],
  error: [bumpSound, alertSound],
  navigate: [stepSound, glideSound],
  busy: chargeSound,
  loading: loadingSound,
  boot: bootSound,
};

/** General-UI playback volume; the Nexus files are peak-normalized to −1 dBFS. */
export const UI_VOLUME = 0.8;
const lastAt = new Map<UiSoundEvent, number>();

/** One file for an event: a fixed file, or a random variant. */
function oneOf(src: UiSoundFile): string {
  return typeof src === "string" ? src : src[Math.floor(Math.random() * src.length)];
}

/** The Nexus UI file for `e`, variants included; undefined when unmapped. */
export function uiSound(e: UiSoundEvent): string | undefined {
  const src = UI_SOUNDS[e];
  return src === undefined ? undefined : oneOf(src);
}

/** Plays sound `e`; with `gapMs`, repeated calls for the same event stay silent until the gap ends. */
export function playUi(e: UiSoundEvent, gapMs = 0): void {
  if (gapMs > 0) {
    const now = Date.now();
    if (now - (lastAt.get(e) ?? 0) < gapMs) return;
    lastAt.set(e, now);
  }
  const src = uiSound(e);
  if (src) play(src, UI_VOLUME);
}
