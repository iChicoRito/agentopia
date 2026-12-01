import { create } from "zustand";
import { LOGO_THEMES } from "../ui/logo/AgentopiaLogo";

/** Where the logo theme choice is kept, next to `appearance.theme`. */
export const LOGO_THEME_KEY = "appearance.logoTheme";

/** Whether the logo theme also colours the whole app. Default on. */
export const LOGO_THEME_APP_KEY = "appearance.logoThemeApp";

const DEFAULT_THEME = LOGO_THEMES[0].id;

function storedTheme(): string {
  try {
    const id = localStorage.getItem(LOGO_THEME_KEY);
    return LOGO_THEMES.some((t) => t.id === id) ? (id as string) : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Missing or unknown values mean on, so the feature works the first time it ships. */
function storedApplyToApp(): boolean {
  try {
    return localStorage.getItem(LOGO_THEME_APP_KEY) !== "false";
  } catch {
    return true;
  }
}

interface LogoThemeState {
  theme: string;
  applyToApp: boolean;
  setTheme(theme: string): void;
  setApplyToApp(applyToApp: boolean): void;
}

/** One logo theme store; tests make a fresh one per case. */
export const createLogoThemeStore = () =>
  create<LogoThemeState>()((set) => ({
    theme: storedTheme(),
    applyToApp: storedApplyToApp(),

    setTheme: (theme) => {
      try {
        localStorage.setItem(LOGO_THEME_KEY, theme);
      } catch {
        // storage can be unavailable; the choice still applies for this run
      }
      set({ theme });
    },

    setApplyToApp: (applyToApp) => {
      try {
        localStorage.setItem(LOGO_THEME_APP_KEY, String(applyToApp));
      } catch {
        // storage can be unavailable; the choice still applies for this run
      }
      set({ applyToApp });
    },
  }));

/** The logo theme shown in the sidebar and previewed in Settings. */
export const useLogoTheme = createLogoThemeStore();
