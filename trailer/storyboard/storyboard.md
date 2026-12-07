# Agentopia launch trailer — storyboard (main v2, 2,850 frames / 1:35)

Music: `src/assets/bgm/agentopia-trialer-bgm-v2.mp3`, the whole track (88.300 s). 30 fps, 1920×1080.
The measured map `trailer/data/beatmap.main.json` runs at 130 BPM. Bar 31 has three beats and bar 41 has five.
Scene code resolves timed cues through `cueFrame`. The end accent lands on f2606 and the soundtrack ends at
f2649. The end card continues without music through f2849. The v1 storyboard is in `trailer/backups/`.

Stills: `storyboard/stills/<id>.png`, rendered from the Main composition at the entry's frame
(`src/scenes/storyboard.ts`).

## Scene table

| Segment | Frames | Time (s) | Scene | Visual | On-screen text (exact) | Still |
|---|---|---:|---|---|---|---|
| 01 Cold Open + title | 0–279 | 0.000–9.333 | 01 | Pixel-art terminal types `agentopia` one key per beat, then prints the app's startup log. Corporate HQ lands with particle bursts and transitions with its own stinger | "Agentopia", "YOUR AI AGENT OFFICE", START, startup log | ST-01, ST-01b, ST-01c |
| 02 Offices Alive | 280–611 | 9.333–20.400 | 02 | The Agents panel appears beside three live offices. Lead and helper rows pop in with smaller model logos and status chips as the crew takes seats | "Agents", "Watching", agent names, harnesses and statuses | ST-02, ST-02b |
| 03a Select Your Agents | 612–888 | 20.400–29.633 | 03a | Character-select layout without VS: models carousel left, robot sub-agents carousel right, picked model large in the centre with its crew and task names; START pressed bar 16.3 | "SELECT YOUR AGENTS", MODELS, SUB-AGENTS, model names, robot task names, START | ST-03 |
| 03b Agents at Work | 889–1109 | 29.633–37.000 | 03b | Server Ops and the Activity feed share the same agent cues. The builder card closes the scene on the moving Agent Command Center title-screen background | "Activity", "Reading files", "Running commands", "Reply finished", "Helper finished", "Ended", "FEATURING OFFICE BUILDER" | ST-04, ST-05 |
| 04a Builder Part A | 1110–1497 | 37.000–49.933 | 04 | Stylised Office Builder; the camera eases out to the 3×3 wall while the hero is still building | office names, tab names | ST-06, ST-07, ST-07b |
| 04b Integrations | 1498–1704 | 49.933–56.833 | 04b | Pixel-art harness cards pop in over a circuit pattern. Follow switches turn on, then the page scrolls to more integrations | "Integrations", "On this computer", "Follow", "Desktop apps and more tools", harness names | ST-08, ST-08b |
| 06 Theme Showcase | 1705–2148 | 56.833–71.633 | 06 | A title card opens on bar 32, followed by 15 animated themes on bars 33–39, each on the moving matched backdrop derived from its own gradient | "CHOOSE YOUR THEMES" | ST-09, ST-10 |
| 06 Theme grid | 2149–2272 | 71.633–75.767 | 06 | The last showcase theme recedes into a full-screen 65-theme wall, every tile on its theme's moving matched backdrop and the first tile aligned to the handoff frame. The wall softens as the sharp, centred label lands | "50+ more themes" | ST-10b, ST-10c |
| 07b Live Finale | 2273–2439 | 75.767–81.333 | 07b | Research Library starts alone. Eight neighbours pop into a spaced isometric grid with particles and crossfading patterns. The top and bottom offices reuse Corner Cafe and Garage Startup | none | ST-12, ST-12a, ST-12b |
| Recap flicker | 2440–2522 | 81.333–84.100 | recap | One trailer moment per half-beat (12 flashes), each scene live with its own particles | none | ST-12c |
| 08 End Card | 2523–2849 | 84.100–95.000 | 08 | The title screen flips through the theme order over the moving matched backdrop, stepping from 1:25.5 (the last nine themes hold 3–8 frames). The golden card lands on a white flash and a two-pulse heartbeat, presses Download Now on the end accent and continues animating for 6.7 silent seconds | "Agentopia", "YOUR AI AGENT OFFICE", "DOWNLOAD NOW", smaller trademark notice | ST-13, ST-13a, ST-13c, ST-13b |

## Cue keys

- **Every beat:** the frame pops from its centre by up to 3%, sized by the beat's measured strength
  (`data/beat-strength.main.json`); a third of that during 04a, the Office Builder.
- **01:** keystrokes bars 1.3–3.3, Enter bar 3.4, log lines bar 4.1–4.4, logo slam f224, START f238, pressed
  f252, Corporate HQ stinger f266–294.
- **02:** offices on bars 6, 8 and 10. The Agents panel slides in on beat 6.2 and rows appear as agents arrive.
- **03a:** locks on bars 12–16 beat 1; each model's three robots on beats 2–4; START bar 16.3.
- **03b:** Activity pops in on beat 17.2. Its rows and the office simulation share state changes across bars 17–19.
  The Office Builder card plays on bar 20.
- **04a:** the hero screen's steps from bar 21 (`04a-grid` … `04a-all-built`), each placement on a half-beat; the
  zoom runs bar 23.3 to bar 25.1 while the hero builds; all built bar 27.4.
- **04b:** Integrations opens on beat 28.2, the first card on 28.3 and the Follow switches on 29.3–29.4.
  The page scrolls on bar 30.
- **06:** title card f1705, first theme f1761, grid f2149, "50+ more themes" f2204.
- **07b:** central office on bar 42. Neighbours land on beats 42.3, 42.4, 43.1, 43.3, and each beat of bar 44.
  The camera pulls back through the cut to recap at f2440.
- **08:** card f2523, theme flip f2523–2605 (stepped from f2565: last nine themes hold 3–8 frames), golden theme, white flash and heartbeat
  on the Download Now press f2606. Music ends at f2649.
  The background and button animate through f2849.

## Social cuts

- **Cut60 (1,800 f):** 01 bar 5; 02 bar 7; 03a bar 10; 03b bar 13; 04 bar 17; 04b bar 21;
  06 bar 28; 08 bar 34.
- **Cut15 (450 f):** 01 bar 61; 03a bar 62 (twelve destination beats); 04 bar 65; 04b bar 66;
  08 bar 67.

Both cuts show the model lineup with robots, the Office Builder interaction, two or three new
offices and the full end card. No static `SeatedOffice` fallback.

## Content and wording checks

- Only authenticated app terms. No invented features, links or partnerships.
- The model lineup stays Claude, Codex, Gemini, DeepSeek, "+ more".
- The main end card shows "DOWNLOAD NOW" and the trademark notice.

## Review checklist

1. One still per section exists and matches the visual column.
2. Every cut frame equals the measured map frame (±1 frame); the beat-marker preview is the check.
3. Labels use the exact UI names above; no invented feature names.
4. No placeholder reaches the final export.
5. Pixel edges are crisp at 2×; no smoothing, no fractional positions.
