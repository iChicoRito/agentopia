/**
 * Whether app audio may play: the window is shown, the page is visible and the app is focused.
 * Active by default, so Node, Vitest and the silent website build are unaffected.
 */
let active = true;

/** True while audio may play. */
export function audioIsActive(): boolean {
  return active;
}

/** Opens or closes the gate; the App computes it from window visibility and focus. */
export function setAudioActive(next: boolean): void {
  active = next;
}
