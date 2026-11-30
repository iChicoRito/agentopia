import { create } from "zustand";
import { LOGO_THEMES } from "../ui/logo/AgentopiaLogo";

/** Where the logo theme choice is kept, next to `appearance.theme`. */
export const LOGO_THEME_KEY = "appearance.logoTheme";

const DEFAULT_THEME = LOGO_THEMES[0].id;

function storedTheme(): string {
  try {
    const id = localStorage.getItem(LOGO_THEME_KEY);
    return LOGO_THEMES.some((t) => t.id === id) ? (id as string) : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

interface LogoThemeState {
  theme: string;
  setTheme(theme: string): void;
}

/** One logo theme store; tests make a fresh one per case. */
export const createLogoThemeStore = () =>
  create<LogoThemeState>()((set) => ({
    theme: storedTheme(),

    setTheme: (theme) => {
      try {
        localStorage.setItem(LOGO_THEME_KEY, theme);
      } catch {
        // storage can be unavailable; the choice still applies for this run
      }
      set({ theme });
    },
  }));

/** The logo theme shown in the sidebar and previewed in Settings. */
export const useLogoTheme = createLogoThemeStore();
