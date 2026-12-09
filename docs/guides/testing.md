# Testing

## Desktop GUI visual checks

Use the running Tauri app to review Agentopia, My Office, History, Integrations, and Settings at 900×600 and 1440×900 logical pixels under Windows display scaling at 100%, 125%, and 150%. Measure the window's client area. Load the app at each scale for a consistent comparison. Start a replay, enter compact mode, and check 480×320 and 320×220. Verify that the replay controls, compact exit, and zoom buttons stay visible and separate. Restore the starting display scale and window bounds afterward.

Title screen: start the app normally and check that it fills the window at 900×600 and 1440×900; START takes focus, and Enter, Space or a click plays the click and its burst, then (unless reduced motion) the current logo theme's stinger plays over the title and the title unmounts at its cut, so START to office takes about 1-1.6 s and Home is never visible before the cut. Check that the stinger's colours and motion follow the current logo theme at 900×600 and 1440×900 under 100%, 125% and 150% scaling; double-click START and hold Enter or Space for one transition and one click sound; with autoplay on the saved pick or a random Office track plays at the same point as before, and off fades out; after the reveal focus is on the office, so + − 0 work without clicking; minimize, hide, resize or change the OS motion setting during the stinger and check it finishes without a stuck title. Change an option in Settings → Appearance → Title screen, then press Preview title screen to check it: Backdrop, Letter bounce, Shine sweep, each effect, Amount, Speed, Wind, Click burst size, Layer, Click bursts and Reset particles; start it again and the choices are kept. Turn Windows animation effects off: no stinger plays, the office opens at once, the logo is still, particles and click bursts are gone, and the chosen backdrop stays; the options still change but cannot turn motion back on. Start with `--hidden` (or from Start with Windows) and show the window from the tray: the title screen does not appear. Use Preview title screen to show it again. Check the app version in small pixel text at the bottom right: it matches the release version, has a dark outline that reads on light and dark themes, and stays crisp at 100%, 125% and 150% scaling.

Prompt-18 audio: on a fresh profile (no saved known logo theme) check the title screen plays Agentopia Title; choose a logo theme, including Golden, and check it plays that theme's track; choose Halloween and check its xylophone track plays. If the first track is silent before any click, click once and check it starts. Change Appearance → Logo theme and hear its track on the title screen and in the app. In Settings → Audio check the Spotify-style page: at lg the Music card has a two-column inner grid (player left, library right) and stacks into one column below lg; the hero has its 112 px artwork (theme gradient/A/particles, neutral brand tile for Office and Title tracks), the visible 56-track library is inside the card (sticky title filter, fixed-height internal scroll and 56 px track rows with 40 px artwork); the Start music automatically switch sits on the Levels card above the volume sliders, with exactly one switch and the same label, hints and focus style as before. With autoplay on, pick any track in the library (a theme or title track included), press START, and check Home replays that pick; restart and check it is remembered; with no saved pick, check Home plays a random Office track. With autoplay off, check START fades the music out. Change a theme while the app is open and check its track starts even with autoplay off. Check My Office's builder has no Music tab (seven panel tabs, keys 1–7). Move Music and Sound volumes, restart, and check both persist and stay independent. In Appearance, check the app icon preview is read-only and the taskbar, title-bar and tray icons follow a logo-theme change automatically with no Apply or Use-default control. Quit and relaunch; check the icons already match the current theme (boot reconcile). Confirm a few `src/assets/bgm/*.ogg` files and the packaged app decode and play. Record these as manual checks, not as results.

