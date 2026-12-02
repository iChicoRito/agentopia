/** Whether the applied app icon must change: only when the stored theme is not the current logo theme. */
export function iconNeedsApply(stored: string | null, theme: string): boolean {
  return stored !== theme;
}

/** Wait after a theme change before encoding, so dragging through the list does not encode each theme. */
export const ICON_SYNC_DELAY_MS = 300;

export interface ThemeApplyQueue {
  /** Queue a theme. While an apply runs, only the newest queued theme is kept. */
  request(theme: string): void;
  /** Resolves when no apply is running and nothing is queued. */
  idle(): Promise<void>;
}

/**
 * Runs `run` one theme at a time. A request made while `run` is busy replaces any older queued
 * request, so rapid changes converge on the latest theme and two applies never overlap.
 * A rejected `run` is swallowed here; the caller reports the failure.
 */
export function createThemeApplyQueue(run: (theme: string) => Promise<void>): ThemeApplyQueue {
  let pending: string | null = null;
  let running = false;
  let idleWaiters: (() => void)[] = [];

  const settle = () => {
    if (running || pending !== null) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  };

  const drain = async () => {
    if (running) return;
    running = true;
    while (pending !== null) {
      const theme = pending;
      pending = null;
      try {
        await run(theme);
      } catch {
        // The caller owns the error report; the queue stays usable for the next theme.
      }
    }
    running = false;
    settle();
  };

  return {
    request(theme) {
      pending = theme;
      void drain();
    },
    idle() {
      if (!running && pending === null) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    },
  };
}

export interface ThemeSync {
  /** Debounce a theme, then queue it. A later request replaces the pending theme. */
  request(theme: string): void;
  /** Queue any pending theme now (used when the view that asked unmounts). */
  flush(): void;
  /** Resolves when the apply queue is empty. A still-pending debounce is not awaited; flush first. */
  idle(): Promise<void>;
}

/**
 * Debounces theme requests in front of the apply queue. It owns no React state, so the debounce
 * and the queue can live at module scope and outlive the Settings view.
 */
export function createThemeSync(run: (theme: string) => Promise<void>, delayMs = ICON_SYNC_DELAY_MS): ThemeSync {
  const queue = createThemeApplyQueue(run);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: string | null = null;

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending === null) return;
    const theme = pending;
    pending = null;
    queue.request(theme);
  };

  return {
    request(theme) {
      pending = theme;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush,
    idle: () => queue.idle(),
  };
}
