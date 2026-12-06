# Prompt-22 Phase 1 review: the current trailer and the app

> Historical review, kept for reference. It describes the trailer before the prompt-22 changes.
> The current runtime is 4,410 frames (2:27); see `storyboard.md` for the approved timeline.

Checked on 2026-12-05 against the trailer source (`trailer/src/`), its maps (`trailer/data/`), the storyboard and the app source (`src/`). This review lists what must change for prompt-22. It changes nothing.

## 1. The current trailer

Main: 4,522 frames (150.720 s), the whole track. Cuts: 60 s and 15 s, built from main scenes.

| Scene | Frames | Music section | What it shows |
|---|---|---|---|
| 01 Cold Open | 0–292 | intro, logo slam f238 | CRT, typed lines, glitch, logo slam, START |
| 02 Office Alive | 293–901 | full-groove | Default office; Claude, Codex, DeepSeek, Gemini walk to four desks; lights; zoom-6 close-ups |
| 03a Character Select | 902–1123 | build | Five logo cards, P1 cursor, lock flashes |
| 03b Agents at Work | 1124–2009 | first-peak, break, second-drive | The same four agents walk the same paths again; then nine bars of UI recordings (all missing) |
| 04 Build Office | 2010–2452 | breakdown | The Default office rebuilt piece by piece; six builder recordings (all missing) |
| 05 Make It Yours | 2453–2840 | rebuild | Logo themes, START styles, effects, backdrops |
| 06 Theme Blitz | 2841–3615 | drop-lead-in, theme-blitz | 65 themes, then the theme grid on f3617 |
| 07 Taglines | 3616–3837 | tagline-setup | Three taglines on f3727, f3741, f3768 over a plain gradient |
| 07b Victory Lap | 3838–4405 | final-rush | Beat-cut freeze frames of earlier scenes, XP bars |
| 08 End Card | 4406–4521 | end-card | Logo, model row, PRESS START, two placeholders, trademark notice |

## 2. Scenes that reuse the Default office

All office footage is the one 12×12 Default office:

- 02 (f293–901), 03b walk-in (f1124–1455) and the office behind the 03b recordings (f1512–2009).
- 04 rebuilds the same office (f2010–2452).
- 07b recaps freeze frames of 02 and 04.
- The 60 s and 15 s cuts show `SeatedOffice`: the Default office with the same four agents seated.

The same four desks, (10,1), (9,1), (6,1) and (7,1), appear in 02, 03b and both cuts.

## 3. Dead or passive scenes

- 03b first peak (f1124–1455): the same four agents walk the same paths to the same desks as in 02.
- 03b second drive (f1512–2009): nine bars of placeholder cards over a static office.
- 07b Victory Lap (f3838–4405, 19 s): freeze frames of earlier scenes. Nothing new happens.
- 07 Taglines: text over a plain gradient, no office.
- 60 s and 15 s cuts: four seated agents, a static camera.

## 4. Placeholders

- 15 screen recordings are missing (S03B-01 to 09, S04-01 to 06). Each renders as a `PLACEHOLDER` card.
- End card: `[DOWNLOAD LINK]` and `[RELEASE ANNOUNCEMENT]`. Real details are needed from the user.
- `Trailer.tsx` keeps a `MissingScene` fallback (not reached today).

## 5. Camera

- Every office camera is a hard cut between fixed framings (`fitCamera`, `frameOn`). There are no eased moves. Zoom jumps from 2 to 6 and back (02) or 2 to 5 (03b).
- Shake is already a separate layer (`Shake`, `drumKick`). Titles and labels are already outside the office transform.
- Where moves fit: a push-in on the cold-open CRT; glides across each office; pull-backs for full-room reveals; punch-ins on the logo slam, the first restart, the drop and the theme grid; focus zooms on builder panels.

## 6. Characters, animation and noclip

Measured against the app's movement code (`src/office/characters/controller.ts`, `src/office/astar.ts`, `src/office/OfficeView.tsx`):

| Fault | Where | Evidence |
|---|---|---|
| No sub-agents | All office scenes | The trailer knows only `claude`, `codex`, `deepseek`, `gemini`. The 12 reference robots and the Custom Agent robot are never staged or drawn. |
| Foot sliding | Every walk | Walk frames advance once per tile step (one per half-beat, about 231 ms). The app plays them every 110 ms, so the legs move at half the app's speed while the body moves at nearly the app's speed. |
| Walking through chair backs | 02 and 03b | Claude crosses a blocked edge at (10,5)→(10,4); Codex at (9,5)→(9,4); DeepSeek at (6,5)→(6,4). The app's routes never cross a backrest, sofa back or glass. |
| Walking over other seats | 02 and 03b | Claude walks over the seats at (8,8), (8,7) and (10,3); Codex over (8,8) and (8,7). The app's routes keep off every seat but the goal. |
| Hand-typed paths and facings | 02, 03b | Paths are tile lists typed for the Default office; the seated facing is typed by hand. The app routes with A* on the map and takes the facing from the seat. |
| No floor rings or state icons | All office scenes | The app draws a coloured ring under each agent (a smaller one for sub-agents) and a state icon or bubble above the head. |