My Office has its own paths to walk: New (each office type and a custom size), Save, Save as (a new name, an existing name in another case, and a name Windows keeps for a device), Load (a saved office, and a broken file), placing an asset with the green and red footprint and ✓ / ✕ / rotate, right-click to move or remove a placed asset, and the floor, wall and asset brushes by drag, plus placing furniture flush against a physical wall piece of each facing (they share the tile; two wall pieces still collide). Since prompt-09 also: the start page (with saved offices, a card per office that opens it on one click after a New office card; with none, the first-office empty state), the Open office card picker (pictures, the Live and Ready badges, a broken file, arrow keys and double-click), the New office preview for each size, a custom size and each type, Enter to create, every tool key (V H F W P E M, 1–7, R, Esc, Delete, Ctrl+S, Ctrl+Z, Ctrl+Y, + − 0, ?) with focus on the canvas and on the panel, a second click on the asset in hand, the eraser by drag (the mat under a removed desk stays), a Select click picking up an asset, panning by Hand, Select drag, Space-drag, middle drag and arrows, the Rooms view (draw, redraw, an overlap refused, clear, the checklist up to Ready), the tour (every step, Esc, ? to replay), Back to the start screen (with unsaved changes it asks first), and Use as live office: the live office then draws the saved office, and saving it again redraws it while My Office stays drawn. Since prompt-10 also: autosave (the toolbar's Saving… then Saved after each change, the file updated, Back and Open with no question, a failed write showing Not saved with Retry and Back asking first, and the live office redrawn after leaving the builder); a new office written at once, with a free starting name and a taken name refused; the start page's right-click menu (and Shift+F10) with Edit (rename, a case-only rename, grow, shrink with the cut warning, a new type, the live office renamed or broken) and Delete (the live office's setting moving to Default); the office dialog at 900×600 (pinned footer); the 288 px Assets panel (seven icon tabs, keys 1–7, the Legacy and Windows switches, three columns, and the Walls tab's accordion: Wallpapers, Walls, Doors, Corners and Others, every group open at first, each heading opening or closing its cards); every background pattern, tint and speed, kept after reopening, still with Windows animation effects off, and shown on the Agentopia page once that office is the live office and the user has left the builder; the smoke puff on placing and on moving an asset; and long trackpad swipes and pinches over the nav, toolbar, canvas, panel and feed, which must never move or zoom the window while lists still scroll and the canvas still zooms. Undo and redo: the toolbar arrows are disabled with nothing to undo or redo; Ctrl+Z and Ctrl+Y work with focus on the canvas and on the panel, but not in a name field or a dialog; a floor or eraser drag undoes in one step; a new change clears redo; opening another office or going Back clears the history; undo shows Saving… then Saved and survives reopening the office. Record these as manual checks, not as results.

Capture before and after screenshots with the same data, view, scale, and panel state. Use synthetic data with at least 30 agents, long paths and commands, and a long session title. Check keyboard focus, helper folding, scrollable panels, zoom, the history filter, replay pause and stop, settings, and hook preview confirmation and cancellation. Use a disposable fixture for hook confirmation.

Run and write tests.

1. Backend: `cargo test --manifest-path src-tauri/Cargo.toml`. Unit tests sit next to the code (`#[cfg(test)]`). `src-tauri/src/monitor/pipeline.rs` and `src-tauri/src/adapters/codex/tests.rs` hold the end-to-end tests: they drive real temp folders, real fixture files and a real SQLite file. `src-tauri/tests/hook_relay.rs` runs the real relay exe against a test pipe (no server, busy pipe, open stdin, oversized payload). Product catalog detection is tested in `src-tauri/src/integrations/catalog.rs`; run it alone with `cargo test --manifest-path src-tauri/Cargo.toml integrations::catalog`.
2. UI and art tool: `npm test` (Vitest, files named `src/**/*.test.ts` and `tools/**/*.test.ts`), then `npm run build` to type-check (covers `tools/`).
3. Lint: `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`.

## Writing tests

- Write the failing test first, watch it fail, then make it pass.
- Harness fixtures in `src-tauri/tests/fixtures/` are synthetic: real field names and shapes, invented content. Never copy a real transcript into the repo; transcripts hold prompts and code.
- Shared UI test data: `src/test/fixtures.ts`.

## Hand-run checks on this computer

These read real local data and print a summary. They are `#[ignore]`d so normal runs stay hermetic:

- `cargo test --manifest-path src-tauri/Cargo.toml parses_every_local_transcript -- --ignored --nocapture` parses every transcript under `~/.claude/projects` and prints counts per event kind. Use it after a Claude Code update changes the transcript format.
- `cargo test --manifest-path src-tauri/Cargo.toml lists_real_harness_processes -- --ignored --nocapture` lists the harness processes found right now, with folder and config dir.
- `cargo test --manifest-path src-tauri/Cargo.toml parses_every_local_rollout -- --ignored --nocapture` parses every Codex rollout under `~/.codex/sessions`. Use it after a Codex update.
- `cargo test --manifest-path src-tauri/Cargo.toml print_codex_hook_preview -- --ignored --nocapture` prints the exact install diff for the real `~/.codex/hooks.json`. It is read-only.
- `cargo test --manifest-path src-tauri/Cargo.toml check_real_codex_hooks_install -- --ignored --nocapture` checks the installed real file against the newest Codex hooks backup. It must show only added lines, every other entry at its position, and that remove restores the backup. Read-only.
- Capture mode: run the app with `AGENTIC_OFFICE_HOOK_CAPTURE=1`. The log then gets each hook payload's key names and value types (`hook_capture` lines), never values.

## Office checks (milestone 3)

- `npm run art` writes previews drawn with the app's own depth rule (`tools/pixel-art/stage.ts`): `docs/art/office-preview@2x.png` (the whole office with characters at work), `docs/art/default-preview@2x.png` (the Default office with someone in every department; `npm run art -- default` redraws only that map and preview), `docs/art/seating@4x.png` (every seat type, every armchair facing, a joined half-wall run, screens and bubbles), `docs/art/characters@4x.png` (every character in 4 facings and its main animations, Claude first), `docs/art/signs@4x.png` (the wall signs and the post signs), `docs/art/assets@4x.png` (the prompt-05 props and the rack in 4 facings), `docs/art/walls@4x.png` (every wall theme: a joined run, a doorway, a corner, and the new floors), `docs/art/doors@4x.png` (every department's door shut and open, and the entrance door), and the map crops `docs/art/corridor@4x.png` and `docs/art/reception@4x.png`. Compare them with `references/` after art changes. Two runs must give identical files; a test checks that Claude's `mascot.png` is regenerated byte for byte.
- `docs/art/signs@4x.png` shows the expanded office's new wall signs in both orientations and its freestanding signs.
- REPLAY: build with `VITE_OFFICE_REPLAY=demo` (all five characters: a Claude lead with a helper, Codex, DeepSeek, Gemini, and a robot with its own helper), `VITE_OFFICE_REPLAY=stress` (30 agents, every character), or `VITE_OFFICE_REPLAY=crowd` (50 agents, each holding a demo job in its own room: Reception 4, Engineering 7, Meeting room 6, Library 6, Lounge 9, Planning 3, Architecture 3, Testing 3, Review 3, Break room 6) set, for example `VITE_OFFICE_REPLAY=crowd npm run tauri dev`. The office then shows a synthetic script under an amber "REPLAY" banner with the agent count and frame rate; each crowd agent's details show its job (`Reception · demo job` and so on). Never ship such a build. M3 result: 30 mascots at 60 fps.

