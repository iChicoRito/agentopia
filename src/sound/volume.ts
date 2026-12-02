import { create } from "zustand";

/** Where the UI sound volume is kept, beside the title screen and logo theme values. */
export const SOUND_VOLUME_KEY = "sound.volume";

/** A fresh install plays sounds at full volume. */
export const DEFAULT_SOUND_VOLUME = 1;

/** Clamps a volume to 0..1; anything that is not a finite number reads as the default. */
function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_SOUND_VOLUME;
}

function loadVolume(): number {
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_KEY);
    if (raw === null || raw.trim() === "") return DEFAULT_SOUND_VOLUME;
    return clampVolume(Number(raw));
  } catch {
    return DEFAULT_SOUND_VOLUME;
  }
}

function saveVolume(volume: number): void {
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(volume));
  } catch {
    // storage can be unavailable; the choice still applies for this run
  }
}

interface SoundVolumeState {
  /** The user's sound volume, 0..1; 0 mutes every UI and builder sound. */
  volume: number;
  /** Applies a volume, clamped to 0..1, and saves it. */
  setVolume(volume: number): void;
}

/** One sound volume store; tests make a fresh one per case. */
export const createSoundVolumeStore = () =>
  create<SoundVolumeState>()((set) => ({
    volume: loadVolume(),

    setVolume: (volume) => {
      const next = clampVolume(volume);
      saveVolume(next);
      set({ volume: next });
    },
  }));

/** The app's sound volume, shared by the sound player and the Settings slider. */
export const useSoundVolume = createSoundVolumeStore();

/** The current sound gain for non-React code such as `play()`; 1 by default. */
export function soundGain(): number {
  return useSoundVolume.getState().volume;
}
