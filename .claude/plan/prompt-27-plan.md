# Prompt 27 — application audio and trailer/theme updates

Status: Phase 1 exploration complete (four read-only reports). This plan is the Phase 2
consolidation and the approval gate for implementation. `agentic-office-plan.md` and
`agentic-office-progress.md` stay untouched.

Objective: `prompts/prompt-27.md`.

## Rulings on the open questions

1. **"Not active"** = the window is hidden to the tray, minimized, or unfocused. **"Closed"**
   = the window's X hides it to the tray (ADR-0008) while the process lives; audio stops then
   and resumes only when the window is shown and focused again. A full Quit ends the process.
2. **Pause, not stop.** Music pauses at its current position and resumes there. A manual pause
   survives losing and regaining focus. Interface and agent-event sounds are gated too, because
   the goal says audio plays only while the app is focused.
3. **Focus signal is the DOM** (`window.focus` / `window.blur`), with `document.hidden` and the
   existing `app://visible` event. No Rust change and no new IPC event. Initial state comes from
   `document.hasFocus()`; if the gate starts closed while the window is really focused, the first
   pointerdown/keydown re-checks and opens it, so the title track still starts. A brief pause
   while dragging the native title bar is accepted and documented.
4. **The activity gate lives in `src/sound/activity.ts`** (existing folder, no new folder).
5. **Halloween** uses the supplied `Agentopia Office_ Halloween (Xylophone Mix).mp3`, encoded with
   the pipeline's exact ffmpeg command to `src/assets/bgm/halloween.ogg` (Ogg Opus 96 kbps VBR,
   the same as every other track). The full source folder
   (`C:\Users\marka\Downloads\Music Themes`) is not present on this machine, so the whole build is
   not run; the manifest entry is added in generated form and `tools/audio/build.ts` still loses
   its Halloween exemption for future full builds. Counts become 51 BGM files, 56 tracks, 50 theme
   tracks. The MP3 is not committed. Licence provenance is the owner's supplied file; no new
   licence file is added.
6. **Outro white flash:** white, peak opacity 0.9, about 5 frames (≈167 ms), starting on the
   golden accent (frame 2606), main cut only. It also covers the one hard `noir → golden` switch.
7. **Outro heartbeat:** a two-pulse "lub-dub" scale on the same accent: 1.05 → 1 over ~7 frames,
   then a smaller ~1.03 → 1 pulse starting ~7 frames later, applied to the end card's root and
   clipped by it. Main cut only; the global beat heartbeat stays unchanged.
8. **The outro slowdown** starts at 1:25.5 (`frameOfTime(85.5)`, frame 2565) and steps: the last nine
   themes hold 3, 3, 3, 4, 4, 5, 5, 6 and 8 frames (41 frames, 1.37 s) into the golden accent at 2606.
   The jump at 1:25.5 is the deliberate skip that buys the linger time. This replaced the original
   continuous quad ease from 1:26 (frame 2580) after the owner reviewed the first v2 render; the
   wording is updated to match. The flip frames also paint with `SHOWCASE_BACKDROP` (moving-matched),
   so the outro and the theme showcase share one backdrop; the static title composition and the
   montage are unchanged. Cue tables and scene lengths do not change.
9. **Moving Matched** is the kit's own `moving-matched` layer: the moving scene in the theme's own
   gradient palette, at speed 1. Apply it to the 15-theme showcase, the "CHOOSE YOUR THEMES" card,
   and all 65 grid tiles; phase-align the grid's first tile (the last showcase theme) to the
   handoff frame so the cut does not jump. No scale-2 polish. All showcase themes use it, including
   the six that were static before; the known visual change is accepted.
10. **No commits.** Only the files listed below change. `agentic-office-plan.md` and
    `agentic-office-progress.md` are not edited this run.

## Workstreams

### W1 — application audio lifecycle (wave B)

- New `src/sound/activity.ts`: `audioIsActive()` / `setAudioActive()`; active by default when there
  is no DOM, so Node/Vitest and the silent website build are unaffected.
- `src/App.tsx`: one effect computes `visible && !document.hidden && focused` from the existing
  visibility state plus `window.focus`/`blur` and `visibilitychange`; calls the gate and
  `useMusic.getState().setSuspended(!active)`. First pointerdown/keydown re-checks focus if the gate
  started closed.
