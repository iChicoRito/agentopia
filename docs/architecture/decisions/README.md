# Decisions (ADRs)

One file per decision. Copy `0000-template.md`, use the next number.
Do not edit an accepted decision. Write a new one that replaces it.

| # | Decision | Status |
|---|---|---|
| [0001](0001-tauri-rust-local-first.md) | Tauri 2 desktop app with a Rust backend, local-first, Windows first | accepted |
| [0002](0002-passive-first-monitoring.md) | Passive monitoring first; hooks are an opt-in upgrade | accepted, amended by 0004 |
| [0003](0003-backend-owned-agent-state.md) | Agent state lives in the Rust backend; the UI sees only the unified format | accepted |
| [0004](0004-claude-needs-no-hooks.md) | Claude Code needs no hooks; the hook system comes with the first harness that needs it | accepted |
| [0005](0005-art-as-code-and-pixi-office.md) | Office art is code; the office is drawn with PixiJS from the unified format only | accepted, partly replaced by 0010 |
| [0006](0006-hook-relay-and-named-pipe.md) | Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended | accepted |
| [0007](0007-opencode-database-plugin-and-other-tools.md) | OpenCode is read from its database, with an optional plugin; other tools use the generic adapter | accepted |
| [0008](0008-desktop-shell-and-installer.md) | The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall | accepted, app icon superseded by 0023 |
| [0009](0009-history-retention-and-replay.md) | History is kept for a set number of days, and replay re-runs stored events through the backend state machine | accepted |
| [0010](0010-characters-codenames-departments.md) | A character per model, codenames, five departments, and agents that sit | accepted, size and departments replaced by 0011 |
| [0011](0011-expanded-office.md) | A larger office: ten departments, forty desks, and rooms each state keeps | accepted, room positions and seat count replaced by 0013; default office replaced by 0015 |
| [0012](0012-half-walls-library-and-follow-camera.md) | Half walls replace glass, exploration is a Library visit, the camera follows the selected agent, helpers fold in the sidebar | accepted |
| [0013](0013-central-operations-hub.md) | Central Operations Hub: one floor, three bands, a central corridor | accepted, Reception strip, front-room extent and corridor floor replaced by 0014; default office replaced by 0015 |
| [0014](0014-floor-plan-office-themed-walls-walkways.md) | Floor-plan office: continuous themed walls, walkways and room props | accepted |
| [0015](0015-square-default-office.md) | A square 20×20 Default office is the default; the 40×26 office stays as the Built-in office | accepted, Built-in office, office.tmj and @builtin removed by 0024 |
| [0016](0016-my-office-sandbox.md) | My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\` with `officeType` and `formatVersion` | accepted, empty rooms and "never in Settings" replaced by 0017; the 240 px panel and manual save replaced by 0018 |
| [0017](0017-my-office-rooms-and-live-layout.md) | My Office rooms: marked rectangles whose seats and shelves become spots; a saved office can be the live office (`@office:<name>`) | accepted, reload on every save replaced by 0018 |
| [0018](0018-my-office-autosave-edit-delete-backgrounds.md) | My Office saves by itself; saved offices can be edited (name, size, type) and deleted; offices keep an animated background; the Assets panel is 288 px | accepted, background kinds extended by 0021; undo added by 0032 |
| [0019](0019-install-missing-harnesses.md) | Integrations detects harnesses in well-known install folders and installs a missing one with its official installer in a visible window | accepted; installer action superseded by 0030, known-folder detection stays |
| [0020](0020-built-in-offices-on-my-office-page.md) | Built-in offices and layouts-folder offices are picked on the My Office page; Settings has no layout dropdown | accepted, Built-in offices group replaced by 0024 |
| [0021](0021-agentopia-office-background.md) | Offices can show the Agentopia logo theme's gradient, particles and click sparkles as their background, saved as `backgroundTheme` | accepted, scene/matched backdrop variant added by 0029 |
| [0022](0022-runtime-app-icon.md) | The running app's window and tray icon can be set from a PNG saved in the app data folder; the .exe and shortcuts keep theirs | accepted |
| [0023](0023-default-app-icon-golden-a.md) | The bundled app icon is the golden "A" of the default logo theme | accepted |
| [0024](0024-my-office-is-the-default-office.md) | The user's My office (12×12) is the only bundled office: the read-only Default office, with no background; the Built-in office and @builtin are removed | accepted |
| [0025](0025-logo-theme-colours-the-app.md) | The logo theme colours the whole app through 18 CSS custom properties; Golden stays neutral; a default-on Settings switch turns it off | accepted |
| [0026](0026-wall-pieces-share-tiles-with-furniture.md) | Physical wall pieces collide in their own class, so furniture can share their tile and stand flush; draw order follows the piece's facing | accepted |
| [0027](0027-title-screen.md) | A title screen shows once at each visible launch; its options live in localStorage `appearance.titleScreen`, follow the logo theme and respect reduced motion | accepted, START shutter replaced by the theme stinger in 0029 |
| [0028](0028-derived-seat-spots.md) | Seat spots are derived from placed seat tiles (stored points win; load- and save-time derivation, only for seats reachable from the door; no role, `resting`), so placed seating is sittable without hand-placed points | accepted |
| [0029](0029-logo-kit-scenes-room-plates-and-stingers.md) | The logo kit's 65 themes, scenes and stingers; real-asset hq/library/lounge room plates; the office `backgroundVariant` and the title screen's backdrop | accepted |
| [0030](0030-integrations-copy-and-download.md) | Integrations shows vendor commands to copy and official download links; replaces only ADR-0019's installer action, while its known-folder detection stays | accepted |
| [0031](0031-audio-follows-window-activity.md) | App audio follows window activity: music and interface sounds pause while the window is hidden, minimized or unfocused; DOM focus is the signal, and music resumes at the same position | accepted |
| [0032](0032-my-office-undo-and-redo.md) | My Office undoes and redoes up to 100 changes of the open office in memory, with toolbar arrows or Ctrl+Z / Ctrl+Y; the autosave writes the result like any other change | accepted |
| [0033](0033-app-update-check-and-installer-handoff.md) | App updates: one anonymous GitHub check, the fixed `Agentopia-Setup.exe` asset, and a silent install hand-off | accepted |
| [0034](0034-title-screen-moving-matched-default.md) | The title screen's backdrop defaults to Moving Matched Scene, with Matched and Gradient; the Scene option is removed and a saved Scene reads as moving matched | accepted |
