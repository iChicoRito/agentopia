import { create } from "zustand";
import { LOGO_THEMES } from "../ui/logo/AgentopiaLogo";

/** Where the logo theme choice is kept, next to `appearance.theme`. */
export const LOGO_THEME_KEY = "appearance.logoTheme";

/** Whether the logo theme also colours the whole app. Default on. */
export const LOGO_THEME_APP_KEY = "appearance.logoThemeApp";

const DEFAULT_THEME = LOGO_THEMES[0].id;

/** The saved theme id when it is one the app knows, otherwise null (fresh, unknown or blocked). */
// Unreadable storage deliberately counts as fresh: no saved choice could exist either.
function storedThemeId(): string | null {
  try {
    const id = localStorage.getItem(LOGO_THEME_KEY);
    return id !== null && LOGO_THEMES.some((t) => t.id === id) ? id : null;
  } catch {
    return null;
  }
}

/** True once the user has chosen a known logo theme; a fresh or unknown profile is false. */
export function hasChosenTheme(): boolean {
  return storedThemeId() !== null;
}

/** The saved known theme, or Golden for a fresh or unknown profile. */
function storedTheme(): string {
  return storedThemeId() ?? DEFAULT_THEME;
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
