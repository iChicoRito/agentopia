# 0027. A title screen shows once at each visible launch, and its options live in localStorage

- Status: accepted
- Date: 2026-12-01

## Context

prompt-17 asks for a full-window title screen at launch: the animated Agentopia logo, a START button, the theme's background and particles, and a Settings section to change its motion and particles. The logo theme, its particle engine and the app-wide theme already exist (ADR-0021, ADR-0025). The app can also start hidden in the tray from autostart (`--hidden`, ADR-0008).

## Decision

- The title screen is a full-window overlay shown once per app run, when the launch is first known to be visible and not compact. It does not show when the app starts with `--hidden`, and a later show from the tray does not open it. Settings → Title Screen has a "Preview title screen" button that shows it again.
- It uses the current logo theme from `useLogoTheme`; there is no second theme picker. It draws on the existing logo canvas engine (`src/ui/logo/logoCore.ts`) and the theme gradient (`ThemeBackdrop`). START is a real button, focused on mount; it plays the UI click sound, hides the screen and sets the view to Home (`office`).
- Its options are UI preferences only: one JSON value in localStorage under `appearance.titleScreen` (`src/store/titleScreen.ts`): letter bounce, shine sweep, hidden effect types, particle amount, speed, wind, burst size, layer (behind the logo, in front, or both) and click bursts. There is no backend, IPC or database change. Values are clamped, and bad or missing JSON falls back field by field.
- Under reduced motion (`prefers-reduced-motion: reduce`) the logo is still, the particles and click bursts are off, and the theme gradient stays, as in the logo and the Agentopia background (ADR-0021). Settings cannot override the system setting.

## Consequences

- Easier: the product is shown once at launch, and its options need no schema or migration.
- Easier: the title screen follows a logo theme change at once.
- Harder: the options are per device and in browser storage, not in the backed-up settings; clearing the WebView data resets them.
- Harder: a hidden start never shows the title screen; the Settings preview is the way to see it then.
