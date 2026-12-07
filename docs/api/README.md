# API conventions

Agentopia has no HTTP API ([openapi.yaml](openapi.yaml) says so). The window talks to the Rust backend over Tauri IPC: commands it calls, and events the backend pushes.

- Base URL: none. Commands go through `invoke` from `@tauri-apps/api`; wrappers live in `src/ipc/backend.ts`.
- Auth: none. IPC is local to the app's own window.
- Errors: a failed command rejects its promise with an error string.
- Versioning: none yet; the UI and backend ship in one binary. Shared types: `src-tauri/src/events/model.rs`, mirrored by hand in `src/types/agent.ts`. Fields are camelCase, enum values snake_case, missing values `null`.
- `AgentView.name` is the agent's codename (random from the approved 50, kept for its session and across restarts; `src-tauri/src/agents/codenames.rs`). `AgentView.title` is the harness's own name for the agent (chat title, helper task, folder), or `null`.

## Commands

| Command | Arguments | Returns |
|---|---|---|
| `get_snapshot` | none | `{ seq, agents: AgentView[], identities: { key, name, color }[] }`. `identities`: the codename and colour of every stored agent, so feed rows of agents that ended before this run show the names the office used. |
| `get_recent_events` | `limit` (capped at 1000) | `AgentEvent[]`, the newest `limit`, oldest first |
| `get_monitor_status` | none | `{ configDirs, watchedRoots, liveProcesses, integrations: Integration[], products: ProductStatus[], errors, startedAtMs }`, refreshed by the backend at startup and every 10 s |
| `preview_hooks` | `harness` (`codex` or `open_code`), `action` (`install` or `remove`) | `HookPreview { file, diff, token, changes }`. Changes nothing. `diff` is a unified diff with 3 lines of context. |
| `set_integration_enabled` | `harness`, `enabled` | nothing. Saved as setting `integration.<harness>.enabled` (on by default), so it survives a restart. Off: the harness's live agents end (inferred) and its events are dropped; its adapter keeps following it. On again: agents it ended that still run come back (inferred). |
| `set_generic_signatures` | `text`: program names, separated by commas or lines | the names kept (lower case, `.exe` dropped; only letters, digits, `.`, `_`, `-`; at most 64 characters; `claude`, `codex`, `opencode`, `gemini`, `node`, `bun` refused). Saved as setting `generic.signatures` and applied at once: a running program with one of these names shows as an Other tools agent, processing (inferred), until it is gone from the process scan (inferred). The text is at most 16 KiB; a longer paste is refused before it is parsed. |
| `list_layouts` | none | the custom layouts: names of the `.tmj` files in `%APPDATA%\com.agenticoffice.desktop\layouts\` (letters, digits, space, `_`, `.`, `-`; at most 50, sorted). The starter copy `default-office` is not listed: it is the bundled office. |
| `read_layout` | `name` | that layout's Tiled JSON text (at most 2 MiB). The window checks it (`validateLayout`) before drawing; a broken one is not used. A name that breaks the name rule, or one Windows keeps for a device (`CON`, `NUL`, `COM1`, `LPT9`), is refused. |
| `open_layouts_folder` | none | nothing. Creates the folder, copies the Default map (as `default-office.tmj`) and its tileset (`tiles.tsj`, `tiles.png`) into it unless files of those names exist, and opens it in Explorer. |
| `list_offices` | none | the user's saved offices: names of the `.tmj` files in `%APPDATA%\com.agenticoffice.desktop\offices\` (the same name rule as layouts: letters, digits, space, `_`, `.`, `-`; at most 500, sorted). Unlike layouts, no name is hidden: `default-office` is an ordinary office name, and the higher cap means a saved office never drops off the list and so stays loadable. |
| `read_office` | `name` | that office's Tiled JSON text (at most 2 MiB). The window checks it with `fromTmj` before opening it; a broken one is not used. A name that breaks the name rule, or one Windows keeps for a device (`CON`, `NUL`, `COM1`, `LPT9`), is refused. |
| `save_office` | `name`, `text` | the name. Writes `offices\<name>.tmj` (creates the folder), replacing a file of that name; the text is at most 2 MiB. Written atomically (a temp file, then a rename). A name Windows keeps for its own devices (`CON`, `NUL`, `COM1`, `LPT1`) is refused, because the save would write to a device instead of a file. A saved office is a My Office document: its `areas` layer holds the rooms the user marked and its `interactions` layer the spots made from them (ADR-0017), so one whose five rooms are ready can be chosen as the layout `@office:<name>`. My Office calls it a moment after each change (autosave, ADR-0018) and once when an office is created. |
| `delete_office` | `name` | nothing. Removes `offices\<name>.tmj`; a name that breaks the name rule, or one Windows keeps for a device (`CON`, `NUL`, `COM1`, `LPT9`), is refused, so nothing outside the folder can go. A missing file is an error. Before calling it, My Office moves a layout setting that names the office to `"default"` (ADR-0018). |
| `rename_office` | `from`, `to` | nothing. Renames `offices\<from>.tmj` to `<to>.tmj`. Refused when `from` does not exist, when `to` breaks the name rule or is a Windows device name, or when another office already has the name `to` in any case; `lab` to `Lab` (the same file) is allowed and changes only the spelling. My Office then writes the edited office under the new name and moves a layout setting that names the old one (ADR-0018). |
| `set_agent_color` | `key` (an agent key), `color` (0–15) | nothing; a color out of range is an error. The live agent gets that color (the choice wins over uniqueness; new agents avoid it like any color in use). It is saved with the agent's view, so it lasts for the agent's session, also across a restart. An unknown key changes nothing. Since prompt-06 the UI has no color picker and does not call it. |
| `list_sessions` | `workspace` (or `null` for all) | `SessionSummary[]`, newest start first, at most 300: `{ key, harness, sessionId, name, title, workspace, model, startedAtMs, lastEventAtMs, endedAtMs, live, events, agents }`. `name`: the lead agent's codename (from its stored view; null for sessions whose agent rows were pruned); `title`: the app's own name for the session. `live`: an agent of the session is live now. |
| `get_replay` | `sessionKey` | `{ frames: ReplayFrame[], truncated }`. The session's stored events (the first 10,000, in arrival order) run through a fresh state machine, seeded with the codenames and colours stored for the session's agents (so a replay shows the same names as the live office and History); nothing live, stored or notified changes. `ReplayFrame` = `{ tMs, agents: AgentView[], removed: string[], events: AgentEvent[] }`, shaped like `agents://changed`. Frame times never go back; timers run once per replayed second for 31 s after each event. |
| `get_settings` | none | `AppSettings` (camelCase): `{ autostart, retentionDays, notifyPermission, notifyError, notifyCompleted, layout }`. `layout` is `"default"` (the Default office), a layout name, or `"@office:<name>"` for an office saved from My Office (ADR-0017). `autostart` is read from Windows (its `Run` entry), not stored. |
| `save_settings` | `settings`: the whole `AppSettings` | the settings now in effect. Retention (7, 30 or 90 days) and the layout name are validated before Start with Windows changes. If the startup change fails, nothing is saved. Otherwise the other settings are stored, and a retention change schedules pruning. |
| `set_app_icon` | `png`: PNG bytes (an array of numbers), or `null` | nothing. Sets the running app's window icon (title bar, taskbar button, Alt+Tab) and its tray icon at once, and saves the bytes as `app-icon.png` in the app data folder, so the next start applies them before the window shows. `null` puts the default icon (the bundled golden "A", ADR-0023) back on both and deletes that file. A PNG over 2 MiB is refused, as is one with a declared side over 1024 px: the size is read from the PNG header before anything decodes it, so a small file that would decode to huge pixels cannot run the app out of memory. Bytes that do not decode are also refused; an error changes nothing. Shortcuts and the .exe file keep the original icon while the app is closed (ADR-0022). |
| `set_compact` | `compact` | nothing. `true`: the window becomes a small (480×320) always-on-top window with only the office, and its place and size are kept; `false`: back to them. Also in the tray menu ("Compact window"). Emits `app://compact`. Not remembered across restarts. |
| `apply_hooks` | `harness`, `action`, `token` from the preview the user saw | nothing. Fails, and changes nothing, if the file changed since the preview or the relay is missing. Before writing, it keeps a backup and copies the relay. It writes atomically (temp file, then rename). Repair is `install` again: it adds only the missing entries (for OpenCode it rewrites our plugin file). For OpenCode, remove deletes the plugin file. |
| `open_product_download` | `product` (a catalog product ID), `platform` (`windows` or `macos`, optional; Windows is the default) | nothing. Opens only a Desktop product's static catalog URL for that platform in the system browser, through the backend's `explorer.exe`, taken from `%SystemRoot%` when `SystemRoot` is set and the bare name otherwise; an unknown ID, a CLI/TUI ID, an absent platform entry or a Windows build below the vendor's stated floor is refused. The URL never comes from the window, and nothing is executed. |

