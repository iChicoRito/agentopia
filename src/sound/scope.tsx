import { createContext, useCallback, useContext } from "react";
import { play } from "./play";
import { sandboxSound } from "./sandbox";
import { UI_VOLUME, uiSound } from "./ui";

export type UiSoundEvent =
  | "click"
  | "toggle"
  | "toggleOff"
  | "tab"
  | "open"
  | "close"
  | "notify"
  | "success"
  | "error"
  | "navigate"
  | "busy"
  | "loading"
  | "boot";

export const SoundScope = createContext<"ui" | "sandbox">("ui");

/** The builder keeps the volume its SoundCN files were tuned for. */
const SANDBOX_VOLUME = 0.4;

export function useUiSound(): (e: UiSoundEvent) => void {
  const scope = useContext(SoundScope);
  return useCallback(
    (e: UiSoundEvent) => {
      const src = scope === "sandbox" ? sandboxSound(e) : uiSound(e);
      if (src) play(src, scope === "sandbox" ? SANDBOX_VOLUME : UI_VOLUME);
    },
    [scope],
  );
}