- `src/music/player.ts`: `setSuspended(true)` remembers play intent, pauses the element, cancels
  fades and keeps position; `setSuspended(false)` resumes only if that intent was true. `start()`
  and `play()` make no sound while suspended, so a background theme change or autoplay cannot
  restart audio.
- `src/sound/play.ts`: return early while inactive, before creating or playing an element.
- Tests: extend `src/music/player.test.ts` (suspend/resume, manual pause survives, no element
  created, stop-fade in flight, idempotence) and `src/sound/play.test.ts` (no element while
  inactive).
- Docs: new `docs/architecture/decisions/0031-audio-follows-window-activity.md` plus its row in
  `docs/architecture/decisions/README.md`; `docs/architecture/data-flow.md` (lines 57, 59, 60, 62);
  `docs/architecture/overview.md` (lines 21, 23, 24); `docs/api/README.md` `app://visible` row;
  `docs/glossary.md` UI sounds and Music entries; `docs/guides/testing.md` manual audio checks.
- No Rust changes. The cargo gates still run at the end.

### W2 — Halloween soundtrack (wave A)

- Encode the supplied MP3 directly with the same ffmpeg flags as the build (the source folder is
  absent here), writing `src/assets/bgm/halloween.ogg`.
- `tools/audio/build.ts`: remove the Halloween exemption (constant, skip, missing-theme exception,
  ignored log, docstring), so Halloween is planned and encoded like every other classic theme on a
  machine that has the full source folder.
- Update `src/assets/bgm/manifest.ts` in generated form, inserting `halloween` at its
  `THEME_GROUPS.classic` position; keep every other entry untouched. Do not regenerate the other
  Ogg files.
- Tests: `tools/audio/build.test.ts`, `tools/audio/manifest.test.ts`, and `src/music/player.test.ts`
  (55 → 56 tracks, 49/50 → 50 themes, `trackById("halloween")`, `themeTrack`, `titleTrackId`,
  `playTheme`; the fallback assertions go).
- Docs: `tools/audio/README.md`, `docs/architecture/overview.md` line 24,
  `docs/architecture/data-flow.md` line 62, `docs/guides/setup.md` line 29,
  `docs/guides/testing.md` line 9, `README.md` line 49, `website/src/sections/Themes.tsx` line 59,
  the `src/ui/settings/TrackLibrary.tsx` comment, and the `player.ts` comments that mention the
  Halloween fallback.
- Verification: `npm test`, `npm run build`, and the audio build itself. No commit.

### W3 — trailer outro and the stepped slowdown (wave A)

- `trailer/src/scenes/EndCard.tsx`: white flash at the golden accent (ruling 6); two-pulse heartbeat
  on the accent (ruling 7), main cut only; the pressed schedule that steps from 1:25.5 (ruling 8).
  No cue, segment or beat-map changes; keep the 1:25.5 start derived with `frameOfTime`, not typed.
- `trailer/src/scenes/08/plan.ts`: the pure flip schedule (`SLOW_HOLDS`) and pulse helpers.
- New `trailer/src/scenes/EndCard.test.ts` for the schedule (start frame, hold lengths, last index,
  monotone) and the pulse windows.
- Docs: `docs/guides/trailer.md` end-card and heartbeat sections;
  `trailer/storyboard/storyboard.md` end-card rows; the `ST-13c` settled golden still in
  `trailer/src/scenes/storyboard.ts` (keep the accent still as the flash reference).
- Verification: `npm run typecheck`, the trailer `node --test` files, `scripts/check-cues.mjs`,
  `hits.ts --check`, and representative stills (2565, 2606/2607, 2618). If the local media assets
  are not prepared and stills cannot render, say so instead of claiming a visual check.

### W4 — "Choose your themes" Moving Matched background (wave B)

- `trailer/src/kit/titleComposition.ts`: `SHOWCASE_BACKDROP = "moving-matched"` and an optional
  layer argument on `titlePainter` (default stays `titleLayer(theme)`).
