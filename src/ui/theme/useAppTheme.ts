import { useLayoutEffect } from "react";
import { useLogoTheme } from "../../store/logoTheme";
import { applyAppTheme, type ThemeMode } from "./palette";
import { useThemeMusic } from "./themeMusic";

/**
 * Applies the picked logo theme's palette to the whole app as CSS variables,
 * unless the user turned that off. Runs before paint and again whenever the logo
 * theme, the light/dark mode or the on/off choice changes, so it applies at once
 * and survives restarts (the store keeps both choices).
 */
export function useAppTheme(light: boolean): void {
  const logoTheme = useLogoTheme((s) => s.theme);
  const applyToApp = useLogoTheme((s) => s.applyToApp);
  const mode: ThemeMode = light ? "light" : "dark";
  useLayoutEffect(() => {
    applyAppTheme(document.documentElement, logoTheme, mode, applyToApp);
  }, [logoTheme, mode, applyToApp]);
  // Follows real theme changes with that theme's music; silent on the first render and on
  // unrelated re-renders, so a --hidden launch stays quiet until the title screen opens.
  useThemeMusic();
}
