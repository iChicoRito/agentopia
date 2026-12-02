import { soundGain } from "./volume";

const cache = new Map<string, HTMLAudioElement>();

/** Plays one short UI sound at its tuned base volume, scaled by the user's sound volume. Never throws: a blocked or missing file stays silent. */
export function play(src: string, volume = 0.5): void {
  try {
    let audio = cache.get(src);
    if (!audio) {
      audio = new Audio(src);
      cache.set(src, audio);
    }
    audio.volume = Math.min(1, Math.max(0, volume * soundGain()));
    audio.currentTime = 0;
    audio.play()?.catch(() => {});
  } catch {
    // Autoplay policies and CSP may refuse playback. UI code must keep working.
  }
}