- `trailer/src/scenes/ThemeBlitz.tsx`, `trailer/src/scenes/ThemeGrid.tsx`: paint with the showcase
  backdrop; phase-align the grid handoff tile; no scale-2 polish.
- `trailer/src/scenes/shared/AnnounceStinger.tsx`: the "CHOOSE YOUR THEMES" card moves from
  `moving` to `moving-matched` (same rainbow theme, same dim).
- New `trailer/src/kit/titleComposition.test.ts`: the backdrop constant, per-theme derived colours,
  and the handoff frame. Leave the cold open, the end card and `ThemeStage` untouched.
- Docs: `docs/guides/trailer.md` scene 06 and the determinism/pixel rules;
  `trailer/storyboard/storyboard.md` rows 21–22.
- Verification: `npm run typecheck`, the trailer tests, `scripts/check-cues.mjs`, representative
  stills for the card, the blitz and the grid handoff if assets allow.

## Sequencing and file ownership

- Wave A: W2 (app audio pipeline/assets) and W3 (trailer end card) run in parallel; their files do
  not overlap.
- Wave B: W4 (trailer showcase) and W1 (app audio gate) run in parallel. W1 waits for W2 because
  both touch `src/music/player.test.ts`; W4 waits for W3 because both touch
  `docs/guides/trailer.md` and `trailer/storyboard/storyboard.md`.
- One owner per file. Shared docs are edited only by the worker that owns them in that wave.

## Gates before "done"

- `npm test`
- `npm run build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- `cd trailer && npm run typecheck` and the trailer `node --test` suite
- Representative stills for the changed trailer moments (record what was and was not rendered)

The orchestrator reviews the full diff first, then runs the gates. No commits unless asked.

## Result (2026-12-08)

All four workstreams implemented and reviewed. Gate results:

- `npm test` — 95 files, 985 tests passed.
- `npm run build` — passed; `dist/assets/halloween-*.ogg` present (2,547.37 kB); only the pre-existing chunk-size warning.
- `cargo test --manifest-path src-tauri/Cargo.toml` — 499 + 7 + 2 passed, 10 ignored, 0 failed.
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` — passed.
- `cd trailer && npm run typecheck` — passed.
- Trailer `node --test` (blitz, title composition, cues, scene cues, Office Builder, EndCard) — 19 passed; `check-cues.mjs` and `hits.ts --check` passed.
- Representative stills rendered and checked: `still-end-2580/2606/2607/2618.png`, `w4/card-1733.png`, `w4/blitz-1935.png`, `w4/handoff-2147..2150.png`, plus `w4/exact-2564..2568.png` from the final stepped export. The golden card, the showcase card, a blitz theme, the grid handoff and the stepped holds look correct.

Deviations and limits:

- The outro slowdown was revised after the first v2 render: the owner chose the stepped option, so the
  flip now steps from 1:25.5 (front-halves at 3, 3, 3, 4, 4, 5, 5, 6, 8 frames) instead of the quad
  ease from 1:26. The main cut was re-rendered (`agentopia-main.mp4`, 2,850 frames, 95.019 s) and the
  stepped holds were checked in the export: frames 2565–2567 hold one theme (mean luma difference
  0.29–1.69) and frame 2568 switches (10.36). The flip frames then moved to `SHOWCASE_BACKDROP`; the
  final export is `trailer/renders/agentopia-trailer-v3.mp4` (107,932,944 bytes; the v2 name was
  renamed in place, no re-render). The website copy and poster were rebuilt from v3
  (`website/public/trailer.mp4` 22,333,129 bytes, poster 44,662 bytes).

- The full masters folder is absent, so `npm run audio` was not run. `halloween.ogg` was encoded with the pipeline's exact ffmpeg command, and `manifest.ts` was inserted in generator order; a generator simulation returned MATCH.
- `trailer/storyboard/stills/` was not regenerated (`npm run storyboard` not run); the new `ST-13c` entry is defined but has no still yet.
- No full trailer render, no `npm run verify`/`check:final` (they need `renders/agentopia-main.mp4`), and no running-app audio checks (headless session).
- `graphify update .` was run after the code changes, so `graphify-out/` is refreshed.
- Three `prompts/orca-paste-*.png` files were moved to `prompts/screenshot/` by someone outside this run; they were left as found.