## Live checks (each milestone)

Run `npm run tauri dev` with real sessions:

- Claude Code in Orca, in PowerShell, and in Windows Terminal.
- A session started before the app.
- A run with parallel subagents.
- A permission prompt (approve and reject) and a dialog such as `/model`.
- Closing a session, and restarting the app.
- The Integrations screen against what is installed, with 2 columns at 900×600 and 3 at 1440×900; Details expands paths, detection evidence, vendor guidance and live updates in place; check Follow and the OpenCode "Plugin" wording.
- OpenCode (milestone 4b): a headless turn in a temp folder (`opencode run --standalone`, add `--auto` to approve) with a shell command, a file read and a subagent; with the plugin installed, a permission prompt shows on the asking agent; several harnesses at once; Follow off drops events, on brings them back; Other tools: an event through `agentic-office-hook generic`, and a program name on the Integrations screen.
- `cargo test --manifest-path src-tauri/Cargo.toml parses_the_real_database_read_only -- --ignored --nocapture` reads the newest 100 sessions of the real OpenCode database read-only. Run it while OpenCode has its WAL file open. `print_opencode_plugin_preview` prints the plugin install diff (read-only).
- Codex (milestone 4): a session alone with a subagent and an approval prompt; hook events within 1 s; with the app closed, Codex runs a task with no hook errors; Orca still works; remove restores `hooks.json` byte for byte.

