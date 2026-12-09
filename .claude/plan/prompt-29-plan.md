# Prompt 29 — Moving Matched title backdrop, About tab, and integration logos

Status: complete (2026-12-09). Objective: `prompts/prompt-29.md`.

## Rulings

1. **Title backdrop stays a three-way choice:** Moving Matched Scene (new, default), Matched (still unless its existing Moving background switch is on), Gradient. The Scene option is removed.
2. **Moving Matched** is the kit's matched scene through `sceneFrame(theme, W, H, t, true, speed)`, the trailer's meaning; normal speed is 1. Reduced motion still wins.
3. **No schema version.** `appearance.titleScreen` keeps its shape; a stored legacy `"scene"` (or any unknown value) reads as Moving Matched Scene.
4. **The broad UI refresh applies to the About tab only**, per the user's later direction. History, Integrations layout, the nav rail and the other Settings tabs keep their current structure.
5. **OMP and Other tools** show a terminal icon because Lobe Icons has no fitting mark; no logo is invented. The old initial letters are gone everywhere.
6. **No commits.**

## As built

### Title screen and Settings

- `src/store/titleScreen.ts`: `TitleBackdrop` is `"moving-matched" | "matched" | "gradient"`; default `"moving-matched"`; `sceneMotion` stays false and `sceneSpeed` stays 1; `normalizePrefs` maps legacy `"scene"` and unknown values to the default. Added pure `titleSceneLayer` and `titleSceneMoving` helpers.
- `src/ui/TitleScreen.tsx`: both the mount call and the live-update effect use the helpers; reduced motion still disables the motion.
- `src/ui/logo/ThemeBackdrop.tsx`: every scene variant paints the matched scene; it animates for `moving` or the moving-matched variant. `paintScene` is no longer imported there.
- `src/ui/SettingsView.tsx`: the Backdrop control reads Moving Matched Scene / Matched / Gradient; the preview moves for Moving Matched Scene and for moving Matched; Moving background is shown only for Matched; Moving speed is shown for Moving Matched Scene and moving Matched.
- `src/store/titleScreen.test.ts`: default, restore, legacy Scene migration, unknown fallbacks, helper tests; 16 tests.

### Settings About tab

- `src/ui/SettingsView.tsx`: About is a sixth tab after Audio; General no longer shows the About card; the About panel is independent of the settings load.
- `src/ui/settings/About.tsx`: rebuilt as a modern brand-led page: a card with the animated app-icon tile (`AppIconPreview`) beside the name, version badge, one-line promise and the local-first fact; responsive Details/Updates cards (stacked at 900×600, side by side at 1440×900); a download progress bar; the exact existing update statuses, actions, retry mapping and live region; a Lobe Icons credit footer. Content is capped at `max-w-4xl`.
- `src/ui/settings/About.test.ts`: existing 11 assertions kept; added app-name/local-first/Lobe checks and progress-bar-only-while-downloading checks; 13 tests.

### Integration logos

- `src/ui/agentIcon.ts`: exported `brandLogo(id)` around the existing bundled Lobe resolver.
- New `src/ui/integrations/logos.ts`: explicit harness and product mappings; unknown ids return `undefined`.
- `src/ui/integrations/pieces.tsx`: `HarnessAvatar` now takes `harness`/`productId`/`muted`, renders the one-colour logo in the theme's contrast colour on a muted chip (dark in light mode, white in dark mode, inverted with `dark:invert`), or a terminal icon; no initial letters.
- Call sites updated in `IntegrationCard`, `MissingCard`, `ProductCatalog`.
- New `src/ui/integrations/logos.test.ts`: 24 tests for every mapped id, unknown fallbacks, SSR `<img>` markup and the terminal fallback.

### Docs and records

- New `docs/architecture/decisions/0034-title-screen-moving-matched-default.md` and its ADR index row. ADR-0029 and ADR-0033 are unchanged.
- Updated `docs/architecture/data-flow.md`, `docs/architecture/overview.md`, `docs/glossary.md`, `docs/guides/setup.md`, `docs/guides/testing.md` for the new title default, the About tab and the integration logos.
- `graphify update .` run after the code changes.
- This file records the result; the big plan and progress ledgers are untouched.

## Gates

- `npm test` — 100 files, 1071 tests, all passed (the final run includes the follow-up logo and audio tweaks).
- `npm run build` — passed; only the pre-existing chunk-size warning.
- `npx tsc --noEmit` — passed during the workstream checks and at the final type check.
- Not run: `cargo test` / `cargo clippy`. No Rust, IPC, database or schema file changed.
- `git diff --check` — clean.

## Visual checks (headless Chromium, Vite dev server, synthetic status data)

Captured and inspected at 1440×900 dark and light, 900×600 dark, and 1440×900 with reduced motion. No page or console errors in the captures.

- Title screen: the moving matched scene is the default; the still matched frame shows under reduced motion.
- Settings → Appearance → Title screen: Moving Matched Scene is selected by default and shows Moving speed; Matched shows the Moving background switch and no speed until it is on; Gradient shows neither and paints the gradient preview.
- Settings → About: the icon hero, Details, Updates, footer and both themes read correctly; the two cards stack at 900×600 and sit side by side at 1440×900.
- Integrations: named harness cards and catalog rows show their one-colour logos in the theme's contrast colour on muted chips in both themes (the follow-up); OMP and Other tools show the terminal icon. A crop of the catalog and the desktop rows was checked.
- The sheet includes an initial wide backdrop hero that was replaced during review with the compact app-icon hero; the final screenshots above are of the compact version.

## Follow-up (2026-12-09)

- **Logos follow the theme.** The Integrations logos are now the one-colour Lobe SVGs, not the brand-coloured variants: they render dark in light mode and white in dark mode (`dark:invert`) on a muted chip. `brandLogo` resolves only the plain SVG; the coloured variants stay available to the agent avatars through `agentIcon`. Tests and the setup/testing docs were updated.
- **Start music automatically moved.** The switch left the headerless card between Music and Levels and now sits at the top of the Levels card, above the music and interface volume sliders, as a standard `SwitchRow` (no longer centred). The data-flow, overview and testing docs were updated.
- Final gates after the follow-up: `npm test` 100 files / 1071 tests passed; `npm run build` passed (same chunk-size warning). Visual checks: Integrations in dark and light at 1440×900 (white/dark marks on muted chips, OMP and Other tools terminal fallback) and Settings → Audio in dark at 1440×900 and 900×600 and light at 1440×900 (switch inside Levels). No console or page errors.

## Limits

- The real Tauri window was not driven; the visual checks used the Vite UI with the repository's synthetic monitor-status stub, so no real machine data was read.
- The downloading, ready and error update states were checked by the SSR tests, not by a live update (no newer release exists and the download needs the update backend).
- The title-screen still/moving difference was confirmed by the control labels and the reduced-motion capture, not by video analysis of the parallax.
- No commit was made.
