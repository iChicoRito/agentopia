# 0025. The logo theme colours the whole app through one set of CSS tokens

- Status: accepted
- Date: 2026-12-01

## Context

The logo theme already changes the sidebar wordmark, its particles and the app icon (ADR-0021, ADR-0023), but the app's colours stayed the neutral REUI tokens. The user wants the chosen logo theme to colour the whole interface, while keeping the neutral look for the default Golden theme and giving every themed palette readable contrast.

## Decision

- A logo theme now also gives a palette to the app, built only from that theme's letter colours (`src/ui/theme/palette.ts`). The strongest chromatic colour is the brand hue; the most different strong colour is the secondary accent hue. Surfaces get a light tint, and the strong colours go on brand, primary, ring and active states.
- One set of 18 CSS custom properties carries the palette: background, foreground, card, primary, secondary, muted, accent, brand, surface-raised, border, input and ring, each with its foreground. `useAppTheme` writes them on `document.documentElement` before paint. `index.css` maps `--color-*` to these variables, so every token-based component follows without its own code.
- The default Golden theme keeps the exact neutral REUI tokens, so the default look does not change. Monochrome Noir also stays neutral.
- Settings → Appearance has a "Use logo theme for app colors" switch, on by default and kept in localStorage as `appearance.logoThemeApp` (only `"false"` means off). Off removes the inline variables, so the base tokens in `index.css` apply. The logo and app icon still use the chosen theme.
- The light and dark palettes are chosen by the existing light/dark mode. Every themed palette meets AA contrast for text and 3:1 for ring and input.

## Consequences

- Easier: one place changes every component's colour, and a theme change applies at once with no reload or backend change.
- Easier: adding a logo theme also gives a matching app palette, because the palette is derived from the theme's own colours.
- Harder: the derived colours are generated, not hand-checked per theme, so a new logo theme's contrast must still pass the palette tests.
- The unchanged default keeps its pre-existing 4.34:1 muted hint, because the default tokens stay exactly as they were.
