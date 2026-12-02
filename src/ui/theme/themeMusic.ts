import { useEffect, useRef } from "react";
import { useMusic } from "../../music/player";
import { useLogoTheme } from "../../store/logoTheme";

/**
 * Which theme's track to start now, or null when nothing should start.
 * `previous === null` is the first render: the saved theme is the baseline, so opening
 * the app (including a --hidden launch) stays silent. An unchanged theme never restarts.
 */
export function themeToPlay(previous: string | null, next: string): string | null {
  return previous !== null && previous !== next ? next : null;
}

/**
 * Starts the logo theme's track whenever the theme really changes. The first render only
 * records the baseline, so a --hidden launch makes no sound and an unrelated re-render does
 * not restart the track. An explicit theme change always plays, autoplay on or off.
 */
export function useThemeMusic(): void {
  const theme = useLogoTheme((s) => s.theme);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const play = themeToPlay(previous.current, theme);
    previous.current = theme;
    if (play !== null) useMusic.getState().playTheme(play);
  }, [theme]);
}
