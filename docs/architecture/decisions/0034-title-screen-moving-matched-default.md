# 0034. The title screen opens on the moving matched scene

- Status: accepted
- Date: 2026-12-09

## Context

Since ADR-0029 the title screen's backdrop came from `appearance.titleScreen` with three options: Scene, Matched and Gradient, with Scene the default. The launch trailer's theme showcase uses the kit's moving matched scene at normal speed (`sceneFrame(theme, W, H, t, true, speed)`), and the user preferred that look for the launch screen. Scene painted the kit's own colours rather than the theme's gradient, and Matched was still unless its Moving background switch was on, so the default launch look did not match the trailer and did not follow the logo theme's colours.

## Decision

- **Three options, Moving Matched Scene by default.** `TitleBackdrop` is `"moving-matched" | "matched" | "gradient"` and `TITLE_DEFAULTS.backdrop` is `"moving-matched"`. Settings → Appearance → Title screen shows Moving Matched Scene, Matched and Gradient, in that order.
- **What each paints.** Moving Matched Scene draws the kit's matched scene through `sceneFrame(theme, W, H, t, true, speed)`, the trailer's meaning: the theme's gradient colours with parallax layers. Matched paints `paintSceneMatched` and stays still unless its Moving background switch (`sceneMotion`) is on, when it uses the same moving frame. Gradient paints only the theme gradient. `ThemeBackdrop` paints the matched scene for every scene variant now; the old Scene painting is not reachable from the title screen.
- **No schema version.** `appearance.titleScreen` keeps its shape and its other fields. `normalizePrefs` accepts the three ids; a stored legacy `"scene"` or any other unknown value reads as `TITLE_DEFAULTS.backdrop`, which is now Moving Matched Scene.
- **Defaults stay small.** `sceneMotion` stays off and `sceneSpeed` stays 1, so the only new motion is the default backdrop's own. The Settings preview follows the same rules: it moves for Moving Matched Scene, and for Matched only when its switch is on. The Moving background switch is shown for Matched only, and the moving speed control for Moving Matched Scene and moving Matched.
- **Reduced motion wins.** With Windows reduced motion enabled every backdrop is still. Moving Matched Scene still paints the matched scene, just without parallax.
- **It replaces ADR-0029's title-screen choice only.** The office `backgroundVariant` keeps `scene`, `matched` and `gradient` unchanged. This ADR supersedes only ADR-0029's title-screen part that made Scene the default and offered it as an option.
- **Two helpers keep mount and live updates equal.** `titleSceneLayer(backdrop)` gives the logo canvas layer (`false` for Gradient, `"matched"` otherwise) and `titleSceneMoving(backdrop, sceneMotion)` gives its motion. `TitleScreen.tsx` uses both in its mount effect and its live-update effect, so the first frame and a Settings change cannot disagree.

## Consequences

- Easier: the launch screen opens on the look the trailer uses, in the current logo theme's colours, with no extra setting.
- Easier: the two helpers are pure and tested, and one definition decides the layer and the motion for both effects.
- Harder: a user who saved Scene opens on a different backdrop, and Matched is now the only still matched-colours choice. A user who wants Moving Matched Scene to stop can only pick Matched or turn on Windows reduced motion.
- Unchanged: Gradient and the office background variant, the saved preference shape and its other fields.
