/**
 * Theme-stinger playback helper.
 *
 * The stingers themselves are the kit's own: this module adds no draws and decodes no sprites.
 * It only plays a theme's stinger over a host and runs a commit at the cut.
 */

import { createStingerPlayer, STINGERS } from "./kit/agentopia-stingers.js";
import { REDUCED_MOTION_QUERY } from "./startTransition";

export type StingerHost = HTMLElement | "screen";

interface HostStinger {
  player: ReturnType<typeof createStingerPlayer> | null;
  pending: (() => void) | null;
  /** The run now playing (or last started); a joined pick waits on it instead of resolving early. */
  result: Promise<boolean> | null;
}

const screenState: HostStinger = { player: null, pending: null, result: null };
/** Element hosts go away with My Office; a WeakMap lets their player and canvas be collected. */
const elementStates = new WeakMap<HTMLElement, HostStinger>();

function hostState(host: StingerHost): HostStinger {
  if (host === "screen") return screenState;
  let state = elementStates.get(host);
  if (!state) {
    state = { player: null, pending: null, result: null };
    elementStates.set(host, state);
  }
  return state;
}

/**
 * Plays `theme`'s stinger over `host`; `commit` runs at the cut. A pick made before the cut replaces the
 * pending one, and the cut runs the newest. Under reduced motion or without a DOM it commits at once.
 */
export async function playThemeStinger(host: StingerHost, theme: string, commit: () => void): Promise<boolean> {
  const state = hostState(host);
  if (typeof document === "undefined" || matchMedia(REDUCED_MOTION_QUERY).matches) {
    cancelThemeStinger(host); // drop any older pending pick and the running stinger first
    commit();
    return false;
  }
  state.pending = commit;
  if (state.result && state.player?.playing && !state.player.cutDone) return state.result; // the running stinger commits the newest at its cut
  const player = (state.player ??= createStingerPlayer(host));
  let resolve!: (value: boolean) => void;
  const result = new Promise<boolean>((r) => (resolve = r));
  state.result = result;
  void player
    .play(theme, {
      onCut: () => {
        const next = state.pending;
        state.pending = null;
        if (next) next();
      },
    })
    .then(resolve, () => resolve(false));
  return result;
}

/** Clears the pending pick first: cancel before the cut still fires onCut, so pending must be empty. */
export function cancelThemeStinger(host: StingerHost): void {
  const state = hostState(host);
  state.pending = null;
  state.player?.cancel(); // the kit's cancel is a no-op when nothing is playing
}

/** The kit's authored duration for a theme; the player adds its own hold. */
export function stingerDuration(theme: string): number {
  return (STINGERS[theme] ?? STINGERS.golden).dur;
}