Agentopia has no install execution command. Installation information is display-only: `commands` carry vendor text the user copies, `downloads` carry static URLs the user opens, and the backend runs neither. The hook and plugin commands (`preview_hooks`, `apply_hooks`) are a separate path and keep their own IPC.

## Events

| Event | Payload | When |
|---|---|---|
| `agents://changed` | `{ seq, agents: AgentView[], removed: string[] }` | At most every 100 ms while anything changes |
| `events://appended` | `{ events: AgentEvent[] }` | New events less than 30 s old (older ones are history: stored, not pushed) |
| `app://visible` | `{ visible: boolean }` | The window was hidden to the tray or minimized (`false`), or shown or restored again (`true`). The office stops drawing while it cannot be seen (WebView2 keeps drawing a minimized page). At start the UI asks the window (`isVisible`), so a start with `--hidden` draws nothing. The UI also treats it as one of its audio activity signals: music and interface sounds stay silent while the window is not shown (ADR-0031). |
| `app://compact` | `{ compact: boolean }` | The window switched to compact mode (only the office, always on top) or back. |

Load order in the UI: subscribe to both events, then call `get_snapshot`. Changes that arrive before the snapshot are applied after it; any change with `seq` at or below the snapshot's `seq` is already included.

`Integration` (one per known harness, for the Integrations screen): `{ harness, kind: "cli" | null, status: "detected" | "files_found_only" | "not_detected" | null, evidence: { path, kind: "program" | "config" | "data" | "package" | "appx" }[], lookedIn: string[], programs: string[], commands: InstallCommand[], guideUrl: string | null, note: string | null, found: string[], program: string | null, monitoring: "passive" | "not_supported", running, lastEventMs, hooks: HookInfo | null, enabled }`. `enabled` is false when the user turned the harness off. The `generic` row (Other tools) has `kind` and `status` null, empty evidence and action lists, and the watched program names in `found`. `program` is the full path of the harness's CLI when found, else null. `lookedIn` records the marker `PATH` once when PATH was searched, then each candidate install folder the lookup checked.

