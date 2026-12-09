import { create } from "zustand";
import { applyUpdate, checkForUpdate, downloadUpdate, onUpdateProgress } from "../ipc/backend";

/** Where the update flow is: idle, checking, up to date, a version to get, downloading, ready to install, installing, or failed. */
export type UpdatePhase = "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "applying" | "error";

/** Which step failed, so "Try again" repeats that step and not another one. */
export type UpdateRetry = "check" | "download" | "apply";

interface UpdatesState {
  phase: UpdatePhase;
  /** The version this build runs; set by a check. */
  currentVersion: string | null;
  /** The newest version the feed offers; set by a check. */
  latestVersion: string | null;
  /** The newest installer's size in bytes; null when the feed states none. */
  installerSize: number | null;
  /** Bytes downloaded so far. */
  downloaded: number;
  /** Bytes expected in all, from the progress event; null when neither the event nor the check states a size. */
  total: number | null;
  error: string | null;
  /** The step that failed; "Try again" repeats it. */
  retry: UpdateRetry | null;
  /** Whether the update notice is showing. */
  toastOpen: boolean;
  /** Asks the feed for the newest version. A silent check that fails leaves the screen as it was. */
  check(options?: { silent?: boolean }): Promise<void>;
  download(): Promise<void>;
  apply(): Promise<void>;
  dismiss(): void;
}

/** A fresh store: nothing checked yet, no notice. Tests reset with `useUpdates.setState(initialUpdates)`. */
export const initialUpdates: Omit<UpdatesState, "check" | "download" | "apply" | "dismiss"> = {
  phase: "idle",
  currentVersion: null,
  latestVersion: null,
  installerSize: null,
  downloaded: 0,
  total: null,
  error: null,
  retry: null,
  toastOpen: false,
};

/** One update store for the whole app: the notice and the About row read the same flow. */
export const useUpdates = create<UpdatesState>()((set, get) => ({
  ...initialUpdates,

  check: async (options = {}) => {
    const phase = get().phase;
    if (phase === "checking" || phase === "downloading" || phase === "applying") return;
    set({ phase: "checking", error: null, retry: null });
    try {
      const result = await checkForUpdate();
      if (result.available) {
        set({
          phase: "available",
          currentVersion: result.currentVersion,
          latestVersion: result.latestVersion,
          installerSize: result.installerSize,
          retry: null,
          toastOpen: true,
        });
      } else {
        set({ phase: "current", currentVersion: result.currentVersion, latestVersion: result.latestVersion, retry: null, toastOpen: false });
      }
    } catch (error) {
      // A check at launch must not put an error card over the office; a manual check says what failed.
      if (options.silent) set({ phase: "idle", error: null, retry: null });
      else set({ phase: "error", error: String(error), retry: "check", toastOpen: false });
    }
  },

  download: async () => {
    set({ phase: "downloading", downloaded: 0, total: null, error: null, retry: null, toastOpen: true });
    let off: (() => void) | undefined;
    try {
      off = await onUpdateProgress(({ downloaded, total }) => set({ downloaded, total }));
      await downloadUpdate();
      // Reopen the notice: a download the user started must end with its install prompt, even if
      // the notice was put away while it ran.
      set({ phase: "ready", toastOpen: true });
    } catch (error) {
      set({ phase: "error", error: String(error), retry: "download", toastOpen: true });
    } finally {
      off?.();
    }
  },

  apply: async () => {
    // A failed install can be tried again from the error state; nothing else may start it.
    const state = get();
    if (state.phase !== "ready" && !(state.phase === "error" && state.retry === "apply")) return;
    set({ phase: "applying", error: null, retry: null });
    try {
      await applyUpdate();
      // The app exits about a second later; nothing else to do here.
    } catch (error) {
      set({ phase: "error", error: String(error), retry: "apply", toastOpen: true });
    }
  },

  dismiss: () => set({ toastOpen: false }),
}));
