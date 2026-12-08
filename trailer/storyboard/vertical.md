# Agentopia vertical trailer — storyboard (9:16, 2,850 frames / 1:35)

Same main cut as the 16:9 trailer: `src/assets/bgm/agentopia-trialer-bgm-v2.mp3` (88.300 s), the
measured 130 BPM map `data/beatmap.main.json`, 30 fps, 2,850 frames (95.0 s). The vertical edition
reuses every cue, the music, the SFX, the scene order and the exact app copy. Only the layout
changes: every scene is authored on a 540×960 design canvas
(`src/vertical/design.ts`) and `VerticalStage` scales that layer to 1080×1920.

Design rules: key titles, sheets and the CTA sit inside `SAFE = {x 24..516, y 60..800}`; full-bleed
art may extend to the frame edges. The trademark line may sit at y 855/881. The office scenes use
`fitCamera(..., 1)` so the whole room, back walls included, stays inside the portrait viewport; the
landscape punch-ins and the 03b zoom-2 glide are intentionally removed because they cropped office
content. The 720×1280 and 540×960 compositions are responsive proofs; only `Vertical` is exported.

Stills: `storyboard/vertical-stills/vertical-NNNN.png`, rendered from the `Vertical` composition
(`npm run storyboard:vertical`). `vertical720-2618.png` and `vertical-preview-2618.png` are the same
frame at 720×1280 and 540×960.

## Scene table

| Segment | Frames | Scene | Vertical layout | On-screen text (exact) | Still |
|---|---|---:|---|---|---|
| 01 Cold Open | 0–279 | 01 | Portrait terminal 360×400 at (90,280), CRT opens to 960, a 1→1.5 push lands the terminal on the full width at slam. Corporate HQ title screen is full-bleed vertical: wordmark scale 2 at (20,250), subtitle scale 3, START scale 2 at (270,620) | `agentopia`, startup log, TERMINAL, Agentopia, YOUR AI AGENT OFFICE, START | ST-V01 (f150), ST-V01b (f224) |
| 02 Offices Alive | 280–611 | 02 | Full-bleed office pattern; `OfficeShot` 540×440 at y=40 with a fit camera (the whole room, walls included, no punch-in crop); `PortraitAgentsPanel` 540×300 at y=490 (5 rows), sliding up on beat 6.2 | Agents, Watching, agent names, harnesses and statuses | ST-V02 (f320), ST-V02b (f400) |
| 03a Select Your Agents | 612–888 | 03a | Title at y=18; 5 model cards 92×72 at pitch 100, centred x=24..516; selected model scale 5 with feet (270,430), name at 450; crew robots at x=110/270/430, feet 600; START scale 2 at (270,730) | SELECT YOUR AGENTS, P1, model names, robot task names, START | ST-V03 (f700) |
| 03b Agents at Work | 889–1109 | 03b | Full-bleed office pattern; `OfficeShot` 540×420 at y=30 with a fit camera (whole room, no crop); `PortraitActivityPanel` 540×330 at y=460 (5 rows), sliding up on beat 17.2; pings clipped to the office viewport | Activity, Reading files, Running commands, Reply finished, Helper finished, Ended | ST-V04 (f950) |
| 04a Builder Part A | 1110–1497 | 04 | Portrait builder screen 540×620 at y=170: 540×400 office canvas over a 540×180 six-tab/six-tile panel. Before the zoom only the hero screen renders; from the zoom start the 3×3 wall fades in and the camera eases to 1/3 | office names, tab names, BUILD/DONE | ST-V05 (f1200), ST-V05b (f1400) |
| 04b Integrations | 1498–1704 | 04b | Full-bleed circuit; 540×750 page at y=50. Four 500×160 harness cards in one column, then the page scrolls to the two-column desktop-app catalogue | Integrations, On this computer, Follow, Paused, Desktop apps and more tools, harness names | ST-V06 (f1550), ST-V06b (f1650) |
| 06 Theme Showcase | 1705–2148 | 06 | Full-bleed `ThemeStage` 540×960 with `SHOWCASE_BACKDROP`; wordmark scale 2 at (20,300), subtitle scale 3, START scale 3 at top 640; the same 15 slots and `KitStinger` transitions | CHOOSE YOUR THEMES, Agentopia, YOUR AI AGENT OFFICE, START | ST-V07 (f1800) |
| 06 Theme grid | 2149–2272 | 06 | 5×5 wall of 100×178 portrait tiles, gap 4, left 12, top 27; each theme's moving matched backdrop + a 60 px wordmark. Camera zips from the handoff tile to the wall, blurs/dims, label lands on `final-hit` | 50+ more themes | ST-V07b (f2204) |
| 07b Live Finale | 2273–2439 | 07b | Full-bleed backdrop; `OfficeStage` 540×960 with a portrait camera. The 2:1 isometric neighbourhood is framed by the moving pattern; the pull-back finishes on `finaleCues.cut` | none | ST-V08 (f2350), ST-V08b (f2439) |
| Recap flicker | 2440–2522 | recap | One trailer moment per half-beat, each vertical scene mounted live | none | — |
| 08 End Card | 2523–2849 | 08 | Full-bleed theme flip to golden; wordmark scale 2 at (20,250), subtitle scale 3, DOWNLOAD NOW scale 2 at (270,620); white flash and two-pulse heartbeat on `end-accent`; split trademark lines at 855/881 | Agentopia, YOUR AI AGENT OFFICE, DOWNLOAD NOW, trademark | ST-V09 (f2618), ST-V09b (f2849) |

## Cue keys

The vertical cut has no private cues. Every segment, stinger, recap pick, builder step and end-card
mark comes from `src/cuts/main.ts` and the measured main map; `src/vertical/vertical.test.ts` pins
the continuous 0..2850 segments and the overlay windows. The theme grid starts at f2149, the
"50+ more themes" label lands on f2204, the recap starts at f2440, the end card starts at f2523,
the golden accent is f2606 and the soundtrack ends at f2649.

## Responsive checks

- `Vertical` is 1080×1920: 2× the 540×960 design layer, exact whole output pixels.
- `Vertical720` is 720×1280: 1.33×, a responsive proof only.
- `VerticalPreview` is 540×960: 1×, used for fast still review.
- `npm run verify:vertical` checks the final file's 1080×1920 geometry, 2,850 frames, H.264
  yuv420p, AAC 48 kHz stereo and the main music alignment.