Correct already: walking speed (one tile per half-beat is 4.33 tiles a second; the app walks 4.5), depth by the character's own point (`mascotDepth`), the seat's front overlay over a seated agent, and integer pixel positions.

## 7. Selection screen (03a)

- Five cards of the same size with brand logos, a P1 label and lock flashes. It shows logos, not the characters the app draws.
- No robots and no sub-agent category. "+ more" has no character.
- Prompt-22 asks for a roster of the real characters at one sprite scale, lead agents and robot sub-agents, with beat-synced reveals and the P1 cursor kept.

## 8. Agent lineup in the app

- Lead agents are drawn by model (`characterFor`): Claude, Codex (OpenAI models), Gemini, DeepSeek. Every other model (Qwen, Kimi, GLM, MiniMax, Llama, Mistral and others) is the Custom Agent robot, in the agent's colour.
- Apps followed: Claude Code, Codex, OpenCode, Gemini CLI and "Other tools". Gemini CLI is still not verified live, so the trailer may say "Works with", nothing stronger.
- Sub-agents are drawn as one of 12 reference robots, chosen by task (`robotFor`): orange (general), antenna (research), cat (debugging), sprout (setup), headphones (monitoring), hard-hat (building), glasses (review), wizard (planning), astronaut (exploring), bow-tie (docs), goggles (testing), terminal (shell). Each has all 21 animations in 8 directions.
- The approved on-screen line-up stays: Claude, Codex, Gemini, DeepSeek, "+ more".

## 9. Office Builder (My Office): real tools and names

- New office dialog: Name; Size (Small 12×12, Medium 20×20, Large 32×24, Custom); Type (Blank, Startup, Corporate, Tech Lab, Creative Studio); "Create office". Blank is "An empty room to build in from nothing."
- Toolbar: Back to My Office; the office name, size and type; Saved / Saving… / Not saved; New office; Open office; Save a copy; "Live office" or "Use as live office"; Tour and shortcuts.
- Tool dock: Select (V), Hand (H), Floor brush (F), Wall brush (W), Repaint (P), Eraser (E), Rooms (M).
- Asset panel: Assets or Rooms; tabs Floors, Walls, Seating, Furniture, Decor, Equipment, Background. Walls groups: Wallpapers, Walls, Doors, Corners, Others. Background: Patterns and Logo themes.
- Placing: a ghost follows the pointer; Confirm placement (Enter), Cancel placement (Esc), Rotate (R), Remove asset (Delete). A landing plays the app's smoke and sparks; removing plays dark smoke.
- Rooms panel: "Needed for agents" (Reception, Engineering, Meeting room, Library, Lounge) and "Optional" (Planning, Architecture, Testing, Review, Break room); "N of 5 rooms ready", then "Ready for agents".
- Room switching: supported as picking another room in the Rooms panel, then dragging on the floor. There is no separate view per room.

## 10. Can the app be launched, controlled and recorded?

Yes, with limits (probe run on 2026-12-05):

- The app's own UI (the Vite build of `src/`) runs in headless Chromium at 1920×1080. A small stand-in for the Rust backend, kept outside the repository, serves settings and offices, keeps saved offices in memory and supplies synthetic agents. The builder's own code places assets, checks placements and plays its effects.
- Playwright drives it with real pointer and key input: New office, Blank, Floor brush, Wall brush, asset tabs and placement all work.
- Chrome's screencast records it at about 37 frames a second (JPEG, quality 92, 1920×1080). The recording is converted to 30 fps.
- Headless Chromium never captures the system cursor. The recording draws the app's own cursor art (`src/assets/cursors/`) at the pointer, chosen from the CSS cursor under it.
- Limits: this is Chromium, not the installed app's WebView2 window. Saves go to memory, not `%APPDATA%`. Recording the real window with the system cursor would take over the user's desktop, so it was not done.

## 11. Native office format

The Tiled `.tmj` that My Office saves (`toTmj(officeToDoc(office))`, ADR-0017): floor, walls, furniture, areas and interactions layers; tileset `tiles.tsj`; office type and background in the map properties. The live office accepts it through `parseLayout`. The ten new offices are in `trailer/offices/` (see its README).

## 12. Effects available

- App atlases: `effects` (smoke, pop, sparks, darkSmoke), `indicators` (permission, error, waiting, completed, bubbles), `screens` (code, diff, tests, reading, terminal and others).
- Trailer: Flash, ParticleBurst, Shake, CRT, TypedText, PressStart, ReadyGo, CoinInsert, DrumLayer, the 65 themed stingers (`KitStinger`) and theme stages.

## 13. Changes planned from this review

1. Music: the first 147.000 s, an end accent with a reverb tail and fade inside 2:27, a new 4,410-frame map.
2. Characters: stage and draw the robots; time-based walk frames like the app; A* routes on each map with the app's rules (no blocked cells, no blocked edges, no seats but the goal); facing from the seat; rings and state icons as the app draws them; a test for every scripted walk.
3. Camera: one frame-driven camera with eased keyframes on cues, whole-pixel positions and integer zoom at rest.
4. Scenes: new offices instead of the Default office (after approval); real builder footage instead of placeholders; no freeze-frame recap; taglines over offices; one roster for leads and robots; one theme showcase; the end-card subtitle; no placeholders.