## Milestone 19 Integrations page (Windows)

Use the running debug app or `npm run tauri dev`. The page has two headings, in this order: **CLI-Based Harnesses** and **Desktop Applications**.

- CLI-Based Harnesses holds the four named harness cards, then the CLI/TUI catalog rows, then the **Other tools** card. Desktop Applications holds the seven desktop product rows. Counts are 11 CLI/TUI entries and 7 desktop entries.
- Each named harness card and each catalog row shows its vendor's logo as a one-colour mark in the theme's contrast colour (dark in light mode, white in dark mode). OMP and Other tools show a terminal icon and no letter.
- Each named harness and product row shows one of **Detected**, **Files found only** or **Not detected**; Other tools has no status. A running process stays in its own count (`N running`) and never changes the status.
- Details shows the evidence grouped as Program, Package, Package registration, Config folders and Store data. A files-only or not-detected row adds **Find an existing install** with the locations Agentopia checked; a detected row hides the vendor command and the Download action.
- When a CLI/TUI row has a catalog command, it shows the command with its OS and shell (`Windows · PowerShell`, `Windows · Command Prompt`, or `macOS · Terminal`), its prerequisite when the vendor states one, its source address as selectable text, and a Copy button that changes to Copied briefly. Copying opens no terminal. There is no Install control and no PowerShell window, and the source address is not a clickable link.
- A macOS command sits behind **On a Mac**, with the text "Agentopia runs on Windows and cannot detect macOS installs. These are reference instructions for your Mac."
- Intentional action gaps: Gemini CLI has no Copy action, only Google's setup address as selectable text and a note; OpenCode has no Windows command, only its standalone-CLI note and a macOS command behind **On a Mac**; DeepSeek Harness CLI has a launch-only command and a note that it may leave no permanent `dsh` on PATH; DeepSeek TUI carries a community-maintained note. An absent action here is the vendor's documented limit, not a missing feature.
- When a desktop row has a catalog download and is not detected, **Download** opens the vendor's official page once in the system browser and no terminal opens. A macOS download sits behind **On a Mac** and shows its requirement. A detected desktop row shows no Download.
- The empty `%LOCALAPPDATA%\Programs\antigravity` folder on this PC must stay Not detected.

## Prompt-19 product catalog (Windows) — historical

Use the Vite preview to check the title screen and Settings at 900×600 and 1440×900. To check Integrations in a browser, supply synthetic responses for Tauri IPC. Use the running debug app or `npm run tauri dev` to check actual Windows detection.

Milestone 19 removed the install action this walkthrough was written for. The steps below describe the old controls and are kept only as history; do not run them. The detection, running/active and layout checks still apply.

In the Tauri app:

