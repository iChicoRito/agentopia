# 0027. A title screen shows once at each visible launch, and its options live in localStorage

- Status: accepted
- Date: 2026-12-01

## Context

prompt-17 asks for a full-window title screen at launch: the animated Agentopia logo, a START button, the theme's background and particles, and a Settings section to change its motion and particles. The logo theme, its particle engine and the app-wide theme already exist (ADR-0021, ADR-0025). The app can also start hidden in the tray from autostart (`--hidden`, ADR-0008).

## Decision

- The title screen is a full-window overlay shown once per app run, when the launch is first known to be visible and not compact. It does not show when the app starts with `--hidden`, and a later show from the tray does not open it. Settings → Title Screen has a "Preview title screen" button that shows it again.
- It uses the current logo theme from `useLogoTheme`; there is no second theme picker. It draws on the existing logo canvas engine (`src/ui/logo/logoCore.ts`) and the theme gradient (`ThemeBackdrop`). START is a real button, focused on mount, guarded so it can fire once per title-screen session; it plays the UI click sound and its sparkle burst.
- After that burst, START hands the theme to App. App runs its existing music block unchanged at the same point as before, then a theme-coloured pixel shutter (`src/ui/logo/StartShutter.tsx`, geometry in `startTransition.ts`) closes over the title for 120 ms, the title unmounts under full cover, and the tiles open from the START point onto Home (320 ms plus a 20 ms tail). The whole shutter is 500 ms, so a START reaches a finished office within the existing 300 ms burst plus 500 ms. The cover uses `paintBackground` and the theme's burst accents; its wave follows the theme pattern (default centre-out, Blueprint diagonal, Arcade scan bands, Glitch strips). It is one canvas with one animation frame, snapped to whole device pixels, and it finishes at once on resize, hide, a dead canvas, or its safety timeout. No new dependency or global CSS. The app stays inert until the shutter is gone, then the usable office group receives keyboard focus (the replay office during a replay).
- Its options are UI preferences only: one JSON value in localStorage under `appearance.titleScreen` (`src/store/titleScreen.ts`): letter bounce, shine sweep, hidden effect types, particle amount, speed, wind, burst size, layer (behind the logo, in front, or both) and click bursts. There is no backend, IPC or database change. Values are clamped, and bad or missing JSON falls back field by field.
- Under reduced motion (`prefers-reduced-motion: reduce`) the logo is still, the particles and click bursts are off, and the theme gradient stays, as in the logo and the Agentopia background (ADR-0021). Settings cannot override the system setting. START also skips the shutter and closes at once; a change to reduced motion during the shutter finishes it immediately.

## Consequences

- Easier: the product is shown once at launch, and its options need no schema or migration.
- Easier: the title screen follows a logo theme change at once.
- Harder: the options are per device and in browser storage, not in the backed-up settings; clearing the WebView data resets them.
- Harder: a hidden start never shows the title screen; the Settings preview is the way to see it then.
