# Trailer

The launch trailer is a separate Remotion package in `trailer/`. The 1:35 main cut uses the full v2 track
`src/assets/bgm/agentopia-trialer-bgm-v2.mp3` (88.300 s) and keeps the end card moving for 6.700 s of silence.
`data/composition.json` sets the main cut's 2,850-frame duration. The 60 s and 15 s cuts use the v1 track with
their own music edits and beat maps. The 16:9 versions are 1920×1080 at 30 fps with H.264 video and AAC
48 kHz audio; the 9:16 edition is 1080×1920 and reuses the main cut's full track, cues and copy.
The v1 trailer (2:27) is backed up in `trailer/backups/` (ignored by git).

## Main timeline

The v2 track runs at 130 BPM. It was extended around 0:55, so bar 31 has three beats and bar 41 five; cues name
a bar and beat (`barBeat`) and the map looks the beat up, so no code counts four beats per bar.

| Segment | Window | Frames | Start anchor |
|---|---:|---:|---|
| 01 Cold Open + title | 0–280 | 280 | composition start |
| 02 Offices Alive + Agents panel | 280–612 | 332 | bar 6 |
| 03a Select Your Agents | 612–889 | 277 | bar 12 |
| 03b Activity monitoring | 889–1110 | 221 | section `build` (bar 17); the builder card covers bar 20 |
| 04a Builder Part A | 1110–1498 | 388 | bar 21 |
| 04b Integrations | 1498–1705 | 207 | bar 28 |
| 06 Theme title card + showcase | 1705–2149 | 444 | section `drop-lead-in` (bar 32, the music change) |
| 06 "50+ more themes" grid | 2149–2273 | 124 | bar 40; the label lands on `final-hit` (2204) |
| 07b Office expansion | 2273–2440 | 167 | section `outro` (bar 42) |
| Recap flicker | 2440–2523 | 83 | bar 45 |
| 08 End Card | 2523–2850 | 327 | bar 46 beat 3. The soundtrack ends at frame 2649 |

- **Heartbeat:** the whole frame pops from its centre on every beat and eases back within 7 frames, by up to 3%.
  The size follows how hard the beat hits: `npm run audio` measures each main beat's 30–150 Hz energy
  (`scripts/audio/edit.py`, `beat_strength`) into `data/beat-strength.main.json`, and `src/effects/heartbeat.ts`
  squares it, so the quiet intro, the lead-in at the music change and the ring-out barely move. The Office
  Builder (04a) keeps a third of the pulse (`BUILDER_PULSE` in `src/Trailer.tsx`). The golden end-card accent
  (frame 2606) adds its own fixed two-pulse heartbeat (`src/scenes/08/plan.ts`): 1.05 → 1 over 7 frames, then
  1.03 → 1 seven frames later, because the measured strength there is only 0.54.