- Historical: the four harness cards (Claude Code, Codex, OpenCode, Gemini CLI) were unchanged. The 14 catalog products sat in their own "Desktop apps and more tools" list, each marked Found or Not installed; a missing product showed exactly one copy-ready command or one Download action, while an installed product kept its Found and running evidence and showed no install action. The empty `%LOCALAPPDATA%\Programs\antigravity` folder on this PC must stay Not installed.
- Historical: Copy a command (it changed to Copied briefly) and compare it character for character with the shown text; a long command wrapped in full inside the non-editable code block, and copying opened no terminal. Historical: Install on a missing command product opened a PowerShell window, the button then read Install again, and the row said it was installing in a separate window. The Install control has been removed.
- Historical: the Download action opened a catalog product's official page once in the system browser, with no PowerShell window. The download control described here belonged to the old catalog contract.
- Running vs active: launch Claude Desktop, ChatGPT Desktop or OpenCode Desktop with no session. The product's Running count rises, the harness cards' Live agents stays 0 and no mascot appears. Start a real Code/Codex/OpenCode session: exactly one live agent appears; close the session or the app and it ends. An installed executable, an open desktop app or a stale config folder never creates an agent.
- Open one local Code, Codex or OpenCode session through a desktop app and its CLI. Confirm that each shared session produces one agent. Restart Agentopia and check for duplicate sessions or events. Antigravity, DeepSeek, Pi, OMP and Hermes sessions appear under Other tools. For Command Code CLI, complete a turn and check for one session under Other tools. Login, help and version commands leave that count alone. Check Command Code Desktop in the product catalog.
- Layout: the four harness cards keep 3 columns at 1440×900 and 1–2 at 900×600; the product catalog is one list row per product, with the name/status on the left, the command or action on the right, and the same layout stacked in one column on a narrow window. Long found paths wrap, long commands wrap in full inside the code block, and Details, Follow and the detection controls stay usable at 100%, 125% and 150% scaling.

Prompt-19 audio placement: in Settings → Audio at lg and below, the Start music automatically switch sits on the Levels card above the volume sliders with exactly one switch; toggling it and pressing START behaves and persists exactly as in the prompt-18 audio checks above.

Prompt-27 application audio: play a track in Settings → Audio, then click another app. Music goes silent at its current position and resumes there when Agentopia is focused again. Repeat with minimize/restore and with the window's X (hide to the tray) and Show Agentopia. A manual Pause stays paused after blur and return. On the title screen, its track does the same. While another app is focused, trigger a permission prompt and a top-level turn completion: no interface sound plays, and the next event after focusing does. Drag the window by its title bar: a brief pause is expected (ADR-0031). Quit from the tray: the process and its audio end. Record these as manual checks, not as results.

## Update check and install (manual)

A newer release must exist on GitHub to see the update path; publish one as `docs/guides/deploy.md` says. Record these as manual checks, not as results.

1. Up to date: with no newer release, start the app. No notice appears, and Settings → About says "You're up to date." after its check.
2. Offline or rate-limited: disconnect this computer, or use up GitHub's anonymous limit, then start the app: the automatic check stays silent. Click `Check for updates` in About: the message shows in the Updates card, and the rest of the app is unaffected.
3. A newer release: run the older installed app. When the window first shows, the automatic check finds the new version and the notice appears at the bottom right of the content area (above the activity dock); `Later` dismisses it. Click `Update now`: progress shows in the notice and in About. When it is ready, click `Restart and install`: the app exits about a second later, the installer runs without a wizard, and Agentopia opens again on the new version. Check that About names the developer (Mark Adrianne Salunga), shows the new version, and still says the app is up to date.
4. Hooks survive: after the update, Integrations still shows the installed Codex hooks and the OpenCode plugin, and Start with Windows is still on if it was.

## Settings About tab (manual)

Check at 900×600 and 1440×900, in light and dark mode. Record these as manual checks, not as results.

1. Tabs: **About** sits after **Audio**, the strip wraps instead of overflowing when the window is narrow, and Settings → General no longer shows an About card.
2. Hero: the animated app-icon tile sits beside the app name, the version badge, the one-line promise and "Reads agent files; writes only its own data folder." on the card surface, in both themes.
3. Cards: Details names Mark Adrianne Salunga and the running version. Updates shows every state and action from Update check and install above: idle, checking (disabled), you're up to date, available (Download update), downloading (progress bar, percentage and disabled), ready (Restart and install), installing (disabled), and each failure (Try again or Check for updates). The cards sit side by side at 1440×900 and stack in one column at 900×600.
4. Accessibility: the status line is a live region, the percentage is outside it, and the progress bar exposes `role="progressbar"` with a 0–100 value. The footer reads "AI app logos by Lobe Icons (MIT). Agentopia is a local-first Windows app."

