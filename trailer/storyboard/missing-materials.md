# Missing materials

Everything below is needed for the final export. The trailer builds and reviews without it, but
`scripts/check-final.mjs` refuses a final export until the required recordings exist.

## 1. Recordings

| Setting | Value |
|---|---|
| Resolution | 1920×1080 |
| Frame rate | 30 fps |
| Windows display scaling | 100% |
| Format | MP4, H.264, high quality |
| Audio | not needed (trailer audio is separate) |

Create `trailer/public/media/recordings/` if it does not exist.

| File | Used by | Required |
|---|---|---|
| `S03B-01-agents-panel.mp4` | 03b, `03b-ui-agents` f1290 | yes |
| `S03B-02-activity-feed.mp4` | 03b, `03b-ui-activity` f1345 | yes |
| `S03B-03-history.mp4` | 03b, `03b-ui-history` f1401 | yes |
| `S03B-04-agent-details.mp4` | optional agents-bar detail | no |

The 03b UI recordings show the real app UI from the Vite server with the IPC stub and synthetic
demo agents, captured at 1920×1080/30 with the app's cursor art. This is disclosed at Gate 2
because it is Chromium, not the installed WebView2 window. Never record personal folders, prompts,
file contents or tokens.

## 2. End card

The end card shows the golden wordmark and background, the "Works with Claude, Codex, Gemini,
DeepSeek and more" line, the app's golden START button, the release line `December 6 2026` and the
trademark notice. It has no download link, no model-logo row, no subtitle and no placeholder copy.
`check-final.mjs` re-checks that the old placeholder strings are absent.

## 3. Unverified claims to avoid

- **Gemini CLI** is implemented from source and synthetic fixtures; it has not been verified live.
  The trailer may say "Works with Gemini", not "verified live" or any stronger claim.
- **OMP** has no LobeHub logo in `@lobehub/icons-static-svg` 1.106.0. Do not invent one.
- **Pi** has a `pi.svg` in the package, but its identity as the Pi coding agent is unverified.
  Prefer no logo unless the user confirms.
- Extra brands (OpenCode, Antigravity, Command Code, Hermes) are real app-supported tools, but the
  approved on-screen line-up is Claude, Codex, Gemini, DeepSeek, "+ more". Do not add a brand the
  user has not approved.

## 4. Human listening pass

The timing lane's measurement is complete. These still need a listener before the pre-render review;
none of these candidates currently drives a visual effect.

- **Six kick candidates** (Main frames 2027, 298, 1641, 519, 4439, 965).
- **Six snare candidates** (frames 4188, 4215, 173, 2858, 1501, 148).
- **Six crash candidates** (frames 127, 3741, 3769, 3727, 1474, 1456).
- **Tagline character**: 124.230, 124.690 and 125.615 s measure as sustained highs; confirm the
  tagline pops.
- **SFX onset**: `tick.wav` has 6-7 ms of leading silence and `complete.wav` 9-13 ms; trim if late.

## 5. Decisions still open

- approve the storyboard wording;
- confirm the recording settings above, or send the actual capture settings;
- confirm that a missing recording may be replaced by an approved alternate shot.

## 6. Not missing

- Beat maps, hit lists, SFX, music edits: the timing lane.
- Pixel logos, theme stages, character select, theme blitz, end card art: the art lane.
- Office art, office composer, scenes 02/03b/04, storyboard copy: the office/UI lane.
- Remotion scaffold, effects, render pipeline: the Remotion lane.