`ProductStatus` describes each of the 14 catalog products using `{ id, name, kind: "cli" | "desktop" | "tui", status, evidence, lookedIn, programs: string[], commands: InstallCommand[], downloads: Download[], guideUrl: string | null, note: string | null, installed, found: string[], program: string | null, running, harness: Harness | null }`. `installed` is true only when `status` is `detected`; a running process is counted in `running` and never proves an installation. The screen reads `status`; `installed` stays for compatibility. The `found` list contains details, including executable paths, package IDs and data folders. The count comes from the latest scan of product processes.

In both row types, `programs` names the executable and alias names the row is invoked as. It is display metadata for locator guidance and is never read by detection; it is empty for Other tools.

`harness` names the card that carries session activity. Claude Desktop, ChatGPT Desktop and OpenCode Desktop use their existing harness cards. Antigravity, DeepSeek, Pi, OMP, Hermes and Command Code CLI use Other tools. Command Code Desktop reports product presence and sets `harness` to null. Agent activity comes from the unified event stream.

`InstallCommand` = `{ os: "windows" | "macos", shell: "powershell" | "cmd" | "terminal", command, needs: string | null, sourceUrl }`: the literal vendor text, the environment the user pastes it into, a prerequisite when the vendor states one, and the vendor page it was verified against. `Download` = `{ os, url, requirements: string | null }`. The lists are static catalog values and may be empty; the UI copies command text or opens a static URL, and never runs either. The approved Windows and macOS sources are the Task 2 table in the [milestone 19 plan](../../.claude/plan/agentic-office-plan.md#task-2-populate-the-verified-catalog); each catalog command repeats its page in `sourceUrl`, and the screen shows that URL as text.

`HookInfo` (for Codex hooks and the OpenCode plugin, when the harness has a hook target and any evidence was found: an executable or at least one config folder, so a files-found-only row too): `{ file, state, missing: string[], relayPresent, lastHookMs }`. `state` is one of:

- `not_installed`
- `installed`
- `partial`: some of our entries, or the relay copy, are missing; Repair fixes it.
- `unreadable`: not JSON, not shaped like a hooks file, or formatted by hand. Such a file is never edited. For OpenCode: a file at our plugin path that Agentopia did not write (no `Agentic Office OpenCode plugin` first line); it is never touched.

`lastHookMs` is the newest hook message from that harness since the app started.

Our entries are appended at the end of each event's list. Every other byte stays as it was, because Codex keys hook trust by position. Codex asks the user to trust new hooks the next time it starts. Agentopia never writes Codex's `config.toml`.

Other tools (generic adapter): any tool can send unified events with `agentic-office-hook generic` and one JSON object on stdin:

```json
{"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "coding", "tool_name": "edit", "target": "src/a.rs", "id": "e2"}
```

- Required: `tool` and `session` (letters, digits, `.`, `_`, `-`; 1–64 characters) and `kind` (an `EventKind` name, for example `session_started`, `prompt_submitted`, `tool_started`, `tool_finished`, `tool_failed`, `permission_requested`, `turn_completed`, `session_ended`).
- Optional: `agent` and `parent` (same characters; default agent `main`), `state` (an `AgentState` name), `evidence` (`observed` or `inferred`; default `inferred`), `id` (dedupe: the same id is stored once; without one, every event is its own), `ts_ms` (Unix ms; a time in the future or more than a day old is replaced by the arrival time), and the texts `name`, `agent_type`, `model`, `workspace`, `tool_name`, `target` (redacted, at most 160 characters).
- Anything else wrong (an unknown kind or state, a bad name) drops the whole event. The session is `<tool>:<session>`; the source is `plugin`. A session that sends nothing for 10 minutes ends (inferred).

OpenCode plugin: `~/.config/opencode/plugins/agentic-office.js`, a file of our own (template `src-tauri/src/integrations/opencode-plugin.js`, with the relay path filled in). OpenCode loads it at start. For each `permission.asked`, `permission.replied`, `question.asked`, `question.replied`, `question.rejected` and `session.status` event (also their `.v2.` names) it runs the relay as `agentic-office-hook open_code` with `{event, session_id, request_id, permission, pattern, status}`: ids and names only, plus the first permission pattern (a command or path, redacted by the adapter).

## Hook pipe

Harness hooks reach the backend through the hook relay `agentic-office-hook.exe` (source: `src-tauri/src/bin/agentic-office-hook.rs`) and a local named pipe. There is no network port.

- Pipe: `\\.\pipe\agentic-office-v1`. Remote clients are rejected. Only one app instance can own it; a second instance stays passive and shows an error.
- A harness runs `agentic-office-hook <harness>` with the hook's JSON on stdin. `<harness>` is a `Harness` value such as `codex`.
- The relay sends one message per connection, then closes. Protocol v1, shared code in `src-tauri/src/hook_protocol.rs`:

```json
{"v":1,"harness":"codex","receivedAtMs":1795491043000,"payload":{"...": "the hook's JSON, unchanged"}}
```

- Relay rules: it always exits 0 and never prints. A 500 ms watchdog ends it. If no app is running, it exits at once. It retries a busy pipe for up to 150 ms. A payload over 8 MiB is not sent. A harness name outside `[a-z_]{1,32}` sends nothing.
- Server rules: a message over 8 MiB + 4 KiB, a client that sends nothing within 2 s, a version other than 1 and an unknown harness are dropped. Messages go to the adapter of their harness only.
- Capture mode: start the app with `AGENTIC_OFFICE_HOOK_CAPTURE=1`. Each payload's shape is logged (target `hook_capture`): its key names and value types, plus the event's name (`hook_event_name` for Codex, `event` for the OpenCode plugin, `kind` for Other tools; identifiers only). Keys that look like paths, or are longer than 64 characters, show as `<key>`. Values are never logged, because payloads hold prompts and code.