## Sandbox uninstall (milestone 5)

Checks the real installer and uninstaller without touching the real `~/.codex` or OpenCode folders: the cleanup takes its folders from `USERPROFILE`, `APPDATA` and `LOCALAPPDATA`.

1. Quit Agentopia. Build and install (`docs/guides/deploy.md`).
2. `$env:AO_SANDBOX = "<an empty temp folder>"; cargo test --manifest-path src-tauri/Cargo.toml prepare_uninstall_sandbox -- --ignored --nocapture` writes a fake user tree there: Orca's and rtk's Codex hooks plus ours, our OpenCode plugin, an Orca plugin, a relay copy.
3. Run the uninstaller silently with the three variables pointing into the sandbox (`USERPROFILE=<sandbox>\home`, `APPDATA=<sandbox>\roaming`, `LOCALAPPDATA=<sandbox>\local`): `& "$env:LOCALAPPDATA\Agentopia\uninstall.exe" /S` (resolve the install path before changing the variables).
4. `cargo test --manifest-path src-tauri/Cargo.toml check_uninstall_sandbox -- --ignored --nocapture`: our entries are gone, everything else is byte-identical, and backups were made. Hash the real `~/.codex/hooks.json` and the plugin folder before and after: they must not change.
5. The upgrade case: install again, prepare a new sandbox, and run the uninstaller in place, as a newer setup does: `uninstall.exe /S _?=<install folder>` (no quotes after `_?=`). Every sandbox file must stay byte-identical, and the start-with-Windows value must stay.

The sandboxed run leaves the real Start menu shortcut: with `APPDATA` pointing into the sandbox, the uninstaller looks for it there. The next install replaces it.

The Cancel case: with the app running, start the uninstaller with its window (no `/S`) and the same variables, press Uninstall, then Cancel at "Agentopia is running! Click OK to kill it". The uninstall must stop with "Uninstallation Aborted", before anything in the sandbox changes. Answer that prompt with Win32 messages only (`WM_COMMAND` `IDCANCEL` to it). Reading the prompt through UI Automation answered it as OK about 2 s later, so the uninstall went on.

## Soak test (milestone 5)

Thirty synthetic agents ("SOAK…", tool `soak`, inferred) through the real named pipe, for an hour, while CPU and memory are sampled.

1. Run the installed release app. Turn notifications off in Settings for the run (the soak ends turns while the window is in the background).
2. `node tools/soak/soak.ts --minutes 60 --sessions 6 --subagents 4`: 6 sessions, each with a main agent and 4 subagents at a time (each lives 1–3 minutes, then a new one starts), every agent starting a tool every 3–10 s. It prints how many events it sent.
3. Keep the office visible for the first 50 minutes. Close the window to the tray for the last 10 minutes. At the same time: `powershell -File tools/soak/sample.ps1 -Minutes 60 -Out <csv>`. At the end it prints, per 5-minute window, CPU in % of one core and the average working set of the app and of its WebView2 processes.
4. Pass: no crash and no error in the log; the events stored for `generic:soak:%` sessions equal the sent count; the working set in minutes 45–50 within +15 % of minutes 10–15 (app and WebView2 each); while hidden in the tray, WebView2 at most 2 % of one core. The rail logo and Settings app-icon animations stop while the window is hidden, so hidden CPU is not spent repainting them.
5. Close the app, then delete the soak rows from the database (`generic:soak:%` sessions, their events and agents).

Milestone results are recorded in `.claude/plan/agentic-office-progress.md`.

### M5 closeout checks

