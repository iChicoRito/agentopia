# Glossary

| Word | Meaning |
|---|---|
| Harness | A coding agent program: Claude Code, Codex, OpenCode, Gemini CLI. The model behind it does not matter; Agentopia watches the harness. |
| Session | One run of a harness in one folder, with one session id. |
| Agent | Something that works inside a session. The session's own agent is the main agent, shown as the lead agent (agent id `main`). |
| Subagent | An agent another agent launched (Claude Code's `Agent` tool). It has its own id, codename, color and state, and a parent. On screen: a helper. |
| Adapter | The code for one harness that turns its files and processes into unified events (`src-tauri/src/adapters/`). |
| Unified event | An `AgentEvent`: the one format every adapter produces. |
| Agent view | An `AgentView`: the current state of one agent, as the UI sees it. |
| Agent state | One of the 20 states in the spec (discovered, coding, waiting, ...), managed by the state machine in `agents/fsm.rs`. |
| Evidence | Whether a state is `observed` (the harness reported it) or `inferred` (guessed from other signals, for example a skill name). |
| Dedupe key | A stable text id for one harness action. The same action seen twice is stored and applied once. |
| Cursor | How far a transcript file has been read: the end of its last complete line. |
| Live registry | Claude Code's `sessions/<pid>.json` files. They exist only while a session runs. |
| Waiting reason | The registry's `waitingFor`: why a waiting session waits (`permission prompt`, `dialog open`, `input needed`, ...). |
| Integration | How Agentopia follows one harness: passive (its own files and processes, no setup) or, from milestone 4, hooks and plugins. The Integrations screen lists the CLI/TUI harnesses and desktop applications it checks, with their detection status and any vendor installation guidance. |
| Detection status | One of **Detected** (an executable, an installed package or a registered AppX package proves an install), **Files found only** (config folders or leftover data, without a program that proves one) or **Not detected**. A running process is counted separately and never proves an install. |
| OpenCode plugin | `~/.config/opencode/plugins/agentic-office.js`, installed only after the user sees it. It sends OpenCode's permission prompts, questions and busy/idle to the app through the relay (ids and names only). |
| Other tools | The generic adapter: unified events any tool sends with `agentic-office-hook generic`, and presence agents. |
| Presence agent | An Other tools agent for a running program whose name the user listed. It shows only that the program runs (processing, inferred). |
| Follow | The per-harness switch on the Integrations screen. Off: that harness's events are dropped and its agents end. |
| Transcript | A harness's JSON Lines log of a session (`.jsonl`). |
| History | Events older than 30 s when processed (startup recovery, missed lines). They are stored and applied, but not pushed to the live feed. |
| Config dir | A Claude Code data folder: `~/.claude`, an Orca profile's `home`, or any `CLAUDE_CONFIG_DIR`. |
| Orca | A terminal app for coding agents. It runs Claude Code with its own config dir per profile and installs its own hooks. |
| Office view | The isometric office in the middle of the window. Each live agent is a character that walks to the department of its state. |
| Mascot | The Claude Code terminal mascot (`▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝`) as an animated sprite, always in Claude orange. Since prompt-02 it is the character of Claude models only (see Character). |
| Central Operations Hub | The name of the floor plan: one floor in three bands with a single wide central corridor. The corridor itself is one continuous walkway with a dashed centre lane and no platform, furniture or interaction point (the navy landmark platform, its consoles and chairs were all removed at the user's request), and no agent activity is tied to it. |
| Character | The pixel-art figure drawn for an agent, chosen from its model: Claude → the mascot, GPT/Codex → the purple terminal cloud, DeepSeek → the blue whale, Gemini → the blue and lavender sparkle, any other model → the Custom Agent robot in the agent's colour (`characterFor`). Subagents are always one of the 12 reference robots, picked by their task (`robotFor`). |
| Codename | An agent's name: random from the approved 50 (Atlas … Omega), kept for its whole session, also across a restart and in History. All 50 in use: a numbered repeat (`Atlas 2`). It says nothing about the app, model or task. |
| Title ("Working on") | The app's own name for an agent (chat title, helper task, folder). Shown only in the details panel and, muted, in History. |
| Department | One of the office's seven visual rooms, which use ten area ids. Rear band: Research & Planning (one open-plan room carrying `research` and `planning`), Conference Room (`conference`) and Architecture Lab (`architecture`). Front band: Lounge & Break (one room carrying `lounge` and `break`), Engineering (`engineering`, the largest room: 48 desk seats in 6 double workstations × 4 desk rows), QA & Testing (one room carrying `testing` and `review`) and Reception (`entrance`), a lobby at the front-centre between two walkways. A full-width central corridor runs between the rear and front bands. Half walls, not glass, separate the rooms; each room has its own floor and wall theme. The five required area ids are unchanged, so an older layout still loads. |
| Seat | A chair, sofa half or armchair an agent sits on (tile property `seat`). Sitting agents rest on the cushion; a backrest or near sofa arm is drawn over them. |
| Desk screen | What a workstation monitor shows while an agent sits there: code, reading, changes (diff), terminal, tests, errors, thinking, or off. |
| Chat bubble | A small pixel balloon above an agent for talk between agents: handoff (a helper started), done (a helper finished), ask (waiting on its helpers), talk (messaging another agent). No text. |
| Lead agent | The session's own agent (agent id `main`). Its helpers work for it. |
| Helper | An agent another agent launched (a subagent), for example Claude Code's `Agent` tool. |
| Area | A part of the office tied to states. Agents go to its rooms by area id: `entrance` (Reception), `engineering`, `planning`, `architecture`, `conference` (Conference Room), `research`, `testing`, `review`, `lounge`, `break`. The ten ids are unchanged. Three rooms carry two ids each, so a shared room cannot show which id an agent is in: Research & Planning carries `research` and `planning`, Lounge & Break carries `lounge` and `break`, QA & Testing carries `testing` and `review`. The five required ids are `entrance`, `engineering`, `conference`, `research` and `lounge`; the other five are optional and an older layout may lack them. A map without a room falls back: planning and architecting to `conference`, testing and reviewing to `engineering`, idle and completed to `lounge`. |
| Interaction point | A tile in an area where an agent works or rests: a desk chair, a meeting chair, a sofa seat, an armchair, the door. One agent per point; extra agents stand on free tiles of the area (never on a seat). |
| Dwell | The 1.5 s a new state must hold before the mascot walks to a new area, so quick state changes do not make it run back and forth. |
| REPLAY | A dev-only synthetic agent script for checking the office (`src/replay.ts`). Always labelled on screen; never real data. |
| Watch root | A folder the file watcher watches (a config dir's `projects` and `sessions`). |
| Hook | A command a harness runs on its own events (a session starts, a tool runs, a permission prompt opens). Agentopia installs hooks only for harnesses that need them (Codex), and only after the user approves the exact change. |
| Relay | `agentic-office-hook.exe`: the hook command. It passes the event's JSON to the app over a named pipe, always exits 0 and never prints. |
| Hook pipe | `\\.\pipe\agentic-office-v1`, the local named pipe the relay writes to. There is no network port. |
| Hook trust | Codex runs a hook the user added only after the user trusts it in Codex's "Hooks need review" screen. Codex records trust by the hook's position in `hooks.json`, so Agentopia only appends. |
| Capture mode | `AGENTIC_OFFICE_HOOK_CAPTURE=1`: the app logs each hook payload's key names and value types, never values. |
| Rollout | A Codex session file (`~/.codex/sessions/…/rollout-*.jsonl`), one per thread: a session's own thread or one subagent. |
| Code mode | Codex's way of running tools from a JavaScript cell (`exec`). The commands inside a cell show in the rollout only when they finish; hooks report them live. |
| Tray | The icon in Windows' notification area. Closing the window hides it there; monitoring goes on. Its tooltip shows the live count; its menu shows the window, switches compact mode, or quits. |
| Compact window | The main window shrunk to 480×320, always on top, showing only the office. |
| Replay | Playing a recorded session back in the office (History): its stored events run again through a fresh state machine in the backend, shown under an amber REPLAY label at 1×, 4× or 16×. Nothing live changes. |
| Retention | How long events are kept (7, 30 or 90 days; Settings). Older events, and the sessions and disconnected agents left without them, are removed. |
| Default office | The bundled office the app shows unless another office is picked on the My Office page (ADR-0024): the user's 12×12 My office, read-only, with no background. Layout setting `default`. It replaced the square 20×20 office and the 40×26 Built-in office of ADR-0015. |
| Layout | The office map: the Default office, or a Tiled map in the layouts folder that uses the built-in tiles and keeps the five required areas; it may add the other rooms (`docs/guides/setup.md`). |
| My Office | The sandbox view where the user builds their own office: painted floors and back walls, assets placed on a tile grid, and marked rooms. It shows no agents; a saved office whose rooms are ready can become the live office. |
| Saved office | A `.tmj` file in the app data `offices\` folder, written by My Office. The file stem is the office's name. Its `areas` layer holds the marked rooms and its `interactions` layer the spots made from them plus a derived `resting` spot for every placed seat they miss (the seat's area and facing, no role; stored points win, and a seat walled off from the door gets none); map properties `officeType`, `formatVersion` and the background's (`background`, `backgroundTint`, `backgroundMotion` and, for Agentopia, `backgroundTheme`, `backgroundParticles` and `backgroundVariant`). As a layout setting it is `@office:<name>`. |
| Room (My Office) | A rectangle the user marks with the Rooms tool, one per area id, never overlapping another room. Its seats become spots, the cells in front of Library shelves become look spots, and Reception gets up to four arrival spots (ADR-0017). An office is ready for agents once the five required rooms each give a spot and every spot is reachable. |
| Office type | The `officeType` property of a saved office: the preset (`blank`, `startup`, `corporate`, `lab`, `studio`) that sets a new office's starting floor and walls. It does not affect how the office is drawn. Editing an office to another type repaints only the floor and walls still in the old type's defaults. |
| Autosave (My Office) | Every change to the open office is written to its file a moment (600 ms) after the last one, one write at a time; the toolbar says Saving…, Saved, or Not saved with Retry. A new office is written when it is created (ADR-0018). |
| Undo and redo (My Office) | The builder's in-memory history of the open office: up to 100 changes, a brush stroke counting once; the toolbar arrows or Ctrl+Z / Ctrl+Y step through them; the history is cleared when another office opens or the builder closes, and is never saved (ADR-0032). |
| Background (My Office) | The animated pixel pattern around an office, never on its floor: one of twenty-five patterns, in one of fourteen dark tints (Black and Graphite among them), Still, Slow or Normal, or the Agentopia background (a logo theme's gradient, scene or matched scene, with that theme's ambient particles, adjustable from 0 to 200%, and a click sparkle burst, following Settings' logo theme or a fixed one). Saved as the map properties `background`, `backgroundTint` and `backgroundMotion`, plus `backgroundTheme`, `backgroundParticles` and `backgroundVariant` for Agentopia; the live office shows it too when that office is the layout (ADR-0018, ADR-0021, ADR-0029). |
| Scene | A logo theme's pixel-art backdrop, painted on the logo's own pixel grid and cached per size (`paintScene`). It fills the title screen's field, can sit behind the logo, and is one office backdrop variant. |
| Matched scene | The same scene repainted from the theme gradient's top, bottom and glow colours (`paintSceneMatched`), so the backdrop matches the theme without changing its layout. |
| Room plate | One saved office (`hq`, `library`, `lounge`) drawn once at art scale into transparent pixels and installed as that theme's scene painter, which copies it at 80% brightness; it replaces the kit's hand-drawn room when `whenRoomPlates` resolves. The three `.tmj` files stay editable. |
| Stinger | A short themed build-up (one per logo theme, about 1-1.6 s), all 65 the kit's own verbatim, hq/library/lounge included; played on START, on a Settings theme change and on a My Office Background theme pick over the canvas only; a pick is committed at its cut, and it is skipped under reduced motion. |
| Footprint | The tiles an asset occupies: 1×1 for most, 1×2 or 2×2 for desks, tables and sofas. The footprint comes from the asset's facing, and the far corner stays fixed when it turns. |
| Ghost | The placement preview of an asset before it is confirmed: it follows the pointer until it is parked, and a green or red mark covers its footprint to show whether it fits. |
| Asset brush | The paint tool that turns a placed asset of one family into another asset of the same family, for example one desk finish into another. |
| Soak test | A one-hour run with 30 synthetic agents sent through the hook pipe while CPU and memory are sampled (`tools/soak/`, `docs/guides/testing.md`). |
| UI sounds | Short sounds on shared controls and agent events (`src/sound/`). The general UI uses Nexus UI free files (free-item license, notice in `src/assets/sounds/ui/LICENSE-NEXUS-UI.txt`); the office builder uses SoundCN files (CC0, Kenney), except cancel on Escape, which uses the Nexus UI `hush.wav` close sound. `SoundScope` picks the library for shared controls. They play only while the app is active: the gate in `src/sound/activity.ts` stays closed while the window is hidden, minimized or unfocused (ADR-0031). |
| Logo theme | The look of the animated Agentopia wordmark in the sidebar: one of 65 colour themes (the original 50 in Classic and 15 in Agentopia Office: Golden, Summer beach, Winter, ..., Agentopia HQ, Library nook, Teal lounge), each with its own pixel particles (embers, snow, petals, aurora, rain, fireworks and more), a scene and matched scene, a stinger and a click sparkle burst. Picked in Settings → Appearance, with a live preview; kept in localStorage as `appearance.logoTheme`. It also colours the whole app unless the user turns that off with Settings → Appearance → "Use logo theme for app colors" (default on, kept as `appearance.logoThemeApp`: only `"false"` means off), and Golden keeps the neutral default colours. |
| App icon | The icon of the running app, changed together from Settings → Appearance (ADR-0022): the window's icon (title bar, taskbar button, Alt+Tab) and the tray icon. It follows the picked logo theme automatically (300 ms debounced): the theme's single "A" is kept as a 256×256 PNG in the app data folder as `app-icon.png`, applied again at the next start; Settings shows only a read-only preview, with no Apply or Use-default control (ADR-0023). The .exe file icon and Windows shortcuts do not change while the app is closed. |
| Music | The five office tracks in `src/assets/music/` and the 51 title and theme tracks in `src/assets/bgm/` (all Ogg Opus 96 kbps VBR), played by the one app-wide player in `src/music/player.ts`. It keeps playing across views; the volume is the chosen volume on Home and in My Office (the builder) and half of it on History, Integrations and Settings. It pauses when the window is hidden, minimized or unfocused and resumes at the same position; a manual pause survives (ADR-0031). |
| Title screen | The full-window screen shown once at a visible launch (ADR-0027): the Agentopia logo over the current logo theme's scene, matched scene or gradient (the `backdrop` option, Scene by default) and particles, with a START button that plays the theme's stinger and opens Home. Its options are in Settings → Appearance → Title screen and kept in localStorage `appearance.titleScreen`. Not the My Office start page, which lists saved offices. |

## Words on screen

Since prompt-02 the screens use plain words; stored values and the 20 states do not change (`src/ui/labels.ts`).

| Stored or technical | On screen |
|---|---|
| harness | app |
| subagent / main agent | helper / lead agent |
| observed / inferred | Observed / Inferred |
| tool / target | action / details |
| workspace / agent type | project folder / role |
| discovered, idle, processing, planning, architecting | Arriving, Idle, Thinking, Planning, Designing |
| researching, reading, coding, refactoring | Researching (web and docs; a Library visit that ends at a reading seat), Reading files (a codebase exploration is the same Library visit; other file reads happen at the agent's desk), Writing code, Restructuring code |
| Half wall | The waist-high partition that separates the office's rooms. A tile stands on a partition's back or left edge, blocks that edge the way glass did, and every room keeps a doorway gap. No glass partition and no potted plant stands in the office; both kinds of tile stay in the tileset for older layouts. |
| Wall theme | The look of a department's walls (prompt-05): its own face colour and pattern, with the cream cap or crown every wall shares. A wall between two rooms takes the theme of the room the camera sees; a wall facing the corridor or a walkway takes the theme of the room it encloses. The corridor and walkway back wall uses the neutral hall theme. |
| Join piece | A wall tile (`_join`) that continues a run of the same theme. It has no outline at the end it shares with the piece before it, so a run reads as one continuous wall. Doorway jambs, run starts and theme changes use the closed piece, which keeps its outline. |
| Door | A door in a doorway, in its department's style, shut or open (`room_door_*`, `entrance_door`). It opens while an agent is in the doorway or on the tile across its wall, and never blocks a path. |
| Walkway | Public floor that belongs to no department: the central corridor and the two front walkways beside Reception. It has its own light-grey hall floor and the floor plan's dashed lane, and nothing stands on it. |
| Facing | One of the four isometric directions NE, SE, SW, NW. Every character sheet covers all four; furniture, props, signs and wall pieces have a tile for each of the four, grouped by the tile's `asset` property; the NE and NW views show an object's back. |
| executing, testing, debugging, reviewing | Running commands, Running tests, Fixing a problem, Reviewing changes |
| delegating, collaborating, waiting | Handing off work, Messaging an agent, Waiting |
| permission_required, error, completed, disconnected | Needs your approval, Hit an error, Done, Left |
| state tone (`stateTone`) | The colour and icon a state shows with (prompt-06): blue for work, violet for thinking, grey for waiting or left, amber for needs approval, red for an error, green for done. Observed and Inferred also differ by icon and by a solid or dashed border. |
| prompt submitted / turn completed / plan mode | New request / Reply finished / Planning mode |
| hooks / passive | live updates / reads its files |
