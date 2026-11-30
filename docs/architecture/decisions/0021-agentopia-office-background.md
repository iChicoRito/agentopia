# 0021. The Agentopia background: a logo theme's gradient, particles and click sparkles, saved with the office

- Status: accepted
- Date: 2026-11-30

## Context

ADR-0018 gives every office an animated pixel-pattern background and saves it with the office as `background`, `backgroundTint` and `backgroundMotion`. The user asked (prompt-13) for an "Agentopia" background in My Office → Assets → Background: the Agentopia logo's active theme, or one they pick, with its gradient, its ambient particles across the background and the logo's click sparkles. The logo's 50 themes and its particle engine already exist in `src/ui/logo/`; only a new background kind, one saved property and a second painting path were missing.

## Decision

- **A background kind beside the patterns.** `background` = `agentopia` (`AGENTOPIA_PATTERN` in `src/office/backgrounds.ts`). It draws the theme's gradient (`paintBackground`) stretched behind the office, the theme's particle field at art-pixel resolution (one field pixel = one office art pixel, nearest-neighbour, so it costs no more than the office itself), and a sparkle burst where the user clicks the office. Under reduced motion the particles and bursts are off and the gradient stays, as in the logo.
- **The theme.** `active` (`ACTIVE_LOGO_THEME`) follows the theme picked in Settings → Logo theme, live; any logo theme id fixes it. It is saved as the new map property `backgroundTheme`, next to the three from ADR-0018, which are still written for `agentopia` so switching back to a pattern keeps its tint and speed. An unknown or missing theme is `active`, never an error.
- **The particle amount.** A slider under the theme cards sets the ambient particles from 0 (off) to 200%, 100% by default; at 0 a click still sparkles. It applies live, without rebuilding the field or gradient, and is saved as the map property `backgroundParticles` (a float). An unknown or missing amount is 100%.
- **Older and newer files.** `formatVersion` stays 1. An older app reads the unknown `background` value as the plain backdrop, as ADR-0018 already rules, and ignores `backgroundTheme`. This app reads an office saved without `backgroundTheme` as following the active theme. `readBackground` stays lenient.

## Consequences

- Easier: a saved office can carry the product look without a new asset or shader, reusing the logo themes and their particle engine.
- Harder: `Backdrop` has two painting paths (tiled pattern, gradient and particle field), each with its own textures and lifecycle; the live theme subscription must be released when the background changes or the office is destroyed.
- Harder: the particle field is redrawn and its texture uploaded per frame while an Agentopia background is shown; it runs at art-pixel resolution, not device resolution, because the Home office is always on screen.