| Check | Result |
|---|---|
| Desktop and history | The installed build passed tray hide, show and quit, single-instance hidden start, compact mode, real-session History replay, and the startup retention check. Settings and the selected layout survived restart. |
| Interactive OpenCode approval and question | Pass. The app recorded the approval request for `echo hi`, shell completion, waiting for the question, the reply to processing, and turn completion. |
| Tray compact exit | Pass. The installed app restored the exact original window bounds and cleared always-on-top. |
| Agent color | Pass. The canvas, list dot, and activity feed changed together, and the color persisted across restart. |
| Installed autostart | Pass. Windows registered the quoted installed executable with `--hidden`. The test restored the prior setting. |
| Windows notifications | Pass on the installed release. Windows recorded delivery for all three event types. The user saw all three banners on screen and confirmed that each showed Agentic Office as the sender. |
| One-hour soak | Pass on the installed release. The app stored all 33,230 events with no app errors. Hidden WebView2 used 0.10% of one core. The app and WebView2 working sets fell by 13.6% and 24.2% between the baseline and final visible windows. |
| Harness checks | The ledger records real Claude, Codex and OpenCode runs, parallel subagents, and a multi-harness run across M1, M4 and M5. The installed release handled a minimal generic event. Gemini CLI and standalone harness apps were unavailable for live testing. |
| Installer and uninstall | Installer upgrade preserved all four existing harness files. Isolated uninstall removed the app's hooks and startup entry and preserved the other fixtures. The isolated Cancel test left all fixtures intact. |
| Approval notification rate limit | Pass on the installed release. The first request and a repeat after the 10-second window dispatched. A repeat inside the window was recorded without a notification. |
| Restart during active Codex work | Pass on the rebuilt installed release. A real nested Codex session stayed active through tray Quit and app restart. The relay exited silently while the app was down. History held one start and zero ends immediately after startup, then one start, one completed turn, and one observed end when Codex finished. |

## Scene, room plate and stinger checks (prompt-20)

These add the scene, room-plate and stinger checks to the Title screen check above.

1. Boot the app and wait for the room plates: the hq, library and lounge scenes use the real office art (navy carpet and workstations; bookshelves; the `mat` rug), not the kit's hand-drawn rooms. Check the backdrop does not cover the office floor.
2. My Office → Background → Logo themes: check the Classic and Agentopia Office captions, the Active logo theme row above them, and that arrow keys move through all 65 rows. Check the Scene / Matched / Gradient switch saves per office (save, close, reopen) and that an older file opens as Gradient. A theme pick plays the stinger over the canvas column only, and the office keeps the old theme until the cut.
3. Settings → Appearance: the theme Select shows Classic and Agentopia Office groups; a pick plays the full-window stinger, and the preview, icon and app colours change at the cut. Under reduced motion the change is instant and no stinger appears. Switch between Moving Matched Scene, Matched and Gradient in the Title screen settings and check that the logo preview updates immediately.
4. Title screen: the Backdrop option defaults to Moving Matched Scene, which scrolls the matched scene; Matched is still until its Moving background switch is on, then scrolls; Gradient still shows the old gradient; all fill the window; the scene repaints after the room plates load. Moving speed (for Moving Matched Scene and for Matched with Moving background on) Slow, Normal and Fast change its pace, and the choice survives a restart; under reduced motion every backdrop stays still. START plays the theme's stinger (no shutter), the title unmounts under it, and reduced motion opens Home at once.
5. Scene sizes: render hq, library and lounge with `scene: true` and `scene: 'matched'` at 60×40, 90×160, 128×72, 160×90, 217×122, 236×81, 250×79, 320×180 and 400×400; measure contrast (at least 3.5 at 16:9 and 3 in the tight export) and check every 8×8 block is one colour in `renderPNG({ backdrop: 'scene', scale: 8 })`.
6. Stingers: all 65, hq/library/lounge included, are the kit's own verbatim; at 160×90, 90×160 and 320×180 they draw nothing at p=0 and p=1, leave no transparent pixel at p=0.5, and a 320×180 frame stays under 8 ms. The known `summer` and `desert` transparent-row scene defect is the kit's, not a regression.