- **01:** `agentopia` is typed one key per beat; after Enter on bar 3 beat 4 the app prints its real startup log
  (`lib.rs`, `monitor/runtime.rs`, the Claude and Codex adapters), one line per beat, left-aligned and wrapped like
  a shell. On `logo-slam` (224) the Corporate HQ title screen lands: wordmark, the "YOUR AI AGENT OFFICE" subtitle
  between the g and the p (`kit/KitSubtitle.tsx`, from the logo kit's `'sub'` mode) and START, each with a big
  particle burst. The Corporate HQ stinger transitions into Offices Alive.
- **02** shows three working offices, two bars each. The Agents panel slides in around 0:10. Rows appear as
  leads and helpers arrive, with small model logos, nested sub-agents and status chips driven by the office simulation.
- **03a:** the "Character Select" layout without a VS: models scroll in the left carousel and robot sub-agents in
  the right one, one card per beat; the centre shows the picked model with its crew and their tasks (task names
  follow the app's robot rules) and the golden START, pressed on bar 16 beat 3.
- **03b** shows Activity beside Server Ops. File reads, commands, replies and helper completions share the
  cast's beat cues. The Office Builder title card follows on Agent Command Center's animated background.
- **04a** zooms out to a wall of editor screens while the hero builds. **04b** replaces the montage with Integrations
  around 0:50. Four harness cards pop in with their logos and Follow switches, then the page scrolls through the
  desktop apps and additional tools. The product cards mark Command Code Desktop as presence only.
- **06** opens with "CHOOSE YOUR THEMES" for bar 32. The 15-theme sequence starts on bar 33 and leaves the visuals
  clear of captions. Every title room, the card and all 65 grid tiles use the kit's moving matched backdrop: the
  moving scene in that theme's own gradient colours at normal speed. A wall of all 65 themes fills the frame and
  blurs slightly when "50+ more themes" lands in the centre; its first tile is painted at the handoff frame, so the
  zoom-out continues the last showcase theme's background instead of jumping.
- **07b** opens on Research Library. Eight offices pop into a spaced isometric grid with pixel particles as the
  camera accelerates outward. The top and bottom spaces reuse Corner Cafe and Garage Startup. Each office shows its
  own floor. The moving background changes pattern on each arrival.
- **Taglines (07) and "Works with …" were removed.** The recap flashes one trailer moment per half-beat, each
  scene mounted live so it keeps its own particles. The end card starts at 1:24 and flips through the theme
  order; from 1:25.5 (`frameOfTime(85.5)`, frame 2565) the flip steps: the last nine themes hold 3–8 frames
  each (41 frames, 1.37 s) so they visibly linger. Every flip frame paints the showcase's moving matched
  backdrop (`SHOWCASE_BACKDROP`), so the outro and the theme showcase share one backdrop. It lands on golden
  at `end-accent` (frame 2606) with a white flash (0.9, 5 frames) and the two-pulse heartbeat, the
  **DOWNLOAD NOW** button and a smaller trademark line. The button and moving
  background continue to 1:35 after the music ends.

## Social cuts

- **Cut60 (1,800 f):** 01 bar 5, 02 bar 7, 03a bar 10, 03b bar 13, 04 bar 17, 04b bar 21, 06 bar 28,
  08 bar 34.
- **Cut15 (450 f):** 01 bar 61, 03a bar 62 (twelve destination beats), 04 bar 65, 04b bar 66,
  08 bar 67.

Both cuts carry the model lineup with robots, the Office Builder interaction, two or three new
offices and the full end card. There is no static `SeatedOffice` fallback.

## Vertical (9:16) cut

The vertical edition reuses the main cut's 2,850 frames, music, SFX, cue map, scene order and
copy, but every scene is rebuilt for portrait. It is a native re-composition, not a letterbox:
office scenes stack the office over the Agents/Activity sheet, the builder gets a 540×620 screen,
Integrations becomes a vertical page, and the theme rooms and end card are vertical.

- **Compositions:** `Vertical` 1080×1920, `Vertical720` 720×1280 and `VerticalPreview` 540×960,
  all 30 fps and 2,850 frames. Only `Vertical` is the export; the other two are responsive proofs
  at 720p and at the 1:1 design resolution.
- **Design canvas:** `src/vertical/design.ts`: 540×960 at 2× output, with key titles/panels/CTA
  inside `SAFE = {left: 24, right: 516, top: 60, bottom: 800}`. `VerticalStage` reads
  `useVideoConfig()` once and scales the whole layer; scenes draw only in design px.
- **Scenes:** `src/vertical/scenes/`: V01 cold open, V02 offices, V03a roster, V03b activity,
  V04a builder, V04b integrations, V06 theme showcase, V07b finale, V08 end card. `manifest.ts`
  is the Node-safe list used by tests; `index.ts` maps the ids to components. The theme grid is
  a separate overlay (`V06-ThemeGrid.tsx`).
- **Timeline:** `src/cuts/main.ts` is the one source of truth. `mainSegments` is continuous
  0..2850 for the vertical cut; `trailerSegments` keeps the 16:9 cut's 06/07b overlay trims.
  Both resolve the same `mainSceneStarts`, recap picks and themed transitions.
- **Shared code:** the office camera helpers take an optional `design`; `OfficeStage`/`OfficeShot`
  take optional `width`/`height`; `CRT` and `DrumLayer` take an optional size; `PixelWipe` takes a
  wipe grid; `Terminal` takes a portrait box. Defaults are the 960×540 landscape values.
- **Office framing:** scenes 02 and 03b use `fitCamera(..., 1)` for a 540-wide viewport so the whole
  room, back walls included, stays visible. The landscape punch-ins and 03b's zoom-2 glide are not
  used in portrait: they cropped office content at the viewport edges.
- **Audio:** exactly the main WAV and main SFX schedule, no new mix.

```bash
npm run storyboard:vertical   # 16 review stills + 720p/540p proofs in storyboard/vertical-stills/
npm run render:vertical       # renders/agentopia-trailer-v3-vertical-1080x1920.mp4
npm run verify:vertical       # ffprobe geometry/frame count, marker and music checks
```

The final render is 1080×1920, H.264 yuv420p, AAC 48 kHz stereo, 2,850 frames (95.0 s). The
720×1280 composition uses fractional output scaling and is a responsive proof only; the final
uses exact 2× design pixels. Review stills are `storyboard/vertical-stills/`.

## Folder map

```text
trailer/
  package.json, tsconfig.json, remotion.config.ts
  src/index.ts, Root.tsx, Trailer.tsx     compositions and the scene timeline
  src/cuts/main.ts                        the main timeline shared by 16:9 and 9:16
  src/timing/                             beat maps, cueFrame, beat-marker overlay
  src/effects/                            shared effects and the bitmap PixelText
  src/office/                             isometric office composer
  src/scenes/                             scenes and the pixel-art concept interfaces
  src/vertical/                           9:16 design, stage, overlays and portrait scenes
  data/                                   beatmap.*.json and hits.*.json/md
  scripts/                                asset staging, audio preparation and stills
  public/app/                             generated copies of the app assets (ignored)
  public/audio/                           decoded music and music edits (ignored)
  storyboard/                             storyboard.md, stills/, vertical-stills/, missing-materials.md
  renders/                                generated exports (ignored)
  backups/                                the v1 trailer source zip and render (ignored)
```

## Prerequisites

- Node.js 24.
- `ffmpeg` and `ffprobe` 8.1.1 on `PATH` (audio decode, music edits and export checks).
- Python 3 with `numpy`, `scipy` and `soundfile` for `npm run audio`; `Pillow` if a fresh
  `npm run assets` has to run `tools/pixel-art/export-library.py`.
- The first `npm run studio` lets Remotion download its own Chrome Headless Shell. No global
  install is needed.

## Prepare the assets

```bash
cd trailer
npm install          # once per checkout
npm run prepare:media
```

`npm run assets` copies the selected app files into `public/app/` (the office map and tileset, the
sprite atlases, the character sheet metadata, and the split character frames) and `npm run audio`
decodes the music into `public/audio/`. Both directories are generated and git-ignored. Run
`npm run prepare:media` again after `npm run art` changes the app art.

## Studio and renders

```bash
npm run studio       # Remotion Studio with the Main, Cut60, Cut15, Vertical and LogoSheet compositions
npm run still -- Main renders/still.png --frame=2439
npm run still -- Vertical renders/vertical.png --frame=2439
npm run storyboard   # writes storyboard/stills/ST-*.png
npm run storyboard:vertical   # writes storyboard/vertical-stills/
npm run preview      # Main with the corner beat marker
npm run render:main  # renders/agentopia-main.mp4
npm run render:60    # renders/agentopia-60.mp4
npm run render:15    # renders/agentopia-15.mp4
npm run render:vertical   # renders/agentopia-trailer-v3-vertical-1080x1920.mp4
npm run verify       # typecheck plus the export verification
npm run verify:vertical   # 1080x1920 geometry, frame count, marker and music checks
```

Render the preview with the beat marker first, review it against the audio, then render the final
without the marker. A final render must contain no `PLACEHOLDER:` card.

## Gate 2

Before any final render, present the prompt-22 Phase 10 materials: the ten office screenshots and
descriptions (`trailer/offices/`), the roster and character designs,
the updated storyboard stills, the updated hit map (`data/hits.md`) and the beat-marker preview
(`npm run preview`). The materials are indexed in `trailer/storyboard/gate-2.md`. Finals and both
social cuts wait for the user's approval; after approval run `npm run verify`.

## Timing

`src/timing` loads the measured maps in `data/` and exposes `getBeatMap`, `cueFrame` and named hits.
Every visual cue is a `CueRef` (`bar`, `barBeat`, `beat`, `halfBeat`, `hit`, `section` or `start`) resolved by
`cueFrame`; do not type frame numbers into scene code. `eventFrame = round(seconds × 30)` from the
measured audio, never a fixed frames-per-beat count. Walking in scenes 02 and 03b uses one tile step
per half-beat and arrives on a beat. The maps are regenerated by the scripts in `scripts/audio/`;
retiming the track means re-running the analysis and updating the cue tables, not shifting scenes.

## Footage

The Agents, Activity and Integrations scenes use animated pixel-art concept interfaces built for the trailer.
The trailer uses the app's office maps, sprites, terms and activity rules to show the features.
`scripts/check-final.mjs` refuses a final export while the end card contains placeholder copy or a render script
enables the beat marker.

## Scene 04a: the stylised Office Builder

By the user's direction (2026-12-06), Part A is a stylised Office Builder in the trailer's pixel-art
style, not the app's GUI and not a recording. This replaces prompt 22's authentic-footage rule for
Part A only. One builder screen (office canvas on the left, a six-tab asset panel on the right)
builds Garage Startup: a cursor clicks a tab, picks an asset and places it, and every placement lands
on a half-beat. Floors fill along a drag; walls and pieces fall into their cells and bounce. The
camera then eases out, without a cut, to a 3×3 wall of builder screens, each building another
trailer office. In the main trailer (prompt-23) the zoom-out starts while the hero is still placing furniture,
so the wall's tiles show while it builds. Every tile, piece, room and background comes from the app's own assets
and maps.

- `src/scenes/04a/plan.ts`: the pure schedule (steps on half-beats, cursor stops, the carried piece,
  the build bar).
- `src/scenes/04a/script.ts`: each cut's beats, the order of the wall and the camera.
- `src/scenes/04a/BuilderScreen.tsx` draws one screen; `src/scenes/04a-OfficeBuilder.tsx` draws the wall.
- `src/scenes/04a-OfficeBuilder.test.ts`: every office is fully built, each step lands on its slot after
  its tab, the cursor reaches each click, the camera lands on bar 40, and `CUES_04A` matches the
  hero's steps.

Main cut: Floor tab bar 21 beat 2, Walls bar 22, Furniture bar 22 beat 3 and a half, Decor bar 25 beat 1 and a half,
Rooms bar 26 beat 2 and a half, Theme bar 27 beat 1 and a half. The zoom starts on bar 23 beat 3 and reaches the
wall on bar 25. All offices are built by bar 27 beat 4. To retime, change
`script.ts`, then `CUES_04A` and the hit list.

## Storyboard

`storyboard/storyboard.md` is the written storyboard: one row per musical section with the exact
on-screen text, the visual and the still ID. `src/scenes/storyboard.ts` lists the stills and the cue
each one uses; `npm run storyboard` renders each list entry as a Main frame and writes it to
`storyboard/stills/<id>.png`. Regenerate the stills after a scene or cue change.
`storyboard/vertical.md` documents the 9:16 layouts and the review frames; `npm run storyboard:vertical`
writes them to `storyboard/vertical-stills/`.

## Determinism and pixel rules

- No `requestAnimationFrame`, `Date.now`, `performance.now`, timers, CSS animations or unseeded
  `Math.random` in `trailer/src`. Every visual is a pure function of `useCurrentFrame()`.
- Full-screen artwork uses a 960×540 layer scaled ×2; the 9:16 cut uses its 540×960 layer scaled ×2
  through `VerticalStage`. Raster positions snap to whole pixels and camera moves interpolate zoom.
  Canvas smoothing is off. The theme gallery applies a slight blur behind its centred label.
- The theme showcase's backdrop is `SHOWCASE_BACKDROP` (`moving-matched`, speed 1), not a per-theme exception:
  `titlePainter` derives the palette from the theme's own gradient, so every theme shows its own matched scene.
  The grid's first tile uses the same layer, painted at `showcaseHandoffFrame()`, the frame the blitz would have
  painted next; keep that derivation (do not type 444 into the scene).
- The office composer reads the same map and sprite JSON as the app and uses the app's own frame
  durations, so the characters look like the app.

## Checks before a render

1. `npm run typecheck`.
2. `node --test src/scenes/cues.test.ts src/effects/cues.test.ts src/scenes/04a-OfficeBuilder.test.ts src/vertical/vertical.test.ts` (cue tables, storyboard stills, scene boundaries, the builder schedule, the vertical timeline/safe areas).
3. `node --experimental-strip-types scripts/check-cues.mjs` (65 theme slots, segment windows, end-card cues).
4. `node --experimental-strip-types scripts/audio/hits.ts --check` (hit list is current).
5. Render the storyboard stills (and `npm run storyboard:vertical`) and review each one.
6. Render the same frames twice at different concurrency and compare hashes.
7. Run the beat-marker preview; every cut matches the map within one frame.
8. `npm run check:final` (no end-card placeholders, marker off).
9. `ffprobe` each export: H.264, yuv420p, 1920×1080 (1080×1920 for the vertical cut), 30/1, the expected frame count and AAC 48 kHz; `npm run verify:vertical` for the vertical file.

## Licensing and trademarks

Remotion's free license applies (the user confirmed eligibility). The LobeHub icon package is MIT;
each brand logo remains the trademark of its owner. The end card carries "All product names and
logos are trademarks of their respective owners." Models are shown as compatible tools, never as
partners or sponsors.

## Troubleshooting

- **`remotion: command not found`**: run the scripts from `trailer/`, not the repository root.
- **A still is black or missing the office**: run `npm run assets`; the composer reads
  `public/app/`, not `src/assets/`.
- **A scene throws a missing-cue error**: it is resolving a Main cue against Cut60/Cut15. The
  short-cut branches in scenes 02/03b/04 render a reduced seated office instead.
- **The vertical cut shows `PLACEHOLDER: vertical …`**: register the scene in
  `src/vertical/scenes/index.ts`; the manifest already lists the id.
- **Vertical stills look soft at 720×1280**: that composition is a responsive proof at 1.33×;
  the final 1080×1920 uses exact 2× design pixels.
- **Slow renders**: render at `--concurrency=2` and use the preview props; full exports one at a
  time.
