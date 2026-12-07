# Agentic Office — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: `superpowers:executing-plans` (native, recommended) or `superpowers:subagent-driven-development`. Steps use `- [ ]` checkboxes. Commit only when the user asks (`.claude/rules/git.md`); the folder is not a git repo yet.

## Status (updated 2026-11-27)

| Milestone | State |
|---|---|
| M1 — App foundation, monitoring engine, Claude Code | **Done and verified.** The user said to continue (2026-11-24). |
| M2 — Passive permission and waiting, Integrations screen | **Done and verified** (136 Rust tests, 15 UI tests, all live checks pass). The user moved on to M3 (2026-11-24). Rescoped with the user: Claude Code needs no hooks (ADR-0004). |
| M3 — Office and characters | **Done and verified.** The user moved on to M4 (2026-11-24). Final review fixed. Style sample approved (2026-11-24). All M3a and M3b tasks done: 80 Vitest + 136 Rust tests, clippy clean, live office with real agents, CSP verified, 30 mascots at 60 fps. |
| M4 — Hook system and more harness adapters | **Done.** The user moved on to M5 (2026-11-25). M4b check-in (2026-11-25): final review fixed (6 important + 3 re-graded minors, all RED→GREEN), OpenCode live run repeated after the fixes; 254 Rust lib tests, 88 Vitest. M4b: OpenCode (database + opt-in plugin, installed after the user approved each diff), Gemini CLI (unverified), Other tools (generic), per-harness Follow switch. Earlier: **M4a done.** All 5 live checks pass (ledger); they found 4 bugs, all fixed with tests (Rust: 201 lib + 7 relay tests pass). Detailed tasks below, approved by the user (2026-11-24). M4a: hook relay, named pipe, capture mode, installer, Codex. M4b: OpenCode, Gemini CLI (unverified), generic adapter, per-harness enable/disable. Stops: M4a Task 8 (real `hooks.json` diff), end of M4a (check-in), end of M4b (fresh review, check-in). |
| M5 — Desktop features, history and replay, QA | **Done, verified, and accepted by the user** (final check-in 2026-11-26). The interactive OpenCode turn, tray compact exit, installed autostart, live color persistence, and one-hour installed-build soak passed. The soak stored all 33,230 events, held memory below baseline, and used 0.10% of one core in hidden WebView2. Windows logged delivery of all three notification types, and the user confirmed that all three banners appeared with Agentic Office as the sender. The rebuilt installed release kept a real Codex session active through an app restart and recorded exactly one start and one end. |
| M6 — prompt-02: office, characters, seating, words | **Done and accepted by the user** (final check-in 2026-11-26; previews approved the same day). 163 Vitest + 318 Rust lib + 7 relay tests, clippy clean, live checks on demo, stress and real data (ledger). Redo of `prompts/prompt-02.md` from the M5 baseline; the earlier attempt in the sibling folder `Agentic Office-ui` was rejected and nothing is copied from it. |
| M7 — a larger office: ten departments, forty desks | **Done and accepted by the user** (final check-in 2026-11-26). "Too many agents cannot get on a computer": the office grows from 24×18 to 40×26 tiles, one floor, and Engineering from 16 to 40 desk seats (5 double workstations × 4 rows). New rooms Planning, Architecture, QA lab, Review and Break room; a server alcove (racks behind glass, decor only) in Engineering. Area ids add `planning`, `architecture`, `testing`, `review` and `break`; `REQUIRED_AREAS` stays the five, so old layouts still load and a missing room falls back. States route planning → Planning, architecting → Architecture, testing → QA lab, reviewing → Review; idle and completed split between Lounge and Break room, one room per agent for its session. Walk speed 3.5 → 4.5 tiles/s. 14 tiles appended (tv, game_console, lava_lamp, bean_bag, arcade, three signs and three sign stands). ADR-0011 records it and supersedes the size and department parts of ADR-0010. Constraints: append-only tileset, old layouts keep loading, integer zoom 1..6. |
| M9 — Central Operations Hub: one floor, three bands, central corridor | **Done and accepted by the user** (2026-11-26 / follow-ups 2026-11-27). The 40×26 floor is rebuilt as one Central Operations Hub in three bands: rear Research & Planning / Conference / Architecture Lab (ty 1-8), a full-width public stone corridor (ty 10-12) with a bare navy platform as the hub landmark, front Lounge & Break / Engineering / QA & Testing (ty 14-24), and the two-row Reception strip at the front-centre, with the corridor left as one continuous stone run (no platform, no furniture). Seven visual rooms on the ten unchanged area ids, so ids, `REQUIRED_AREAS`, fallbacks and the activity table are untouched and old layouts still load. Engineering is the largest room at 168 tiles with 24 double workstations = 48 seats; the QA lab holds the server bank and two NE-facing PC desks. The entrance moved to the front-centre: `DOOR = (20,24)` with the appended `door_x_cream` tile at (20,25) — gid 245, after every earlier gid, so saved layouts keep their tiles. 118 half-wall pieces (117 distinct tiles) in seven runs with doorway gaps. 215 Vitest tests, `tsc` clean, `validateLayout(DEFAULT_MAP)` empty, generated assets byte-identical on repeat `npm run art`. ADR-0013. Two user follow-ups after the first preview: the hub's consoles and chairs were removed (bare platform), and the QA room got the server racks plus two NE-facing PCs. |
| M8 — prompt-03: half walls, Library visit, follow camera, foldable helpers | **Done and waiting for the user's check-in** (2026-11-26). Glass partitions and potted plants leave the floor (both tiles stay in the tileset for old layouts); every department is bounded by waist-high half walls that keep the glass runs' doorway gaps. Exploration is a Library visit: walk to a bookshelf, look for a book, then read at a seat. The camera follows the selected agent from either the sidebar or the office and keeps tracking it. A parent's helpers fold and unfold in the agent tree. Every character sheet covers all four facings; furniture covers both visible planes, with armchairs in all four. Furniture was re-laid per department with a clear aisle and no piece in a wall. ADR-0012 records it. |
| M10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props | **Done; previews approved by the user (2026-11-27).** The office follows the user's floor plan with the same seats: Reception is a lobby centred on the door between two walkways, the front rooms run rows 13-21, every room has one floor and walls in its own theme with a shared cream trim, wall runs join without seams, the corridor and walkways are a hall floor with dashed lanes, and twelve props (48 sprites) are added in four facings (ADR-0014). Follow-up: each department's PC desks have their own style (`workstation_oak`, `_white`, `_slate` in Engineering's three team pods, `_test` and `_review` in QA). Follow-up: every doorway has a door in its department's style with an open twin, and the entrance a glass double door; the office opens a door while an agent goes through. 226 Vitest, `npm run build`, two byte-identical art runs, the first 248 tiles unchanged except `rack_ne`/`rack_nw`. Not run live in the app. |
| M13 — prompt-08: My Office sandbox (Kairosoft-style office builder) | **Done and verified; waiting for the user's check-in** (2026-11-27). The nav item "Office" is now "Agentopia", and a new "My Office" view lets the user create an office: a name, a size (12×12, 20×20, 32×24 or custom 8–48), and one of five types. In it the user paints floors, back walls and asset finishes with existing art variants only. Assets come from an in-game side panel (6 categories, fixed 240 px, legacy items behind "Show legacy") and are placed on the tile grid with a ghost preview: green or red diamonds under the footprint, ✓ / ✕ / ⟳, Enter, Esc, R and the arrow keys. A placed asset is edited by right-click: move, rotate, confirm, cancel or remove. Offices are saved and loaded as Tiled `.tmj` files in the app data folder `offices\` (ADR-0016). Built by 4 OpenCode workers (DeepSeek V4.1 Flash) with 2 subagents each per phase, coordinated by Claude through Orca. The checks: Vitest 412 passed plus 1 known flaky timeout (`tools/pixel-art/icon.test.ts`, which passes alone), `npm run build`, `cargo test` 330 + 7, clippy clean, and browser walkthroughs of every test item on a Vite page with a stub backend. The real Tauri window was not driven: the app was not running at check time. Rulings and results: the progress ledger, Milestone 13. |
| M15 — prompt-10: My Office management, autosave, backgrounds, smoke, trackpad fix | **Done; waiting for the user's check-in** (2026-11-28). Saved office cards get a right-click menu (Edit, Delete); Edit reuses the redesigned office dialog for name, size and type; changes save by themselves (no Save button); a pixel smoke puff plays where an asset lands; the Assets panel is 288 px with icon tabs and three columns; a Background tab offers fifteen animated patterns in fourteen tints (Black included) and three speeds, saved with the office and drawn on the Agentopia page too; the window no longer scrolls or bounces under trackpad swipes. ADR-0018. 489 Vitest, 333 + 7 Rust, clippy clean, build passes; browser walk on a stubbed Vite page. Not run in the real WebView2 window. |

- M1 results: `cargo test --lib` 121 passed and 2 ignored (the ignored ones are hand-run checks on real local data). Vitest: 12 passed. `cargo clippy --all-targets -- -D warnings`: clean. All six live checks pass.
- The final M1 review found 0 critical, 5 important and 10 minor issues. All important issues and 5 minor ones are fixed. The other 5 minor ones are in **Open items carried from M1**.
- Every decision made during implementation, with its cost, is in `agentic-office-progress.md` next to this file. Where the code differs from the first version of this plan, the text below says **As built**.

## Context

`prompts/prompt-01.md` asks for **Agentic Office**: a local-first Tauri v2 desktop app. It finds AI coding agents already running on this PC (Claude Code, Codex, OpenCode, Gemini CLI and others), turns what they really do into one event stream, and shows each agent and subagent as an animated Claude Code mascot in an isometric pixel-art office. When this plan was written, the project folder was an empty agents-md-kit template: docs with placeholders, no code, no images. The prompt sets the priority itself: monitoring accuracy first, visual complexity second, and never fake activity.

**Goal:** A Windows desktop app that detects live coding-agent sessions with no setup, shows true per-agent state (with an observed or inferred label), and draws it as an office with characters that move.

**Architecture:** A Rust backend owns everything about monitoring. Harness adapters read processes, session files and (from M2) hook events, and turn them into one `AgentEvent` format. That format passes through a dedupe step into SQLite and into a backend state machine (FSM). The React/PixiJS frontend only sees the unified `AgentView` and `AgentEvent` types over Tauri IPC, never a harness-specific format.

**Tech Stack:** Tauri 2, Rust (tokio, sysinfo, notify, rusqlite, serde, tracing, uuid), React + TypeScript + Vite, PixiJS 8 (WebGL), Zustand, Tailwind CSS 4, SQLite, Windows named pipe.

**As built (versions):** Tauri 2, React 19.1, Vite 8.0, TypeScript 6.0, Tailwind 4.3, Zustand 5.1, Vitest 5.1; tokio 1.54, sysinfo 0.40, notify 9.0, rusqlite 0.43 (bundled), Rust edition 2024. PixiJS arrives in M3.

**Spec:** `prompts/prompt-01.md`

## Decisions made with the user

| Topic | Decision |
|---|---|
| Reference images | The user adds the 4 images to `references/`. All office art follows them. M3 starts by reading them. |
| Character | The Claude Code **terminal mascot** (`▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝`): a 12-wide body with two eye notches, side arms and 4 legs. One color per agent. |
| Art production | Authored as code: palette-limited pixel grids plus one isometric light and outline system. Exported as PNG and Aseprite-style JSON. The map is Tiled `.tmj`/`.tsj`, so all of it can be edited in Aseprite and Tiled later. |
| Delivery | 5 milestones. Each ends runnable and tested. **Stop for a user check-in after each.** |

## My calls (the user can correct these at plan review)

- Windows 11 first (named pipes, `%APPDATA%`, `%LOCALAPPDATA%`). No macOS or Linux work now.
- npm as the package manager. `@tauri-apps/cli` comes from npm (no global Tauri CLI is installed).
- **Passive monitoring first.** Claude Code is fully visible with zero setup (see Ground truth). Hooks are an opt-in upgrade, installed only after the user approves an exact diff. Claude Code needs none (ADR-0004); the hook system arrives in M4 for the harnesses that need it.
- Hook relay: a tiny separate Rust exe copied to `%LOCALAPPDATA%\AgenticOffice\bin\`. Hooks are registered with `async: true`. The exe always exits 0, prints nothing, and has a 500 ms hard deadline. **As built (M4):** the copy lives in `%LOCALAPPDATA%\com.agenticoffice.desktop\bin\` (the app's own data folder); Codex's SessionEnd hook is synchronous because Codex runs it that way.
- Named pipe only. No local HTTP server, so no ports and no firewall prompts.
- The FSM lives in the backend, so it keeps working while the window is hidden and can drive notifications.
- Store metadata only: tool names, file paths, truncated and redacted commands. Never store prompt text, file contents or tool output.
- One-floor office first. A staircase appears only as decor if the references show one. Multi-floor comes later, if wanted.
- Coverage: Claude Code, Codex and OpenCode in full (installed here, so testable). Gemini CLI built from its docs and labeled "unverified". DeepSeek harness and Command Code use the generic adapter until they are installed.
- Execution: **native** (I implement every task and verify it, with a review at the end of each milestone). The tasks all share one event model, so subagents per task would rebuild context again and again.

## Ground truth found on this machine (2026-11-24)

- **Toolchain:** Rust 1.98.1 MSVC, Node 24.15, npm 11, pnpm 11, VS Build Tools 2022, WebView2 157, Python 3.12. Not installed: Tauri CLI, Aseprite, Tiled, Gemini CLI, DeepSeek harness, Command Code.
- **Claude Code 2.1.330:** native `~\.local\bin\claude.exe`. Orca launches it with `CLAUDE_CONFIG_DIR=%APPDATA%\orca\claude-profiles\<id>\home`. In that profile, `projects/`, `tasks/` and `transcripts/` are **junctions** to `~/.claude/…`. `settings.json` and `sessions/` are separate, real files.
- **Live registry** `<config>/sessions/<pid>.json`: exists only while the process runs. Keys: `pid, sessionId, cwd, startedAt (ms), procStart (Windows FILETIME), version, kind, entrypoint, name, status ("busy"…), updatedAt, statusUpdatedAt`.
- **Transcript** `<config>/projects/<slug>/<sessionId>.jsonl`:
  - `type` values: user, assistant, attachment, system, `permission-mode` (`permissionMode`: plan/auto/…), `ai-title` (`aiTitle`), queue-operation, file-history-snapshot, and many meta types (ignore those).
  - Common keys: `uuid, parentUuid, sessionId, cwd, gitBranch, version, timestamp, isSidechain`.
  - `message.content[]` block types: text, thinking, `tool_use{id,name,input}`, `tool_result{tool_use_id,is_error}`. Also `message.model`, `message.stop_reason` and `toolUseResult`. Each assistant line holds one content block.
  - A turn ends on `stop_reason` `end_turn` or `stop_sequence`, or on a user line that starts `[Request interrupted by user` (Esc, or a rejected tool).
  - Not prompts: user lines with `isMeta` or `isCompactSummary`, and local slash-command lines (`<command-name>`, `<local-command-…>`). A `<task-notification>` line is a prompt. Model `<synthetic>` is not a real model.
- **Subagents:** each has `<sessionId>/subagents/agent-<agentId>.jsonl`, whose lines carry `agentId`, `isSidechain:true` and the parent's `sessionId`. Each also has an `agent-<agentId>.meta.json`. Claude writes it when the subagent starts (`agentType, description, toolUseId, spawnDepth, model`) and rewrites it with `finished: true` when the subagent ends. (An M1 ruling first said the file is written only at the end. That was wrong and is corrected.) In the parent transcript, the `Agent` tool result is `toolUseResult{status:"async_launched", agentId, isAsync}`. The meta's `toolUseId` names the `Agent` call that launched the subagent, in the main transcript or in another subagent's transcript (nested subagents).
- **Live status (read from the 2.1.330 and 2.1.331 binaries):** `sessions/<pid>.json` is rewritten whenever `status` changes, a moment before the matching transcript lines (Claude flushes transcript writes on a 100 ms timer): `"busy"` (working, including background subagents), `"idle"`, `"shell"` (idle while a background shell such as a dev server runs), or `"waiting"` plus `waitingFor`. `statusUpdatedAt` is the time of the change. `waitingFor` values: `"permission prompt"` (the default for tool permission dialogs, also used for plan approval), `"input needed"` also for AskUserQuestion, `"sandbox request"`, `"worker request"`, `"input needed"` (MCP elicitation and similar), `"dialog open"` (local commands such as `/model`), `"goal proposal"`.
- **Claude hook payloads (read from the 2.1.330 binary; used only if Claude hooks are ever added):** every payload has `session_id, transcript_path, cwd, permission_mode, prompt_id`, plus `agent_id, agent_type` inside a subagent. PreToolUse, PostToolUse and PostToolUseFailure add `tool_name, tool_input, tool_use_id` (and `tool_response` or `error`, `duration_ms`). PermissionRequest adds `tool_name, tool_input, permission_suggestions` (no `tool_use_id`). SubagentStart adds `agent_id, agent_type`; SubagentStop adds `agent_transcript_path, last_assistant_message`. Stop adds `last_assistant_message`; SessionStart `source, model`; SessionEnd `reason`; UserPromptSubmit `prompt`. Transcript user lines carry the same `promptId`. Only tool and subagent hooks share an id with transcript events, so only they would dedupe.
- **Orca hooks:** `orca-agent-hook.exe claude` is registered on 16 Claude events (SessionStart, UserPromptSubmit (async), Stop, StopFailure, SubagentStart/Stop, TeammateIdle, Pre/PostToolUse, PostToolUseFailure, PermissionRequest, PostCompact, SessionEnd, Elicitation, ElicitationResult, PostToolBatch). The registration is in both `~/.claude/settings.json` and the profile's settings, plus `rtk hook claude` on PreToolUse(Bash).
- **Codex CLI 0.172.0** (checked 2026-11-24, read-only; npm `codex.cmd`). Orca uses `~/.codex` (its hooks are there). Orca's own `%APPDATA%\orca\codex-runtime-home\home` has rollouts only up to 2026-09-08. `CODEX_HOME` moves the home.
- **Codex `hooks.json`** (`~/.codex/hooks.json`, 2-space JSON): Orca's `C:/Users/<user>/.orca/agent-hooks/codex-hook.cmd` (timeout 10, Interrupt 3) on SessionStart, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, SubagentStart, SubagentStop, Stop, Interrupt; rtk's `rtk hook codex` is PreToolUse group 1 with matcher `Bash`.
  - Schema (Codex source via context7): `{"hooks": {"<Event>": [{"matcher"?, "hooks": [{"type":"command", "command", "commandWindows"?, "timeout" (s), "async" (bool), "statusMessage"?, "onFailure"?}]}]}}`. Events: PreToolUse, PermissionRequest, PostToolUse, SessionStart, SessionEnd, UserPromptSubmit, SubagentStart, SubagentStop, Stop, Interrupt, Pre/PostCompact, Pre/PostModelRequest.
  - On Windows a command runs as `%COMSPEC% /C <command>`. `async` hooks run in the background (at most 8 at once). SessionEnd always runs synchronously; SessionEnd and Interrupt timeouts are clamped to 1–3 s. All matching sync hooks run at the same time. Exit 0 with empty stdout means no decision.
  - **Trust:** hooks the user adds are untrusted until approved in Codex ("Hooks need review": Review hooks / Trust all and continue / Continue without trusting (hooks won't run)). Codex stores trust in `config.toml` as `[hooks.state."<hooks.json path>:<event_snake>:<group>:<handler>"] trusted_hash = "sha256:…"`. The key is the hook's position, so a group inserted before another tool's group would make Codex ask to trust that tool's hooks again; appended groups leave them trusted.
  - Payloads (from Codex's `schema.rs`; M4a Task 8 confirms with capture mode): every event carries `session_id, turn_id, agent_id?, agent_type?, transcript_path, cwd, hook_event_name, model, permission_mode`. PreToolUse adds `tool_name, tool_input, tool_use_id`; PostToolUse also `tool_response`; SessionStart `source` (startup|resume|clear|compact|fork); UserPromptSubmit `prompt`.
  - **Captured (M4a Task 8, Codex 0.172.0, capture mode, key names and types only):**
    - SessionStart `{session_id, transcript_path, cwd, hook_event_name, model, permission_mode, source}`, all strings, no `turn_id`.
    - PreToolUse `{session_id, turn_id, transcript_path, cwd, hook_event_name, model, permission_mode, tool_name, tool_input: {command}, tool_use_id}`, all strings.
    - PostToolUse is the same plus `tool_response` (a string, not an object, so there is no exit code field).
    - Every captured tool call had `tool_input = {command}`, including the commands run inside code-mode cells: hooks fire for each nested command, live, as a Pre/Post pair.
    - 23 hook messages in one session; relay-to-monitor latency was 1–5 ms.
    - Run 2 (with a subagent, an approval prompt, and `/exit`) captured the other four events:
      - SubagentStart `{session_id, turn_id, transcript_path, cwd, hook_event_name, model, permission_mode, agent_id, agent_type}`.
      - SubagentStop `{session_id, turn_id, transcript_path, agent_transcript_path, cwd, hook_event_name, model, permission_mode, stop_hook_active (bool), agent_id, agent_type, last_assistant_message}`.
      - PermissionRequest `{session_id, turn_id, transcript_path, cwd, hook_event_name, model, permission_mode, tool_name, tool_input: {command, description}}`, with **no `tool_use_id`**.
      - SessionEnd `{session_id, transcript_path, cwd, hook_event_name, reason}`. It fired on `/exit`, not when run 1's Codex exited.
    - Inside a subagent, PreToolUse and PostToolUse also carry `agent_id, agent_type`.
    - `tool_input` shapes seen: `{command}` (shell), `{task_name, fork_turns, message}` (spawn), `{timeout_ms}` (wait), `{target, message}` (messages to a subagent), `{}`.
    - Order around an approval prompt: PreToolUse, then PermissionRequest 0.5 s later, then PostToolUse 27 s later (after the user approved). Nothing marks the approval itself.
    - The first capture session ended without a SessionEnd hook, so a session can end without one.
    - Codex recorded trust for all 7 of our positions (`session_start:1:0`, `pre_tool_use:2:0`, `permission_request:1:0`, `post_tool_use:1:0`, `subagent_start:1:0`, `subagent_stop:1:0`, `session_end:0:0`). Orca's and rtk's trust hashes are unchanged.
  - **Live check 1 (M4a Task 10, hooks parsed; read from our own database and the rollouts):**
    - A hook's `tool_use_id` is the rollout's id for the same tool: the `call_id` of a function call, or the item `id` (`exec-<uuid>`) of a command inside a code cell (23 of 23). Only the code cells (`exec`) are in the rollout alone: hooks report the calls inside a cell, not the cell.
    - A hook's `tool_name` runs a namespaced tool's namespace and name together: `collaborationspawn_agent`, `collaborationwait_agent`, `collaborationlist_agents`, `collaborationsend_message` (the rollout has `namespace: "collaboration"`, `name: "spawn_agent"`). Commands inside code cells are `Bash`. Local rollouts also hold `mcp__<server>` namespaces; their hook form was not seen.
    - A hook's `agent_id` is the subagent's thread id, and its `session_id` is the root session: one agent per subagent.
    - SessionStart arrives with the first prompt, about 2 s after the rollout's first lines (3 of 3 sessions), so the rollout finds a new session first.
    - SubagentStop arrives about 0.3 s before the subagent's last rollout lines (its `task_complete`).
    - A failed command's rollout `item_completed` arrived 0.4–0.7 s before its PostToolUse (4 of 4).
    - 50 hook messages in the session; relay-to-monitor latency 0–212 ms (average 6 ms).
  - **Live check 1, second part (Codex driven through `codex app-server` by a test client that played the user; read-only sandbox, approvals on request):**
    - Edits send hooks: PreToolUse with `tool_name: apply_patch` under the rollout's item id (`exec-<uuid>`), PermissionRequest when the edit needs approval, then PostToolUse once it is applied.
    - PermissionRequest fired for a file change and for a command. A declined command got no PostToolUse: the next tool's PreToolUse came next.
    - SessionEnd fired when the client closed Codex (stdin closed after the turn).
    - A subagent spawned without `fork_turns` is a fork. Its rollout's first line is its own `session_meta` (with `forked_from_id`), the second a copy of the parent's `session_meta`. Then comes the parent's history up to the spawn, written at the fork time: each copied turn keeps its original `started_at`, and the spawning turn ends with `turn_aborted`. Only then come its own turns. 19 of the 49 local subagent rollouts are forks; before 0.172 a fork's copy had no second `session_meta`.
    - Orca's hooks run synchronously: Codex reported 324–668 ms per run, once per event (ours are async).
- **Codex rollouts** (98 local files from cli 0.133 to 0.172, 0 malformed lines): `<home>/sessions/YYYY/MM/DD/rollout-<ts>-<thread id>.jsonl`. Each line is `{timestamp, type, ordinal, payload}`.
  - `session_meta`: `id` (the thread; it ends the file name), `session_id` (the root session; equals `id` for a main thread), `cwd`, `originator` (codex-tui, codex_exec, Codex Desktop, T3 Code, …), `cli_version`, `source` (`cli`, `vscode`, `exec`, or `{subagent: {thread_spawn: {agent_nickname, agent_path, agent_role, depth, parent_thread_id}}}` or `{subagent: {other: "…"}}`), `thread_source` (user|subagent). Subagents are separate rollout files.
  - `turn_context`: `turn_id, cwd, model, collaboration_mode.mode` (default|plan), approval and sandbox policy.
  - `event_msg`: `task_started {turn_id, collaboration_mode_kind}`, `task_complete {turn_id, duration_ms, last_agent_message}`, `turn_aborted {turn_id, reason}`, `item_completed {turn_id, started_at_ms, completed_at_ms, item}`, plus token_count, thread_settings_applied, thread_goal_updated. Items: CommandExecution `{command[], cwd, exit_code, status completed|failed, parsed_cmd[{type: read|unknown…}]}`, FileChange `{changes{<path>: …}, status}`, McpToolCall `{server, tool, status}`, WebSearch `{query}`, SubAgentActivity `{kind started|interacted|interrupted, agent_thread_id}`, AgentMessage, Reasoning, UserMessage, Plan, ContextCompaction.
  - `response_item`: `function_call {name, arguments (JSON text), call_id}` and `function_call_output {call_id, output}`; `custom_tool_call {name: exec|apply_patch, input (text), call_id, status}` and its `_output`; `web_search_call`; message, reasoning, agent_message.
  - Order for a top-level call: call line, then `item_completed` with the same id, then the output line (a few have the output first).
  - **Code mode:** the custom tool `exec` takes JavaScript that calls `tools.*`. The commands, edits and MCP calls inside a cell appear only as `item_completed` lines (ids that are not call ids) when they finish. `wait {cell_id}` waits for a cell.
  - Function names seen: exec_command `{cmd, workdir…}`, write_stdin, wait, wait_agent, spawn_agent `{task_name, message, model…}`, send_message, followup_task, interrupt_agent, list_agents, delegate_task, request_user_input `{questions}`, update_plan, js, html_*.
  - No approval-request records: permission prompts are visible only through the PermissionRequest hook.
  - Thread names: `<home>/session_index.jsonl` lines `{id, thread_name, updated_at}`.
- **OpenCode 2.4.1:** `~/.local/share/opencode/opencode.db` (SQLite, WAL, 1.5 GB). It opens with `mode=ro` while OpenCode runs. Tables include `session_v2 (id, parent_id, directory, title, agent, model, time_created, time_updated, time_busy, time_idle, idle_outcome, …)`, `session_message (id, session_id, type, seq, time_created, data)`, the older `session`/`message`/`part`, `permission`, `todo`, `event`. Orca installed plugins `orca-opencode-status.js` and `orca-opencode2-status.js` in `~/.config/opencode/plugins/`.
  - **Shapes (M4b Task 1, read with `mode=ro` through Python's sqlite3, key names and types only, newest rows):**
    - Program: npm `opencode.cmd` and `opencode2.cmd` both run `@opencode/cli` 2.4.1 (`bin/opencode.exe`); the old `opencode-ai` 1.18.19 package is installed but unused. Files: `opencode.db`, `opencode.db-wal` (61 MB), `opencode.db-shm`.
    - Rows: 1189 `session_v2` (878 with `parent_id`), 75k `session_message`, 4 `session_part`; `event`, `permission` and `job` are empty. The old `session`/`message`/`part` tables stopped in 2026-08.
    - `session_v2` columns (types seen): `id, project_id, slug, directory, path, title, version, model` text; `parent_id, fork_session_id, fork_boundary, permission, agent, idle_outcome` text or null; `time_created, time_updated, time_busy` integer (Unix ms); `time_idle, time_viewed` integer or null; `time_archived, time_suspended, metadata, revert, summary_*` null; `cost` real; `tokens_*`, `resume_attempts` integer. `model` is JSON `{id, providerID, variant}`; `permission` is a JSON rule list `[{action, resource, effect}]`. `idle_outcome` values: succeeded, failed, interrupted, null. `agent` values look like `Hermes`, `Hermes/explorer`, `build`, `plan`, `general`, `explore`.
    - `session_message.type` values and `data` keys: `user {time{created}, text, files[], agents[]}`; `assistant {time{created, firstToken, streamed, completed}, agent, model{id, providerID, variant}, content[], finish, rawFinish, cost, tokens{…}, snapshot{…}, error?{type, message, status, response}, native?, retry?}`; `idle {time{created}, outcome, error?}`; `synthetic {metadata{source, childID, agent, state, shellID, jobID, truncated, exit, signal, timeout, notice}, time{created}, text, description}`; `system {metadata{notice, instructionSources[]}, time, text, description}`; `compaction {metadata{keepID}, time, status, reason, model, summary, cost, tokens}`; `agent-switched {time, agent, previous}`; `model-switched {time, model, previous}`. `finish` values: stop, tool-calls, error.
    - A tool call is an element of an assistant row's `content[]`: `{type: "tool", id, name, executed (bool), state{status, input{…}, content[{type, text}], metadata{…}, error?{type, message, status}}, time{created, ran, completed}, native?}`. Other elements: `text {type, text, native?}`, `reasoning {type, text, native?, time}`. Status values in stored rows: completed (6045), error (52); a running tool was not in the stored rows (live check). Assistant rows are **rewritten in place**: 4000 of the newest 4000 have `time_updated > time_created`, so reading by rowid alone misses tool changes.
    - Tool names: read, shell, write, edit, execute (input `code`), glob, grep, subagent (input `{agent, description, prompt}`, `state.metadata.sessionID` = the child session), webfetch, websearch, skill, patch (input `patchText`), question. Input keys: `path, command, workdir, content, newString, oldString, pattern, include, url, query, questions, …`.
    - A child session is a `session_v2` row whose `parent_id` is the parent session; a `synthetic` row with `metadata.source` subagent (or shell, goal) and `metadata.childID` (the child session id) and `state` completed, error or cancelled reports it to the parent.
    - Busy and idle: `time_busy` is set when a turn starts and `time_idle` (with `idle_outcome`) when it ends; each turn ends with an `idle` row.
    - **Live runs (M4b, `opencode run --standalone`, DeepSeek):** OpenCode 2.4 writes a running message's parts to `session_part {message_id, session_id, ordinal, type (text|reasoning|tool), call_id, time_created, time_updated, data}`, rewritten in place, while the assistant row's `content` stays `[]`; the tool part's `data` has the inline element's shape. Both forms exist in this database.
    - **OpenCode 2 plugins:** a plugin must `export default {id, setup(ctx)}` (OpenCode refused a 1.x-style named export: "Plugin must export a default definition with an id and an effect or setup function"). `setup` gets `ctx.event.subscribe({signal})`, an async stream of `{type, data}`. Events seen through our plugin: `session.execution.started` and `.succeeded` (busy, idle; `data.sessionID`), `permission.asked` (`id, sessionID, action, resources`), its reply (with the request id), for a main session and for a child session. Questions are `form.created|replied|cancelled` (from Orca's plugin; not seen live). Relay-to-app latency a few ms; the prompt event can arrive just after the database already shows the auto-rejected tool as failed.
    - **No permission prompt is in the database:** `permission` holds saved rules (empty here) and no message type records a pending prompt. Orca's plugin gets prompts live from OpenCode's plugin events (`permission.asked`, `permission.replied`, `question.asked`, `session.status`, `session.idle`, `message.part.updated`).
- **Tauri CLI 2:** `tauri build` runs `cargo build --bins` and bundles every `src/bin` target next to the main exe. `tauri dev` runs `cargo run`, so a package with two bins needs `default-run`, and dev builds only the app bin. **Tokio 1.54:** named pipes need the `net` feature. Server pattern: `ServerOptions::first_pipe_instance(true).create(name)`; after `connect().await`, create the next instance before handling the connected one.

## Global Constraints

- Stack exactly as in the spec: Tauri v2, Rust backend, React + TS + Vite, PixiJS/WebGL, Zustand, Tailwind, SQLite via `rusqlite` (`bundled`), Tauri IPC, named pipe.
- Rust crates from the spec plus only these justified extras: `tracing-subscriber`, `tracing-appender`, `anyhow`, `regex`; M5 adds `tauri-plugin-single-instance`, `-autostart`, `-notification`. Use `serde_json` with the `preserve_order` feature (needed so edits keep the order of keys in the user's settings files). **As built:** `preserve_order` is added in M4a Task 3, before any code edits a settings file.
- No Node.js runtime backend. No cloud. No extra AI API. No MCP needed. Never launch agents. Never modify harness source code.
- External session data is read-only. Never write to harness transcripts or databases; open SQLite with `mode=ro`.
- Existing hooks and configs (Orca's, `rtk`'s) are never changed or reordered. Hooks are installed only after the user approves.
- Never fabricate activity or subagents. Unknown activity is `processing`. Every state carries `evidence: observed | inferred`.
- No humanoid characters. Only the terminal mascot. Each agent keeps one distinct color for its whole session.
- Pixel art: nearest-neighbor filtering, integer zoom, one palette, one light direction, one outline rule, one tile projection.
- Before writing Tauri v2, PixiJS 8, sysinfo or notify code or config, check the current API with context7 (these APIs change between versions).
- Project rules: keep `CLAUDE.md` under 200 lines, update the matching doc in the same change, and run `graphify update .` after code changes.

## Architecture

```
harness processes ──sysinfo 2s──► ProcessScanner ─┐
session files / transcripts ─notify─► Tailer ─────┼─► HarnessAdapter (per harness) ─► AgentEvent
hook relay exe ──named pipe──► PipeServer (M4) ───┘                                       │
                                     dedupe (SQLite UNIQUE dedupe_key) ◄──────────────────┘
                                                   │
                         AgentManager: FSM, hierarchy, colors, 1 s timers ──► SQLite (agents, events)
                                                   │  Tauri events, 100 ms batches
                                   React + Zustand (AgentView only) ──► PixiJS office (M3)
```

**Unified event** (`src-tauri/src/events/model.rs`, mirrored by hand in `src/types/agent.ts`; serde `snake_case` enums, `camelCase` fields):
`AgentEvent { id: Uuid(v7), dedupe_key, harness: Harness, model?, workspace?, session_id, agent_id ("main" for root), parent_agent_id?, agent_name?, agent_type?, kind: EventKind, state?: AgentState, status?: ActivityStatus, tool_name?, target?, ts_ms: i64, source: EventSource, evidence: Evidence }`

- `Harness` = claude_code | codex | open_code | gemini_cli | generic(name). **As built:** `generic(name)` arrives in M4, so every harness is a plain string on the wire until then.
- `EventKind` = session_started | session_ended | prompt_submitted | tool_started | tool_finished | tool_failed | permission_requested | subagent_started | subagent_finished | turn_completed | waiting | mode_changed | status_changed | agent_renamed
- `AgentState` = the spec's 20 states: discovered, idle, processing, planning, architecting, researching, reading, coding, refactoring, executing, testing, debugging, reviewing, delegating, collaborating, waiting, permission_required, error, completed, disconnected
- `ActivityStatus` = started | succeeded | failed | pending. `EventSource` = hook | transcript | session_file | process | database | plugin. `Evidence` = observed | inferred.
- Agent key = `"{harness}:{session_id}:{agent_id}"`. Session key = `"{harness}:{session_id}"`.
- Dedupe keys (**as built**, Claude):
  - Tool calls: `claude:{sid}:{agent}:tool:{tool_use_id}:start|end`. Hooks (M4, if ever added for Claude) would reuse the tool_use ids, so a hook event and the matching transcript event collapse into one.
  - Lines: `…:entry:{uuid}` and `…:entry:{uuid}:turn-end`; mode `…:mode:{last_uuid}:{mode}`; title `…:title:{last_uuid}`.
  - Sessions: `claude:{sid}:main:started:{pid}:{procStart}` and `…:ended:…`.
  - Subagents: `claude:{sid}:{aid}:subagent-started` (plus `:revived:{now}` when a quiet subagent writes again), `…:subagent-finished`, `…:subagent-quiet:{now}`, `…:meta-name`, `…:launch-name`.

**FSM** (`agents/fsm.rs`, a pure function). "Live" means any state except disconnected. **As built:** `next_state(current, input: &FsmInput, ctx: &FsmCtx) -> Option<Next{state, inferred}>`, with `FsmCtx{is_subagent, baseline, plan_mode, live_children, finished}`.

| Input | Result |
|---|---|
| session_started / first sighting | discovered. After 2 s with no event: idle. A subagent goes instead to its type's baseline state (inferred) or to processing. |
| prompt_submitted | processing |
| tool_started(state S) | S |
| tool_finished | processing (the character stays where it is). Ignored in idle, completed and discovered. |
| tool_failed | error, then processing after 5 s |
| permission_requested | permission_required. A transcript line written before the prompt does not end it; a tool line becomes the state to resume (M2). |
| mode_changed(plan) / leaving plan mode | planning / processing. Acts only from processing or planning. |
| subagent_started | creates the child as discovered (the parent is already delegating from its Agent tool call). Also revives a disconnected subagent. |
| status_changed("busy") | from discovered, idle, completed or waiting: processing. From permission_required: back to the state the agent had before the prompt (M2). With live subagents and nothing to resume, from waiting or permission_required: waiting (inferred), because "busy" also covers running subagents. Otherwise processing. |
| status_changed("idle") | also "shell" (idle while a background shell runs): from waiting or permission_required, idle (M2). Otherwise no state change. |
| agent_renamed | name changes only, no state change |
| turn_completed | completed, then idle after 4 s. If own subagents are still live: waiting (inferred) |
| waiting event | waiting |
| subagent_finished (child) | completed, then disconnected after 4 s (exit) |
| session_ended / process exit | disconnected. Lines written before an observed exit never bring it back; a new registry file or a newer event does (session_started). |
| no session file, no process, 10 min without new lines | session: disconnected (inferred). Subagent: subagent_finished (inferred); its next new line revives it. |
| 30 s in disconnected | removed from the live snapshot (kept in the DB) |

An event more than 5 s older than the agent's last applied event is stored but does not change state.

**Classifier** (`events/classify.rs`):

| Signal | State | Evidence |
|---|---|---|
| Read, NotebookRead, view_image | reading | observed |
| Grep, Glob, LS, WebSearch, WebFetch, web_search, `mcp__*docs*`/context7 | researching | observed |
| Edit, Write, MultiEdit, NotebookEdit, apply_patch | coding | observed |
| Bash/PowerShell/shell/exec_command matching a test runner (`cargo test`, `npm/pnpm/yarn test`, `vitest`, `jest`, `pytest`, `go test`, `dotnet test`, `playwright test`, …) | testing | observed |
| other shell commands | executing | observed |
| `git diff/log/show`, `gh pr …` | reviewing | inferred |
| Agent / Task | delegating | observed |
| TodoWrite, update_plan, EnterPlanMode, permission mode `plan` | planning | observed |
| SendMessage, teammate events | collaborating | observed |
| AskUserQuestion, Elicitation | waiting | observed |
| Skill name containing plan/brainstorm, architect, review, debug, refactor, test/tdd | matching state | inferred |
| Subagent type Explore / Plan / *review* (before its first tool) | researching / architecting / reviewing | inferred |
| read, search or exec within 3 tool calls after a failed command | debugging | inferred |
| anything else | processing | observed |

**As built:** skill names with "design" do not map to architecting (frontend-design and similar skills are UI work), and `executing-plans` maps to processing, not planning. Every target (path, pattern, query, url, command, description) goes through `summarize_command`: redacted and at most 160 characters.

**Storage** (`%APPDATA%\com.agenticoffice.desktop\agentic-office.db`, WAL mode, `synchronous=NORMAL`, migrations in `storage/mod.rs` counted by `PRAGMA user_version`). **As built:**
- `sessions(key PK, harness, session_id, workspace, model, title, started_at, last_event_at, ended_at)`
- `agents`: the full `AgentView` as `view_json`, plus `state`, `color` and `updated_at` for queries
- `events`: the full `AgentEvent` as `event_json`, with `dedupe_key UNIQUE` and `session_key`
- `source_cursors(path PK, read_offset, file_size)`; `read_offset` is the end of the last complete line
- `settings(key PK, value)`
- One step's writes run in one transaction (`Db::batch`, which rolls back if the step panics). Details: `docs/database/schema.md`.

**IPC** (details: `docs/api/README.md`):
- Commands: `get_snapshot() -> {seq, agents: AgentView[]}`, `get_recent_events(limit)` (at most 1000, oldest first), `get_monitor_status() -> {configDirs, watchedRoots, liveProcesses, errors, startedAtMs}`.
- Events: `agents://changed {seq, agents, removed: string[]}` and `events://appended {events}`. Catch-up events (ts more than 30 s before processing time) are stored but not emitted.
- `AgentView { key, harness, sessionId, agentId, parentKey?, depth, name, agentType?, model?, workspace?, state, evidence, toolName?, target?, color (0–15), startedAtMs, updatedAtMs }`.

## Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24

Exit criteria (all met): the app runs. It shows live Claude Code sessions from Orca and from plain terminals, including sessions started before the app. Subagents appear under their parent with their own color. States update in real time. Restarting the app creates no duplicate events. All tests pass. **Then stop for the user check-in** (open: waiting for the user's review).

### Task 1: Scaffold, logging
**Files:**
- Root: `package.json`, `vite.config.ts` (also holds the Vitest config), `tsconfig*.json`, `index.html`, `src/{main.tsx,App.tsx,index.css}`.
- `src-tauri/{Cargo.toml,build.rs,tauri.conf.json,capabilities/default.json,icons/}`, `src-tauri/src/{main.rs,lib.rs,logging.rs}`.

- [x] Generate a template in the scratchpad with `npm create tauri-app@latest` (react-ts, npm) and copy it in. Never overwrite existing repo files (`CLAUDE.md`, `docs/`, `.claude/`); merge the `.gitignore` entries instead. Remove the demo `greet` command and logos. Set productName "Agentic Office", identifier `com.agenticoffice.desktop`, window 1280×800 (min 900×600).
- [x] Add Tailwind 4 (`@tailwindcss/vite`), `zustand`, `vitest`, and the Rust deps listed in Global Constraints.
- [x] `logging::init(log_dir: &Path) -> anyhow::Result<WorkerGuard>`: daily rolling file in `app_log_dir()`, default filter `info,agentic_office_lib=debug`, and panics logged.
- [x] Verify: `npm run tauri dev` opens the window, a log file appears, and the Rust tests and `npm test` run green.

**As built:**
- No root Cargo workspace yet. It may arrive in M4 with the hook relay, so Rust commands use `--manifest-path src-tauri/Cargo.toml` until then.
- `tauri-plugin-opener` and the demo assets are removed.
- `panic = "abort"` is removed from the release profile: a parser panic must not kill the monitor.
- CSP stays null until M3 knows what Pixi and the assets need. Set and verify it with a production build before M5 ships.
- Logs: `%LOCALAPPDATA%\com.agenticoffice.desktop\logs\agentic-office.<date>.log`, 7 kept. Filter env var: `AGENTIC_OFFICE_LOG`.

### Task 2: Event model, time parsing, redaction
**Files:** `src-tauri/src/events/{mod.rs,model.rs,time.rs,redact.rs}`, `src/types/agent.ts`.
**Produces:** all the types in Architecture (`AgentEvent`, `AgentView` and the enums). `time::parse_rfc3339_ms(&str) -> Option<i64>` handles `Z` and `±HH:MM` offsets. `redact::summarize_command(&str) -> String`: at most 160 chars plus `…`, and masks `Bearer <tok>`, `sk-…`, `ghp_…`/`github_pat_…`, `AKIA…`, `token=`, `api[_-]key=`, `--password[= ]…`.
- [x] Tests first:
  - `parses_epoch` ("1970-01-01T00:00:00Z" → 0)
  - `parses_millis_and_offset` ("2000-01-01T00:00:00.000Z" and "2000-01-01T01:00:00+01:00" → 946684800000)
  - `parses_leap_day` ("2024-02-29T00:00:00Z" → 1709164800000)
  - `rejects_invalid` ("2024-13-01T00:00:00Z", "garbage" → None)
  - `redacts_bearer_token`
  - `redacts_known_key_prefixes` (the output of `export OPENAI_API_KEY=sk-proj-123` must not contain `sk-proj-123`)
  - `truncates_long_commands` (500 chars → at most 161 chars, ending in `…`)
- [x] Implement, then run `cargo test events::` and confirm PASS.

**As built:** `Harness` has no `generic(name)` variant until M4. `AgentEvent` also carries `agent_type` (added in Task 5).

### Task 3: Storage
**Files:** `src-tauri/src/storage/{mod.rs,repo.rs}` (migrations are a list in `mod.rs`).
**Produces:**
- `Cursor{offset: u64, size: u64}` (defined here; the Tailer uses it) and `SessionRow{key, harness, session_id, workspace, model, title, started_at_ms, last_event_at_ms, ended_at_ms}`
- `Db::open(&Path)` and `Db::open_in_memory()`
- `insert_event(&AgentEvent) -> Result<bool>` (false means duplicate)
- `upsert_session`, `upsert_agent(&AgentView)`, `live_agents() -> Vec<AgentView>`
- `load_cursors() -> HashMap<PathBuf, Cursor>`, `save_cursor(&Path, &Cursor)`
- `recent_events(u32)`, `get_setting`, `set_setting`
- [x] Tests: `migrate_is_idempotent`, `duplicate_dedupe_key_is_rejected` (second insert returns false, row count stays 1), `cursor_round_trip`, `live_agents_excludes_disconnected`. Implement and get them green.

**As built:**
- `agents` and `events` keep the full row as JSON plus a few query columns (see Storage). Cursor columns are `read_offset` and `file_size` (`OFFSET` is an SQL keyword).
- `events::session_key()` sits next to `agent_key()`.
- `Db::batch()` wraps a step in one transaction (Task 9 and the final review).
- The IPC commands call the database directly, not through `spawn_blocking` (open item; no effect at this scale).

### Task 4: Activity classifier
**Files:** `src-tauri/src/events/classify.rs`.
**Produces:**
- `classify_tool(tool: &str, input: &serde_json::Value) -> Classified{state, evidence, target}`
- `is_test_command(&str) -> bool`
- `baseline_for_subagent_type(&str) -> Option<Classified>`

Target extraction: `file_path`/`path`/`notebook_path` give the path. `pattern`/`query`/`url` give that value. `command` goes through `summarize_command`. For Agent it is `description`.
- [x] Table test `classifies_known_tools`:
  - Read{file_path:"C:/x/a.rs"} → reading/observed/"C:/x/a.rs"
  - Bash{"cargo test -p core"} → testing
  - PowerShell{"npm run build"} → executing
  - Agent{description:"find auth", subagent_type:"Explore"} → delegating/"find auth"
  - Skill{skill:"superpowers:brainstorming"} → planning/inferred
  - `mcp__context7__query-docs` → researching
  - Bash{"git diff HEAD~1"} → reviewing/inferred
  - `SomethingNew` → processing/observed
- [x] Implement and get it green.

**As built:** the "design" and `executing-plans` rulings under Classifier. Every target, not only commands, goes through `summarize_command` (final review fix; test `all_targets_are_redacted_and_bounded`).

### Task 5: FSM, colors, agent manager
**Files:** `src-tauri/src/agents/{mod.rs,fsm.rs,colors.rs,manager.rs}`.
**Produces:**
- `next_state(current, input: &FsmInput, ctx: &FsmCtx) -> Option<Next{state, inferred}>`, where `FsmInput = Event(&AgentEvent) | Elapsed{in_state_ms}`
- `colors::PALETTE_SIZE = 16` and `pick_color(in_use: &[u8], cursor: &mut u8) -> u8`
- `AgentManager::{new, restore(Vec<AgentView>), apply(&AgentEvent) -> Vec<String> (changed keys), tick(now_ms) -> TickResult{changed: Vec<String>, removed: Vec<String>}, snapshot() -> Vec<AgentView>}`, which also owns the debugging heuristic.
- [x] Tests:
  - `fsm_follows_transition_table` (one case per FSM row)
  - `disconnected_ignores_work_events`, `session_started_revives_disconnected`
  - `completed_returns_to_idle_after_4s`, `error_falls_back_to_processing_after_5s`
  - `stale_events_do_not_change_state` (6 s older)
  - `subagent_gets_parent_key_and_depth`
  - `colors_unique_among_live_agents` (16 spawns are all distinct; the 17th reuses the color released longest ago), `color_stable_across_state_changes`
  - `parent_waits_while_children_run`
  - `failed_command_then_read_is_debugging_inferred`
  - `disconnected_agent_removed_after_30s`
- [x] Implement and get them green.

**As built:**
- `next_state` takes `FsmCtx` and returns `Next{state, inferred}`, so every rule stays pure and table-tested.
- The tool_use_id → agent map lives in the Claude adapter, not the manager: tool ids are harness-specific and not an `AgentEvent` field.
- FSM refinements (in the FSM table): mode changes act only from processing or planning; tool_finished is ignored in idle, completed and discovered; subagent_started revives a disconnected subagent.

### Task 6: Claude Code parsers (pure functions)
**Files:**
- `src-tauri/src/adapters/claude/{mod.rs,session_file.rs,transcript.rs,meta.rs}`
- Fixtures in `src-tauri/tests/fixtures/claude/{session-file.json,main.jsonl,subagent.jsonl,subagent.meta.json}`: synthetic lines shaped exactly like the Ground truth section, with no real prompts or code.

**Produces:**
- `parse_session_file(&str) -> Option<LiveSession{pid, session_id, cwd, name, status, status_updated_ms, version, started_at_ms, proc_start_unix_s}>` (FILETIME conversion: `/1e7 − 11644473600`)
- `parse_subagent_meta(&str) -> Option<SubagentMeta{agent_type, description, tool_use_id, spawn_depth, model, finished}>`
- `TranscriptCtx{session_id, agent_id, parent_agent_id, workspace, model, pending_tools, …}` and `parse_line(&mut TranscriptCtx, &str) -> Vec<AgentEvent>`

Mapping:
- A user prompt (not tool_result, not `isMeta`) → prompt_submitted, with no text kept.
- Each `tool_use` → tool_started, through the classifier.
- `tool_result` → tool_finished, or tool_failed if `is_error`. Record `toolUseResult.agentId` as the child link.
- `stop_reason:"end_turn"` → turn_completed.
- `permission-mode` → mode_changed. `ai-title` → agent_renamed.
- Capture `message.model`. Ignore everything else.
- [x] Tests:
  - `user_prompt_emits_prompt_submitted_without_text`
  - `tool_use_then_result_pairs_by_id`
  - `error_result_emits_tool_failed`
  - end of turn (as built: `task_notification_counts_as_prompt_and_end_turn_completes`)
  - `plan_mode_entry_emits_planning`
  - `ai_title_renames_agent`
  - `unknown_and_malformed_lines_are_ignored`
  - `session_file_parses_fields` (procStart `134399646439328191` → `1795491043`)
  - `meta_parses_tool_use_id_depth_finished`
  - Plus `#[ignore] parses_every_local_transcript_without_panic`, which walks `~/.claude/projects/**/*.jsonl` and prints counts per event kind.
- [x] Implement, get the tests green, and run the ignored test once locally (254 local transcripts, 244k lines: 0 malformed).

**As built:**
- A prompt is non-meta user text with no leading tag, or a `<task-notification>`. Local slash-command lines are ignored (they start no model turn).
- `isSidechain` lines in the main file and model `<synthetic>` are ignored. `end_turn` or `stop_sequence` ends a turn.
- Final review fixes: the interrupt line (`[Request interrupted by user…`) ends the turn, and `isCompactSummary` lines are not prompts.
- Mode and title lines emit events only on change (one local transcript had 9143 title lines for 1403 prompts).
- A subagent's parent is the transcript whose `Agent` tool_use id matches the meta's `toolUseId`.

### Task 7: Tailer, config-dir discovery, watcher
**Files:** `src-tauri/src/monitor/{mod.rs,tailer.rs,watcher.rs}`, `src-tauri/src/adapters/claude/discovery.rs`.
**Produces:**
- `Tailer::new(HashMap<PathBuf, Cursor>)` and `Tailer::with_max_line(bytes)`, which sets the limit (tests use a small value). Default `MAX_LINE_BYTES = 16 MiB`.
- `Tailer::read_new_lines(&mut self, &Path) -> io::Result<Vec<String>>`: returns only `\n`-terminated lines and keeps a partial tail. If size < offset, it restarts from 0. Strips BOM and `\r`. A line over the limit is skipped with a warning.
- `Tailer::dirty_cursors(&mut self) -> Vec<(PathBuf, Cursor)>`.
- `claude_config_dirs(home, appdata, extra: &[PathBuf]) -> Vec<PathBuf>`: `~/.claude`, plus `%APPDATA%/orca/claude-profiles/*/home`, plus extra (`CLAUDE_CONFIG_DIR` from this process and from live Claude processes). Existing dirs only, deduped by `canonicalize`.
- `watcher::spawn(roots, tx)`: notify, recursive. Filters `*.jsonl`, `*.meta.json` and `sessions/*.json`. 150 ms debounce.
- [x] Tests: `partial_line_waits_for_newline`, `appended_lines_are_read_once`, `truncated_file_restarts_from_zero`, `cursor_resume_skips_already_read_lines`, `huge_line_is_handled` (with a 1 KiB limit, a 5 KiB line is skipped and the next lines are still read), `config_dirs_dedupe_same_canonical_path`, `config_dirs_include_orca_profiles` (temp tree).
- [x] Implement and get them green.

**As built:**
- `Cursor.offset` is the end of the last complete line. A partial line is re-read on the next poll (no carry buffer), so a restart never loses a half-written line.
- The 10 s full rescan lives in the runtime (Task 9). The watcher only watches and debounces.
- `skip_to_end` marks a cursor dirty only when it changes (final review fix: finished subagent cursors were rewritten every 10 s).
- Config folders created after start are found and watched on the next rescan (final review fix; test `config_dirs_created_after_start_are_watched`).
- Open item: the tailer reads a whole unread file at once (briefly about 2× a 45 MB transcript, the first time it sees one).

### Task 8: Process scanner
**Files:** `src-tauri/src/monitor/process.rs`, `src-tauri/src/adapters/signatures.rs`.
**Produces:**
- `match_signature(name, exe: Option<&Path>, cmd: &[String]) -> Option<Harness>`.
- `ProcInfo{pid, parent_pid, harness, start_unix_s, cwd, env_config_dir}`. `env_config_dir` is `CLAUDE_CONFIG_DIR` or `CODEX_HOME`, read from the process environment.
- `trait ProcessQuery { fn alive(&self, pid: u32, start_unix_s: Option<i64>) -> bool }`. The start time must match within ±2 s, which guards against a reused PID.
- `ProcessScanner::scan(&mut self) -> ProcessDiff{started, exited}`: 2 s poll, minimal refresh kinds, and a child is collapsed when an ancestor matches the same harness.

Signatures:
- Claude: `claude(.exe)` that is not under `AnthropicClaude`/`WindowsApps` and has no `--type=` arg, or `node` with `@anthropic-ai/claude-code`.
- Codex: `codex(.exe)` or `codex-*.exe`, or `node` with `@openai/codex`.
- OpenCode: `opencode(.exe)`, or `node` with `opencode-ai`.
- Gemini: `node` with `@google/gemini-cli`, or `gemini(.exe)`.
- [x] Tests: `claude_native_cli_matches` (`C:\Users\u\.local\bin\claude.exe`), `claude_desktop_does_not_match` (`…\AppData\Local\AnthropicClaude\app-1.0\claude.exe`), `electron_helper_does_not_match`, `node_claude_code_matches`, `codex_native_matches`, `opencode_matches`, `child_of_same_harness_is_collapsed`, `alive_rejects_reused_pid`.
- [x] Implement and get them green.

**As built:** the scan has two passes: a cheap pass over all processes, then command line, folder and environment only for name candidates. 23–40 ms per scan.

### Task 9: Claude adapter, runtime, IPC commands
**Files:** `src-tauri/src/adapters/mod.rs`, `src-tauri/src/adapters/claude/mod.rs`, `src-tauri/src/monitor/{pipeline.rs,runtime.rs}`, `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`.
**Produces (as built):**
- `trait HarnessAdapter: Send { harness, watch_roots, take_new_roots, config_dirs, rescan, on_paths_changed, on_process, live_agents }`, where `SourceCtx{tailer: &mut Tailer, procs: &dyn ProcessQuery, now_ms}`. There is no separate `recover()`: the first `rescan()` is startup recovery. `on_process` gets `SourceCtx` too. `live_agents()` lets the pipeline end restored agents whose session or subagent stopped while the app was closed.
- `Pipeline` (`monitor/pipeline.rs`): dedupe → store → `AgentManager::apply`, in one `Db::batch` per step. Only fresh events (less than 30 s old) go to the feed.
- `runtime::start(app: AppHandle, db: Db) -> RuntimeHandle`: one "monitor" thread with a current-thread tokio runtime. File changes as they arrive, process scan every 2 s, full rescan every 10 s, timers every 1 s, UI batch every 100 ms. Each step is wrapped in `catch_unwind`; a panic is logged and shown in the status bar, and monitoring continues. (This replaced "restart each source with backoff": same effect for a single loop, simpler.)
- `RuntimeHandle{manager: Arc<Mutex<AgentManager>>, db: Db, status: Arc<Mutex<MonitorStatus>>, seq: Arc<AtomicU64>}`, kept as Tauri state. `seq` goes up by one for each emitted batch, under the manager lock.
- The IPC commands listed in Architecture. They read from `RuntimeHandle`.

Adapter rules (as built):
- A session file plus a live pid → session_started, and the pid is linked. The registry's busy status is applied after the transcript is read.
- `projects/*/<sid>.jsonl` is tailed.
- `<sid>/subagents/agent-<id>.jsonl` → subagent_started. Type, description and parent come from the parent's `Agent` call and result, or from `agent-<id>.meta.json`, which Claude writes when the subagent starts. The parent is whichever transcript made the `Agent` call named by the meta's `toolUseId`, so nested subagents sit under their real parent. The name is `"{agentType}: {description}"`. When the meta file is rewritten with `finished:true` → subagent_finished.
- A subagent with no new lines for 10 min and no finish signal → subagent_finished (inferred). New lines revive it.
- Process exit, or a removed session file with a dead pid → session_ended. Lines written before an observed exit never revive the session.
- Transcript lines from a session with no session file mark it live (inferred) until 10 min pass with no new lines.
- A started process with an unknown `env_config_dir` adds that dir as a new watch root (for example a new Orca profile). Each rescan also picks up config folders created after start.
- Startup: restore live agents and cursors from the DB. Read live sessions from their cursor (from 0 for new files). Transcripts of sessions not running are marked read (cursor to the end) without parsing, so history never creates agents; finished subagents of live sessions are skipped too. Restored agents whose session or subagent stopped while the app was closed are ended.
- [x] Integration tests (temp config dir, fake `ProcessQuery`; as built they live in `src/monitor/pipeline.rs`, because the modules are crate-private):
  - `live_session_appears_with_name_model_workspace`
  - `tool_events_drive_states_in_order` (Read → reading, Edit → coding, end_turn → completed)
  - `subagent_appears_with_parent_and_finishes`
  - `restart_does_not_duplicate_events`
  - `session_end_on_process_exit`
  - `stale_session_file_with_dead_pid_is_ignored`
  - `catch_up_events_not_emitted_to_feed`
  - Final review regression tests: `interrupt_marker_ends_the_turn`, `compact_summary_is_not_a_prompt`, `interrupted_turn_does_not_stay_working`, `shutdown_lines_after_process_exit_do_not_revive`, `session_resumed_after_exit_revives_on_newer_lines`, `running_foreground_subagent_named_from_meta`, `meta_written_after_start_renames_unnamed_subagent`, `nested_subagent_attaches_to_its_parent_subagent`, `quiet_subagent_is_finished_by_inference_and_revives_on_new_lines`, `stale_unfinished_subagent_is_not_replayed_at_startup`, `batch_after_panic_still_commits`, `finished_subagent_cursor_is_not_rewritten`.
- [x] Implement and get them green.

### Task 10: M1 interface (Active Agents, Hierarchy, Details, Activity Feed)
**Files:** `src/ipc/backend.ts`, `src/store/agents.ts` (+ `.test.ts`), `src/ui/tree.ts` (+ `.test.ts`), `src/ui/{AgentList,AgentDetails,ActivityFeed,StatusBar,StateBadge}.tsx`, `src/ui/labels.ts` (+ `.test.ts`), `src/ui/palette.ts`, `src/test/fixtures.ts`, `src/App.tsx`.
**Produces:**
- `connectBackend()`, `loadSnapshot()`, `loadRecentEvents()`, `loadMonitorStatus()`. The listener subscribes first, buffers early deltas, then loads the snapshot and the newest 200 events.
- The store `useAgents{applySnapshot, applyDelta (ignores seq ≤ current; drops `removed` keys), appendEvents (dedupes by id, keeps the last 500 in time order), select}`.
- `buildTree(AgentView[]) -> TreeNode[]`: children go under `parentKey`, orphans go to the root, and nodes are sorted by `startedAtMs`.

Layout:
- Left: the tree, with color dot, name, harness and state badge, plus a visible "inferred" tag where it applies.
- Right: details (harness, model, workspace, session id, state, evidence, tool, target, times).
- Bottom: the feed.
- Center: reserved for the office (M3). Plain styling for now; the real UI design pass happens in M3.
- [x] Tests (as built, Vitest titles): "delta with old seq is ignored", "removed keys are dropped and their selection cleared", "feed keeps last 500", "nests subagents under their parent, oldest first", "orphan subagent goes to the root", plus label and store tests (12 in all). `npm run build` passes.

**As built:**
- The feed hides successful `tool_finished` rows (still stored; failures are shown) and uses `overflow-anchor: none`, so the browser does not scroll the newest-on-top feed away.
- On open, the feed shows the newest 200 stored events, history included (rows are timestamped).
- After an app restart, the first `permission-mode` or `ai-title` line can add one "Plan mode off" or "Renamed" row. Harmless.

### Task 11: Docs, live verification, check-in
**Files:**
- `CLAUDE.md` (fill in description, structure and commands)
- `docs/architecture/{overview.md,data-flow.md}`, `docs/database/schema.md`
- `docs/api/README.md` (Tauri commands and events) and `docs/api/openapi.yaml` ("Not used: no HTTP API")
- `docs/guides/{setup.md (keep the AI agent skills section),testing.md,deploy.md}`, `docs/glossary.md`
- ADRs `docs/architecture/decisions/{0001-tauri-rust-local-first,0002-passive-first-monitoring,0003-backend-owned-agent-state}.md` and the `README.md` index
- This plan and its progress ledger in `.claude/plan/` (first copied to `docs/plans/`, moved here at the user's request), linked from `CLAUDE.md` and `docs/README.md`
- [x] Live checks (all PASS):
  1. This Orca Claude session appears with its title, workspace and model.
  2. A Claude session in plain PowerShell (no `CLAUDE_CONFIG_DIR`, print mode) appears in about 1 s through its registry file.
  3. Sessions that started before the app appear (recovered).
  4. 2 parallel subagents nest under the parent, each with its own color (1 and 2), named "Explore: <description>", and each reaches completed and then disconnected when it finishes.
  5. Closing a session gives session_ended from the process exit, then disconnected, with exactly one session_started and no revival through a rescan.
  6. Restarting the app (twice) creates no duplicate feed entries.
- [x] `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`, then `graphify update .`.
- [x] Final review by a fresh reviewer, then a fix pass (results in Status).
- [x] **STOP: check in with the user** (what works, what is inferred, gaps). Then write the detailed M2 tasks. (The user said to continue; M2 tasks are written.)

## Open items carried from M1

| Item | When |
|---|---|
| ~~Add the `serde_json` `preserve_order` feature~~ | Settled: M4a Task 3 adds it (ledger ruling) |
| ~~Root Cargo workspace or a second binary of `src-tauri`~~ | Settled: second binary `src-tauri/src/bin/agentic-office-hook.rs`, no workspace (ledger ruling) |
| Codex reports no approval moment: permission_required lasts until the tool's PostToolUse, or, for a declined tool (no PostToolUse), until the agent's next event | Accepted limit; M4a Task 8 and live check 1 show the hook order |
| ~~A relay path with spaces depends on how Codex quotes the command for `cmd /C`~~ | Settled in M4a Task 4: Codex runs `cmd /C "<command>"`, so a quoted path works; a path with a cmd character (`% ^ & \| < >`) is refused |
| Uninstalling the app must remove our hooks | M5 Task 12 (also the OpenCode plugin; never during an update) |
| After a remove, Codex keeps its own trust entries for our old positions (harmless) | Accepted |
| Passive mode cannot see permission prompts | M2 Task 1 reads them from the session file |
| Tree row has no harness label; feed rows of removed agents use color 0; the agent tree has no arrow-key navigation | M3 UI pass |
| CSP is null | Set in M3b Task 5 (checked with a debug build); verify with the release build in M5 Task 12 and again in Task 14 |
| `sessions.ended_at` is wiped by later events (fix with COALESCE) | M5 Task 1 (seen in the real database: 1 session) |
| No retention for the `events` table (measured: about 610 B per event, about 5,000 events a day in development) | M5 Task 6 |
| Two app instances can share one database (dedupe keeps the data consistent) | M5 Task 3 |
| Claude `permission-mode` and `ai-title` lines have no timestamp; at the start of a read they are stored at time 0, so 6 sessions start in 1970 (found while writing M5) | M5 Task 1 |
| Mode and title dedupe keys collide across restarts; restore resets plan mode | Not scheduled |
| The tailer reads a whole unread file at once (memory spike on a large transcript; local transcripts reach 44 MB) | M5 Task 2, before the soak |
| IPC commands call the database without `spawn_blocking` | Not scheduled; only if the UI stalls |

Accepted limits with no fix planned (PID-reuse guard needs `procStart`, a transcript replaced by an equal or larger file is not detected, and others) are in the progress ledger.

## Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)

Rescoped with the user on 2026-11-24 ("Passive now, hooks in M4"). Claude Code 2.1.330 reports permission prompts and open dialogs in its live session file (see Ground truth), and its transcripts carry every tool call and subagent. So Claude needs no hooks. The hook relay, named pipe and settings installer move to M4, built for the harnesses that need them (ADR-0004).

Exit criteria: an agent shows permission_required while Claude waits for approval, and returns to its tool's state when approved. Dialogs and input requests show waiting until they close. The Integrations screen shows each harness found on this PC, how it is monitored, and when it last sent an event. All tests pass. **Then stop for the user check-in.**

### Task 1: Waiting and permission from the session file
**Files:** `src-tauri/src/adapters/claude/{session_file.rs,mod.rs}`, `src-tauri/src/agents/{fsm.rs,manager.rs}`; tests in those files and in `src-tauri/src/monitor/pipeline.rs`.
**Interfaces:**
- `LiveSession.waiting_for: Option<String>`, read from `waitingFor`.
- A change of `status` or `waitingFor` gives one event for the `main` agent (source `session_file`, key unchanged: `claude:{sid}:main:status:{status}:{statusUpdatedAt}`):
  - `waiting` with `permission prompt`, `sandbox request` or `worker request` → `permission_requested`
  - any other `waiting` → `waiting`, target = the `waitingFor` text (through `summarize_command`)
  - `busy` → `status_changed` with state processing; `idle` or `shell` → `status_changed` with state idle; anything else → `status_changed` with no state
- `FsmCtx.resume: Option<Next>`: the state, with its evidence, that the agent had when it entered permission_required. The manager sets it on entering permission_required from a working state (anything but discovered, idle, completed, waiting, error, disconnected) and clears it when the agent leaves permission_required.
- FSM rules: the status_changed rows and the permission_requested row of the FSM table.
- [x] Tests first:
  - `session_file_reads_waiting_reason`
  - FSM table rows: waiting + permission_requested → permission_required; permission_required or waiting + busy with live children → waiting (inferred); permission_required + busy → processing, or the resume state with its evidence (observed and inferred cases); waiting or permission_required + idle → idle; coding + idle → none
  - `approved_permission_resumes_the_tool_state` (manager: reviewing/inferred → permission_requested → busy → reviewing/inferred)
  - `permission_prompt_in_session_file_then_approval` (pipeline: Bash tool line → registry waiting/permission prompt → permission_required observed, tool still Bash → registry busy → executing)
  - `dialog_in_session_file_waits_until_idle` (pipeline: idle agent → registry waiting/dialog open → waiting, fresh feed event with target "dialog open" → registry idle → idle)
- [x] Implement; `cargo test --manifest-path src-tauri/Cargo.toml --lib` green.

### Task 2: Integrations status (backend)
**Files:** create `src-tauri/src/integrations.rs`; modify `src-tauri/src/lib.rs`, `src-tauri/src/monitor/runtime.rs`, `src-tauri/src/storage/repo.rs`.
**Interfaces:**
- `Integration { harness, found: Vec<String>, monitoring: Monitoring (passive | not_supported), running: usize, last_event_ms: Option<i64> }` (serde camelCase), as `MonitorStatus.integrations`, refreshed with the rest of the status (startup, then every 10 s).
- `detect(home: &Path, path_var: Option<&OsStr>, claude_dirs: &[PathBuf]) -> Vec<(Harness, Vec<PathBuf>)>`: for each of the four harnesses, the program on PATH (`<name>.exe` or `<name>.cmd`; names `claude`, `codex`, `opencode`, `gemini`) and the config folders that exist (Claude: the adapter's config dirs; Codex `~/.codex`; OpenCode `~/.local/share/opencode` and `~/.config/opencode`; Gemini `~/.gemini/tmp`, because Google Antigravity also uses `~/.gemini`).
- `Db::last_event_ms(harness) -> anyhow::Result<Option<i64>>`: the newest stored event of that harness (a range on `session_key`, so the existing index is used).
- `running`: harness processes from the process scanner, counted per harness. `monitoring`: passive when the pipeline has an adapter for the harness.
- [x] Tests: `finds_program_on_path`, `detects_config_folders_per_harness`, `missing_harness_has_nothing_found`, `last_event_ms_per_harness`.
- [x] Implement; tests green.

### Task 3: Integrations screen
**Files:** modify `src/ipc/backend.ts`, `src/App.tsx`, `src/ui/StatusBar.tsx`, `src/ui/labels.ts` (+ test); create `src/ui/integrationRows.ts` (+ `.test.ts`) and `src/ui/Integrations.tsx`. (As built: not `integrations.ts`, because Windows file names ignore case and it would clash with `Integrations.tsx`.)
**Interfaces:**
- `MonitorStatus.integrations: Integration[]` (TS mirror).
- App loads the monitor status (every 10 s, as the status bar did) and switches between two views from the header: Agents (the M1 layout) and Integrations. The feed stays visible in both.
- `integrationRows(list, agents, events) -> IntegrationRow[]`, one row per harness: name, installed (`found` not empty), found paths, monitoring text ("Passive: session files, transcripts, processes" | "Found, not monitored yet" | "Not installed"), running processes, live agents (from the store), and last seen = the newer of `lastEventMs` and the store's newest event for that harness.
- `formatAgo(ms, now) -> string` in `labels.ts`: "just now" under 5 s, then "N s ago", "N min ago", "N h ago", "N days ago".
- [x] Tests: "rows list every harness with its monitoring", "last seen uses the newer of status and feed", "formatAgo picks the unit".
- [x] Implement; `npm test` and `npm run build` green.

### Task 4: Docs, live checks, review, check-in
**Files:** ADR `docs/architecture/decisions/0004-claude-needs-no-hooks.md` (+ index; ADR-0002 marked amended), `docs/architecture/{overview.md,data-flow.md}`, `docs/api/README.md`, `docs/glossary.md`, `docs/guides/testing.md`, this plan and the ledger.
- [x] Live checks (all PASS; results in the ledger):
  1. A permission prompt in an interactive Claude session shows permission_required within about 1 s. Approving returns to the tool's state; rejecting ends the turn (completed, then idle).
  2. A dialog (for example `/model`) shows waiting; closing it shows idle.
  3. Integrations lists Claude Code (program, config folders, passive, live agents, last event), Codex and OpenCode as found but not monitored, and Gemini CLI as not installed.
  4. Restarting the app adds no duplicate feed rows.
- [x] `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`, `npm run build`, `graphify update .`.
- [x] Final review by a fresh reviewer, then a fix pass (3 important findings fixed; see the ledger).
- [x] **STOP: check in with the user.** (The user moved on to M3.)

## Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)

Split in two parts to keep tasks small: **M3a** (art tool, style, engine with placeholder tiles) and **M3b** (full art and UI pass). The user's instruction (2026-11-24): stop once after the style sample (M3a Task 2); after approval, M3a and M3b run straight through with **one** final review and one check-in at the end.

Exit criteria: the center of the window shows the office. Every live `AgentView` is a mascot in its own color that walks (A*, no teleport) to the area of its state and plays that state's animation. Inferred states look inferred. Subagents are told apart by ring and name plate only. Sharp pixels at integer zoom. All tests pass; 30 mascots at 55 fps or more.

**Shared decisions for all M3 tasks** (details: `docs/art/style-guide.md`, written in Task 2):
- Tile 32×16 px (2:1). Tile `(tx, ty)` → screen: `x = (tx − ty) · 16`, `y = (tx + ty) · 8` (top corner of the diamond).
- Art is code in `tools/pixel-art/` (Node 24 runs `.ts` by type stripping: no enums, no parameter properties, `import type` for types, `.ts` import extensions). No new dependencies. Type check through `tools/pixel-art/node-shim.d.ts` (declares only the `node:*` functions used) and `tools` in `tsconfig.json` `include`.
- Area ids: `entrance, engineering, planning, architecture, research, conference, testing, server, review, lounge`.
- Tiled map: `orientation: "isometric"`, `tilewidth 32`, `tileheight 16`. Layers: `floor`, `walls` (tile layers), `furniture` (tile objects, property `footprint: "WxH"`, blocks those tiles), `areas` (rectangle objects, `name` = area id), `interactions` (point objects, properties `area`, `facing` (`ne|nw|se|sw`), `anim`). Tiled stores isometric object x/y in tileheight units on both axes: `tx = x / 16`, `ty = y / 16`.
- The renderer reads only `AgentView` and `AgentEvent` from `src/types/agent.ts`.

### M3a Task 1: Art tool core
**Files:** create `tools/pixel-art/{png.ts,palette.ts,grid.ts,build.ts,node-shim.d.ts}`, tests `tools/pixel-art/{png,grid}.test.ts`; modify `package.json` (`"art": "node tools/pixel-art/build.ts"`), `vite.config.ts` (`test.include` adds `tools/**/*.test.ts`), `tsconfig.json` (`include` adds `tools`).
**Produces:**
- `encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array` (RGBA 8-bit, filter 0, `deflateSync`, `crc32` from `node:zlib`).
- `PALETTE: readonly string[]` (hex `#rrggbb`), named indices `C` (plain object of numbers), `AGENT_RAMPS: readonly (readonly [light: number, base: number, shadow: number, outline: number])[]` (16 ramps, palette indices). `TRANSPARENT = -1`.
- `class Grid { width; height; get(x, y): number; set(x, y, c): void; rect(x, y, w, h, c); hline/vline; blit(src: Grid, x, y, flipX?: boolean); outline(outlineOf: (c: number) => number): void; toRgba(palette): Uint8Array; scale(k: number): Grid }`. `set` throws on an index outside the palette (keeps every pixel on palette). `outline` paints each transparent pixel that touches an opaque pixel (4-neighbour) with `outlineOf(that pixel)`.
- [x] Tests first: `png round trip` (signature bytes, IHDR width/height/bit depth 8/color type 6, `inflateSync` of IDAT gives filter byte 0 + the pixels), `crc of IEND is ae426082`, `outline only paints the border` (3×3 block in 7×7 grid: 9 inner pixels unchanged, 12 border pixels painted, corners stay transparent), `set rejects off-palette index`.
- [x] Implement; `npm test` green; `npm run build` green.

### M3a Task 2: Style guide and style sample — GATE
**Files:** create `docs/art/style-guide.md`, `tools/pixel-art/{iso.ts,mascot.ts,furniture.ts}`, test `tools/pixel-art/mascot.test.ts`; outputs `docs/art/style-sample.png` and `docs/art/style-sample@4x.png`; modify `docs/README.md`.
**Produces:** **As built:** `iso.ts`: `toScreen(o, wx, wy, wz)`, `toWorld`, `isoBox(g, o, {x,y,z,w,d,h}, ramp, faces?)` (top light, left-front base, right-front shadow), `isoLine`. `mascot.ts`: `GLYPH`, `glyphCells()`, `mascotGrid(ramp): Grid`. `furniture.ts`: `woodFloor`, `desk`, `monitor`, `chair`, `layer(scene, outlineOf, draw)` (draw, outline once, stack). Palette: 14 environment ramps + 16 agent ramps, 4 shades each (120 colors). `npm run art -- sample` writes both PNGs.
- [x] Test first: `mascot matches the glyphs` (half-cell rows, 0-based: body 12 wide (cells 2–13), 16 with arms; eye notches at cells 4 and 11 of row 1; 4 legs at cells 3, 5, 10, 12).
- [x] Write the style guide (projection, palette, light, outline, mascot scale, rendering, observed vs inferred).
- [x] Draw the sample: 4×4 wood floor, desk with 2 monitors and a chair, mascot in agent colors 0 and 1. Read the 4× PNG, compare with the references.
- [x] **STOP: show the user the sample. Do not make the full asset set until approved.**

### M3a Task 3: Exporters and placeholder assets
**Files:** create `tools/pixel-art/{aseprite.ts,tiled.ts,placeholder.ts}`, test `tools/pixel-art/export.test.ts`; outputs `src/assets/sprites/mascot.{png,json}`, `src/assets/office/{tiles.png,tiles.tsj,office.tmj}`.
**Produces:**
- `sheet(frames: {name: string; grid: Grid}[], tags: {name: string; from: number; to: number; direction: "forward" | "pingpong"}[], frameMs: number) -> {png: Uint8Array; json: AsepriteJson}`: one row strip, `frames` keyed by name with `frame{x,y,w,h}` and `duration`, `meta{image, size, scale: "1", frameTags}`. Pixi `Spritesheet` reads this format directly.
- `tileset(name, tiles: {grid: Grid; props?: Record<string, string | boolean>}[]) -> {png; tsj}` and `map(...) -> tmj` (Tiled 1.10 JSON, `"type":"map"`, the layers listed above).
- Placeholder assets: floor, wall, blocked, interaction marker tiles; a small test map (two areas, one desk, one interaction each); mascot with tags `idle` and `walk_front`, `walk_back`.
- [x] Tests first: `aseprite json has frames and tags in order`, `tiled map lists the five layers`, `tileset tile count matches image`.
- [x] Implement; `npm run art` writes the assets; tests green.

### M3a Task 4: Pixi, iso math, Tiled loader
**Files:** `package.json` (add `pixi.js` 8), create `src/office/{iso.ts,tiled.ts}` + tests.
- [x] Check the PixiJS 8 API with context7 (`Application.init`, `Assets.load`, `Spritesheet`, `AnimatedSprite`, `TextureStyle` / `scaleMode: "nearest"`, `roundPixels`). Log what changed from older Pixi in the ledger.
**Produces:** `tileToScreen(tx, ty): {x, y}`, `screenToTile(x, y): {tx, ty}` (floored); `loadOffice(tmj: unknown, tsj: unknown): OfficeMap { width; height; floor: number[]; walls: number[]; blocked: Uint8Array; furniture: {gid, tx, ty, w, h}[]; areas: Map<AreaId, {tx, ty, w, h}>; interactions: {area: AreaId; tx; ty; facing; anim}[] }`.
- [x] Tests first: `iso round trip for tile centers`, `tiled_loader_reads_areas_and_interactions`, `furniture footprint blocks its tiles`, `unknown area name is rejected`.
- [x] Implement; green.

### M3a Task 5: Navigation and reservations
**Files:** create `src/office/{navgrid.ts,astar.ts}`, `src/office/characters/reservations.ts` + tests.
**Produces:** `findPath(map: OfficeMap, from: Tile, to: Tile): Tile[] | null` (8 directions, cost 1 / √2, octile heuristic, a diagonal needs both side tiles free). `class Reservations { claim(agentKey, area): Interaction | Tile; release(agentKey) }`: one agent per interaction point; when all are taken, the nearest free walkable tile inside the area (overflow).
- [x] Tests first: `astar_avoids_blocked_tiles`, `astar_no_corner_cutting`, `astar_returns_null_when_unreachable`, `reservations_unique`, `full_area_gives_overflow_tiles`, `release_frees_the_point`.
- [x] Implement; green.

### M3a Task 6: Depth, layers, camera
**Files:** create `src/office/{depth.ts,layers.ts,camera.ts}` + tests.
**Produces:** `depthOf(item: {tx: number; ty: number; w?: number; h?: number}, layer: number): number`: front-most footprint tile `(tx + w − 1) + (ty + h − 1)`, then layer as tie-break (floor < furniture = character < overlay). Characters use their current float position. Re-sorted when a character changes tile. `layers.ts` builds Pixi containers `floor, walls, world (sorted), overlay (name plates, indicators)`. `camera.ts`: `clampZoom(z): 1..6 integer`, `fitZoom(mapW, mapH, viewW, viewH): number`, pan offsets rounded to whole screen pixels.
- [x] Tests first: `depth_character_behind_desk_drawn_first`, `depth_character_in_front_of_desk_drawn_last`, `zoom_is_integer_and_clamped`, `fit_picks_largest_zoom_that_fits`.
- [x] Implement; green.

### M3a Task 7: Activity map and character controller
**Files:** create `src/office/activityMap.ts`, `src/office/characters/controller.ts` + tests.
**Produces:** `activityFor(state: AgentState): {dest: AreaId | "current" | "exit"; anim: string}` with this table (spec Phase 8):

| State | Dest | Anim |
|---|---|---|
| discovered | entrance | spawn |
| idle | lounge | resting |
| processing | current | processing |
| planning | planning | planning |
| architecting | architecture | architecting |
| reading / researching | research | reading / researching |
| coding / refactoring | engineering | coding |
| executing | server | executing |
| testing / debugging | testing | testing / debugging |
| reviewing | review | reviewing |
| delegating / collaborating | conference | delegating / collaborating |
| waiting / permission_required / error | current | waiting / permission / error |
| completed | lounge | completed, then resting |
| disconnected | exit (walk to the entrance) | exit |

`class CharacterController { constructor(key, map, reservations, start: Tile); setView(view: AgentView, nowMs): void; update(dtMs, nowMs): void; readonly x: number; readonly y: number; readonly dir: "ne"|"nw"|"se"|"sw"; readonly anim: string; readonly inferred: boolean; readonly gone: boolean }`. Speed 2 tiles/s. A new destination waits until the state has held 1500 ms, except permission_required, error, completed and disconnected (at once). A destination change while walking takes effect at the next tile boundary (new path from there). While walking the anim is `walk_front` (se/sw) or `walk_back` (ne/nw); on arrival it is the state's anim. `gone` turns true after the exit anim at the entrance.
- [x] Tests first: `activity_map_matches_phase8_table` (all 20 states), `controller_retargets_without_teleport` (each update moves at most speed·dt, path continues from the tile boundary), `dwell_suppresses_flapping`, `urgent_states_act_at_once`, `exit_ends_gone_at_entrance`, `inferred_view_sets_inferred`.
- [x] Implement; green.

### M3a Task 8: Office view
**Files:** create `src/office/OfficeView.tsx`, `src/office/characters/sprites.ts`; modify `src/App.tsx` (center slot).
- `OfficeView({agents, selectedKey, onSelect})`: Pixi `Application` (`antialias: false`, `roundPixels: true`, nearest scale mode, background = palette void), one `CharacterController` and `AnimatedSprite` per agent key, name plate (name, harness, model), floor ring (parent: full ring; subagent: smaller ring), inferred look: dotted ring and `?` plate marker. Click selects. Ticker stops when `document.hidden`. Controllers for removed keys play exit then are destroyed.
- `sprites.ts`: loads the mascot sheet, makes one texture set per agent color (palette swap of the base ramp, once at load).
- [x] Live check: `npm run tauri dev`; this session's mascot appears at the entrance, walks to the area of its state, and is sharp at zoom 1–6. `npm test`, `npm run build` green.

### M3b Task 1: Tileset and furniture
**Files:** `tools/pixel-art/{floors.ts,walls.ts,furniture.ts}`; outputs `src/assets/office/tiles.{png,tsj}`.
- Floors: wood planks, blue-grey tiles, carpet. Walls: plain, window, door (back walls only, 48 px high; low cut front edge). Furniture per area: engineering desks with 2 monitors and chairs; planning table and whiteboard; architecture diagram board and drafting table; research bookshelves and reading desk; conference table with chairs; testing bench with monitors; server racks; review desk with large monitor; lounge sofa, coffee machine, water cooler; plants; staircase as decor only.
- [x] Test: `every tile is on palette and has a footprint`. Visual: render a contact sheet `docs/art/tiles-sheet@2x.png` and compare with the references.

### M3b Task 2: Mascot animations and indicators
**Files:** `tools/pixel-art/{mascot.ts,indicators.ts}`; outputs `src/assets/sprites/{mascot,indicators}.{png,json}`.
- Frame tags: `spawn, idle, walk_front, walk_back, processing, coding, planning, architecting, reading, researching, executing, testing, debugging, reviewing, delegating, collaborating, waiting, permission, error, completed, resting, exit`, 2–6 frames each, front and back drawn, the other 2 directions mirrored at runtime. Base ramp = agent ramp 0. Indicators: permission `!`, error, completed sparkle, waiting dots, inferred `?` (outline-only variants for inferred).
- [x] Test: `mascot sheet has every frame tag`, `every frame keeps the glyph silhouette` (body width 12 in every frame).

### M3b Task 3: The office map
**Files:** `tools/pixel-art/office.ts`; output `src/assets/office/office.tmj`.
- One cutaway floor with the 10 areas, warm wood for engineering, planning, conference and lounge; cool blue for server, testing, architecture; entrance at the front edge.
- [x] Tests (load the real map through `loadOffice`): `every area has at least 4 interaction points`, `every interaction is reachable from the entrance`, `no interaction sits on a blocked tile`.

### M3b Task 4: Agent color ramps in the UI
**Files:** modify `src/ui/palette.ts` (colors from the 16 art ramps; remove its `shortcut:`), `tools/pixel-art/build.ts` (writes `src/assets/agent-ramps.json`, read by `palette.ts` and `sprites.ts`).
- [x] Test: `ui colors equal the ramp base colors`, `16 ramps are distinct`.

### M3b Task 5: UI pass
Skills: `impeccable`, `ui-ux-pro-max`. **Files:** `src/App.tsx`, `src/ui/*`.
- Office in the center, slim nav rail (Office, Integrations), collapsible agents panel (with harness label), details drawer, feed strip. Feed rows of removed agents keep their color (store the color per agent key). Agent tree: arrow-key navigation. Decide the CSP (Pixi needs `blob:`/`data:` for textures; no remote content) and set it in `tauri.conf.json`.
- [x] Tests: existing UI tests still green, plus `feed row keeps color after agent removal`, `arrow keys move the selection`.

### M3b Task 6: Visual and performance check
- Dev-only REPLAY mode (labeled "REPLAY" on screen) that feeds a recorded event list from `src/test/fixtures` into the store. Screenshots of the Vite dev page through Playwright MCP (needs `npx playwright install chrome`: ask first), compared with the references. Stress replay of 30 agents: 55 fps or more (Pixi ticker FPS).
- [x] Record results in the ledger and `docs/guides/testing.md`.

**As built (M3):** placeholder art was skipped (the sample was approved, so the real tileset, mascot and map were built before the office view); `navgrid.ts` and `layers.ts` were folded into `tiled.ts`/`astar.ts` and `OfficeView.tsx`; the tiles contact sheet is replaced by `docs/art/office-preview@2x.png`; REPLAY is synthetic (`src/replay.ts`), not a recorded real session. Every deviation has a ruling in the ledger.

### M3b Task 7: Docs, review, check-in
- Docs: `docs/architecture/overview.md` (office renderer), `docs/architecture/decisions/0005-art-as-code-and-pixi-office.md` (+ index), `docs/guides/setup.md` (`npm run art`), `docs/glossary.md`.
- [x] `cargo test`, clippy, `npm test`, `npm run build`, `graphify update .`.
- [x] One final review by a fresh reviewer, then a fix pass (1 critical, 3 important fixed + 2 minors re-graded and fixed; 5 minors deferred, see the ledger).
- [x] **STOP: check in with the user.** (Done; the user moved on to M4.)

## Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)

Written and approved on 2026-11-24 (the user's split). **M4a**: hook relay, named pipe, capture mode, settings installer, Codex. **M4b**: OpenCode, Gemini CLI ("unverified"), generic adapter, per-harness enable/disable. Hooks are only for harnesses that need them (ADR-0004): Claude Code stays hookless and its `settings.json` is never touched. Codex needs hooks because its rollouts never record permission prompts, and in code mode the commands and edits inside a cell appear only when they finish.

Stops: M4a Task 8 (show the exact diff of the real `~/.codex/hooks.json`, install only after approval); end of M4a (live checks, check-in); end of M4b (one final review by a fresh reviewer, check-in).

Exit criteria: Codex sessions appear live with true states (permission prompts and code-mode tools through hooks, everything else passively). The Integrations screen installs, repairs and removes Codex hooks after the user reviews the exact diff. Orca's and rtk's hook entries stay byte-identical. With the app closed, harnesses run with no hook errors. M4b adds OpenCode, Gemini CLI (unverified), the generic adapter and per-harness toggles. All tests pass.

**Shared decisions for all M4 tasks** (rulings in the ledger):
- The relay is a second binary of `src-tauri`, `src/bin/agentic-office-hook.rs`, std only; `default-run = "agentic-office"`; no workspace. `cargo test` builds it; dev needs `cargo build --manifest-path src-tauri/Cargo.toml --bins` once before installing hooks.
- Pipe `\\.\pipe\agentic-office-v1`, message v1: `{"v":1,"harness":"<name>","receivedAtMs":<ms>,"payload":<raw hook stdin>}`. One message per connection.
- The installed relay copy is `%LOCALAPPDATA%\com.agenticoffice.desktop\bin\agentic-office-hook.exe`, a stable path so the hook command (and Codex's trust) does not change across app updates.
- Hook groups are only appended: a new group goes at the end of its event's array, and a new event key at the end of `hooks`. Agentic Office never writes Codex's `config.toml` or `.hook-trust`; the user trusts our hooks in Codex's review screen.
- Codex events: SessionStart, PreToolUse, PermissionRequest, PostToolUse, SubagentStart, SubagentStop (`async: true`) and SessionEnd (synchronous, as Codex requires); `timeout: 2`. No UserPromptSubmit or Stop (prompt and reply text): rollouts carry turn starts and ends.
- Capture mode: env var `AGENTIC_OFFICE_HOOK_CAPTURE=1` logs each payload's key names and value types (keys that look like paths or are over 64 chars masked). The only value logged is `hook_event_name`.
- Codex identity: session = `session_meta.session_id`; agent = `main`, or the thread id for a subagent; parent = `parent_thread_id` (`main` when it equals the session id); name = `role: nickname`. Dedupe keys `codex:{sid}:{agent}:…` share tool ids (`tool:{id}:start|end`) and turn ids (`turn:{id}:start|end`) between hooks and rollouts.
- Every task: tests first and seen failing; `cargo test --manifest-path src-tauri/Cargo.toml`, clippy `--all-targets -D warnings`, `npm test` and `npm run build` where touched; a ledger line; `graphify update .`; the matching doc updated in the same task. Context7 before tokio, Tauri 2 and rusqlite code.

### M4a Task 1: Hook relay binary
**Files:** create `src-tauri/src/bin/agentic-office-hook.rs`, `src-tauri/tests/hook_relay.rs`; modify `src-tauri/Cargo.toml` (`default-run = "agentic-office"`; tokio features `net`, `io-util`).
**Produces:**
- `agentic-office-hook <harness> [pipe]`. The harness must match `^[a-z_]{1,32}$` (otherwise exit without sending). Default pipe `\\.\pipe\agentic-office-v1`; the second argument exists for tests.
- Sends the v1 message: the bytes `{"v":1,"harness":"<harness>","receivedAtMs":<unix ms>,"payload":` + stdin trimmed (`null` when empty) + `}`, then closes.
- stdin cap 8 MiB (over: send nothing). Pipe not found: exit at once. `ERROR_PIPE_BUSY` (231): retry every 10 ms for up to 150 ms.
- A watchdog thread exits the process with code 0 after 500 ms. A silent panic hook. Never writes to stdout or stderr. Always exits 0.
- [x] Tests first (`tests/hook_relay.rs`, exe from `env!("CARGO_BIN_EXE_agentic-office-hook")`, a unique pipe name per test, a tokio named pipe server as the receiver):
  - `no_server_exits_zero_under_300ms`: exit 0, stdout and stderr empty, elapsed < 300 ms.
  - `delivers_payload_to_test_pipe`: one message; `v == 1`, `harness == "codex"`, `|receivedAtMs − now| < 5000`, `payload` equal to the JSON written to stdin.
  - `busy_pipe_is_retried_then_delivered`: the only instance is held by another client; a second instance appears 50 ms later; the message arrives.
  - `open_stdin_is_cut_by_the_watchdog`: stdin never closed; exit 0 within 900 ms; nothing printed.
  - `oversized_payload_is_not_sent` (8 MiB + 1 byte): exit 0; the server gets nothing.
  - `bad_harness_name_sends_nothing` (`co dex"`).
- [x] Implement; tests green; clippy clean.

### M4a Task 2: Pipe server, capture mode, hook routing
**Files:** create `src-tauri/src/monitor/pipe_server.rs`; modify `src-tauri/src/monitor/{mod.rs,runtime.rs,pipeline.rs}`, `src-tauri/src/adapters/mod.rs`, `src-tauri/src/events/model.rs`, `docs/api/README.md` (pipe section), `docs/architecture/overview.md`.
**Produces:**
- `PIPE_NAME`, `MAX_MESSAGE_BYTES = 8 MiB + 4 KiB`.
- `HookMessage { harness: Harness, received_at_ms: i64, payload: serde_json::Value }`; `parse_message(&[u8]) -> Option<HookMessage>` (None unless `v == 1` and the harness is known).
- `payload_shape(&Value) -> Value`: leaves become `"string"`, `"number"`, `"bool"`, `"null"`; arrays list up to 3 distinct element shapes; objects keep their keys down to depth 4 (deeper: `"object"`); a key containing `/`, `\`, `:` or whitespace, or longer than 64 chars, becomes `"<key>"`.
- `spawn(name: &str, read_timeout: Duration, capture: bool, tx: tokio::sync::mpsc::Sender<HookMessage>) -> io::Result<()>`: creates the first instance (`first_pipe_instance(true)`, `reject_remote_clients(true)`) before returning, so "already in use" is an error. Then serves on its own "hook-pipe" thread (own current-thread runtime): connect, create the next instance, read at most `MAX_MESSAGE_BYTES` within `read_timeout`, parse, capture log (target `hook_capture`: harness, `hook_event_name`, shape), `try_send` (full: warn and drop).
- `Harness::parse(&str) -> Option<Harness>` (inverse of `as_str`).
- `HarnessAdapter::on_hook(&mut self, msg: &HookMessage, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>)` with an empty default body.
- `Pipeline::on_hook(&mut self, msg: &HookMessage, procs: &dyn ProcessQuery, now_ms: i64)`: only adapters whose `harness()` equals `msg.harness`.
- Runtime: `spawn(PIPE_NAME, 2 s, capture, tx)`; on error, `record_error("hook pipe unavailable: …")` and stay passive. A select branch records the last hook time per harness, runs `pipeline.on_hook` in `guard`, and logs the latency `now − received_at_ms` at debug.
- [x] Tests first:
  - `pipe_server_delivers_message` (a client writes a v1 message; the channel gets an equal payload).
  - `second_server_on_same_name_fails` (second `spawn` is an error).
  - `oversized_message_is_dropped`.
  - `slow_client_is_dropped_after_timeout` (100 ms timeout; a client that sends nothing is dropped; the next client still arrives).
  - `malformed_or_unknown_harness_is_dropped` (`"v":2`, harness `"nope"`, invalid JSON).
  - `shape_keeps_keys_and_types_not_values` (a payload with a prompt, a command and a path key gives a shape with none of those strings, with `"string"` and `"<key>"`).
  - `relay_constants_match_server` (`include_str!` of the relay source contains `PIPE_NAME` and `"v":1`).
  - `hook_messages_reach_only_their_adapter` (two fake adapters; a codex message reaches only the codex one).
- [x] Implement; green. Live smoke: app running with capture on, a sample payload sent through the real relay gives one `hook_capture` log line with types only.

### M4a Task 3: Byte-preserving `hooks.json` editor
**Files:** create `src-tauri/src/integrations/hooks_json.rs`, fixture `src-tauri/tests/fixtures/codex/hooks-orca-rtk.json` (synthetic, same structure as the real file: Orca's command on its 9 events, rtk on PreToolUse with matcher `Bash`, 2-space indent, `C:/Users/u/…` paths); modify `src-tauri/Cargo.toml` (`serde_json` feature `preserve_order`), `src-tauri/src/integrations.rs` (`pub mod hooks_json;`).
**Produces:**
- `MARKER = "agentic-office-hook"`; `HookSpec { events: Vec<(String, bool /* async */)>, command: String, timeout_s: u64 }`.
- `add_hooks(text: &str, spec: &HookSpec) -> Result<String, EditError>`, `remove_hooks(text: &str) -> Result<String, EditError>`, `hook_status(text: &str, spec: &HookSpec) -> Result<Vec<String> /* missing events */, EditError>`, `unified_diff(before: &str, after: &str) -> String` (3 lines of context, `@@ -a,b +c,d @@` hunks).
- `EditError`: `Unparseable`, `UnexpectedShape(String)`, `NotRoundTrip`.
- Our handler: `{"type":"command","command":<command>,"timeout":<t>,"async":true}` (no `async` key when false), in a new group `{"hooks":[handler]}` appended to the event's array; a missing event key is appended to `hooks`; an empty or missing file becomes `{"hooks":{…}}` (2-space, LF, final newline). An event counts as installed when any handler's `command` contains `MARKER`.
- Remove deletes only handlers whose command contains `MARKER`, then the groups and event keys that this removal emptied (empty ones that were already there stay).
- The format is detected (indent string or compact, CRLF, final newline, BOM) and used to render. The unmodified file must render byte-identical, or the edit is refused with `NotRoundTrip`.
- [x] Add `preserve_order` first; run the whole suite.
- [x] Tests first:
  - `orca_entries_untouched_byte_for_byte`: after `add_hooks`, `unified_diff` has no `-` lines; every original group is at the same index with equal JSON; `remove_hooks(add_hooks(x)) == x` byte for byte.
  - `install_is_idempotent`; `remove_only_removes_ours` (a foreign command containing "agentic-office" without "-hook" stays; Orca and rtk stay).
  - `unparseable_file_is_not_written` (invalid JSON, `"hooks": []`, an event that is not an array: errors).
  - `status_detects_removed_entries` (our PreToolUse group deleted by hand gives `["PreToolUse"]`).
  - `hand_formatted_file_is_refused`; `crlf_bom_and_four_space_files_round_trip`; `missing_file_gets_a_new_hooks_object`; `unified_diff_marks_added_lines_with_context`.
- [x] Implement; green.

### M4a Task 4: Installer, IPC commands, hook status
**Files:** create `src-tauri/src/integrations/installer.rs`; modify `src-tauri/src/integrations.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/monitor/runtime.rs`, `docs/api/README.md`, `docs/guides/setup.md`.
**Produces:**
- `HookAction { Install, Remove }` (snake_case). `HookTarget { harness: Harness, file: PathBuf, spec: HookSpec }`; `codex_target(home: &Path, relay_dst: &Path) -> HookTarget` (`<home>/.codex/hooks.json`, the 7 events of the shared decisions, timeout 2).
- Command form: checked first against Codex's Windows `build_command` (context7). Default is Orca's form: the relay path with `/` separators, unquoted, then ` codex`. A path with spaces is quoted only if Codex passes the command raw; otherwise install refuses with a clear message.
- `HookPreview { file, diff, token, changes }` (camelCase); `preview(target: &HookTarget, action: HookAction) -> anyhow::Result<HookPreview>`; token = hex of `DefaultHasher` over the file bytes as read (empty file when missing).
- `apply(target, action, token, relay_src: &Path, relay_dst: &Path, backup_dir: &Path, now_ms: i64) -> anyhow::Result<()>`: re-reads the file; a changed token is an error ("changed since the preview"). Install copies the relay when its bytes differ (missing source: an error naming `cargo build --bins`, nothing written). Backup `backup_dir/codex-hooks.<now_ms>.json`, newest 3 kept (none when the file did not exist). Writes `<file>.agentic-office-tmp` next to the file, then renames it over.
- `HookInfo { file, state: not_installed | installed | partial | unreadable, missing: Vec<String>, relay_present: bool, last_hook_ms: Option<i64> }` as `Integration.hooks: Option<HookInfo>` (Codex only), refreshed with the status every 10 s.
- IPC: `preview_hooks(harness, action) -> HookPreview`, `apply_hooks(harness, action, token)`. Other harnesses: error.
- Startup: when the Codex hooks are installed and our relay copy differs from the app's relay, the copy is replaced (our own folder only).
- `#[ignore] print_codex_hook_preview`: reads the real `~/.codex/hooks.json` (read-only) and prints the install diff, for the Task 8 gate.
- [x] Context7: Tauri 2 path API (`app_data_dir`, `app_local_data_dir`) and command arguments.
- [x] Tests first (temp dirs): `install_writes_backup_and_file_atomically`, `install_refuses_when_file_changed_since_preview`, `remove_restores_original_bytes`, `keeps_last_three_backups`, `missing_relay_is_reported_and_nothing_written`, `relay_copy_skipped_when_identical`, `hook_info_reports_partial_and_missing_relay`.
- [x] Implement; green.

### M4a Task 5: Integrations screen: hook setup
**Files:** modify `src/ipc/backend.ts` (`HookInfo`, `HookPreview`, `previewHooks`, `applyHooks`), `src/ui/integrationRows.ts` (+ test), `src/ui/Integrations.tsx`; create `src/ui/HookSetup.tsx`.
**Produces:**
- `hookRow(info: HookInfo | null, nowMs: number) -> { state, text, action: "install" | "repair" | "remove" | null } | null`. Texts:
  - not installed: "Hooks: not installed", action install;
  - installed, no event: "Hooks installed, no events yet. Start Codex and choose Trust when it asks.";
  - receiving: "Hooks: receiving (last event N s ago)";
  - partial: "Hooks: N of 7 missing", or "The hook program is missing", action repair;
  - unreadable: "hooks.json is not plain JSON that can be edited safely; nothing will be changed."
- `HookSetup`: the file path, the unified diff (monospace; `+` green, `-` red), notes (only Agentic Office lines change; Codex asks to trust the new hooks at its next start; a backup is kept), buttons Install or Remove and Cancel; apply sends the preview's token; errors inline; the status reloads after apply.
- Header copy: "Nothing here changes their settings unless you install hooks after reviewing the exact change."
- [x] Tests first (Vitest): "hook text for each state", "partial offers repair", "receiving shows the age", "diff lines are classed added, removed, context".
- [x] Implement; `npm test`, `npm run build` green; visual check of the Integrations screen with a PrintWindow capture.

### M4a Task 6: Codex rollout parser
**Files:** create `src-tauri/src/adapters/codex/mod.rs` (module declarations until Task 7), `src-tauri/src/adapters/codex/rollout.rs`, fixtures `src-tauri/tests/fixtures/codex/{main.jsonl,subagent.jsonl}` (synthetic, shaped like Ground truth, no real prompts or code); modify `src-tauri/src/adapters/mod.rs`, `src-tauri/src/events/classify.rs`.
**Produces:**
- `ThreadMeta { thread_id, session_id, agent_id, parent_agent_id: Option<String>, name: Option<String>, agent_type: Option<String>, cwd: Option<String>, originator: Option<String> }` from `session_meta` (agent `main` when `id == session_id`).
- `RolloutCtx` (meta, model, mode, open calls by call id) and `parse_line(ctx: &mut RolloutCtx, line: &str) -> Vec<AgentEvent>`; keys `codex:{sid}:{agent}:…`.
- Mapping:
  - `session_meta` sets `ctx.meta` (no event; the adapter starts the agent).
  - `turn_context`: model; a mode change gives mode_changed (`mode:{turn_id}:{mode}`).
  - `task_started` → prompt_submitted (`turn:{turn_id}:start`); `task_complete` and `turn_aborted` → turn_completed (`turn:{turn_id}:end`).
  - `function_call` (arguments parsed as JSON) and `custom_tool_call` (input text) → tool_started (`tool:{call_id}:start`, `classify_tool`); `web_search_call` → a researching start and finish pair.
  - `function_call_output` and `custom_tool_call_output` → tool_finished (`tool:{call_id}:end`).
  - `item_completed` with a known call id: CommandExecution `failed` or a non-zero `exit_code` → tool_failed, else tool_finished (`tool:{id}:end`).
  - `item_completed` with an unknown id (inside a code cell): CommandExecution, FileChange, McpToolCall and WebSearch become tool_started at `started_at_ms` and tool_finished or tool_failed at `completed_at_ms` (`tool:{item.id}:start|end`). CommandExecution whose `parsed_cmd` are all `read` → reading; FileChange → coding with the first path; McpToolCall → `classify_tool("mcp__{server}__{tool}")`.
  - Everything else is ignored. No prompt, message, reasoning, output or code text is kept.
- Classifier: `request_user_input` and `wait_agent` → waiting; `followup_task` and `interrupt_agent` → collaborating; `delegate_task` → delegating; `write_stdin` → executing; `exec` (a code cell) stays processing with no target.
- [x] Tests first: `session_meta_gives_identity_workspace_and_parent` (main; a thread_spawn subagent named "explorer: Darwin", type "explorer", parent `main`), `turn_events_map_to_prompt_and_completion`, `function_call_then_output_pairs_by_call_id` (exec_command `cargo test` → testing), `command_item_failure_marks_tool_failed`, `code_mode_cell_is_processing_and_nested_items_are_pairs`, `plan_mode_from_turn_context`, `unknown_and_malformed_lines_are_ignored`, `no_prompt_or_code_text_is_kept` (serialized events contain none of the fixture's marker strings), `classifies_codex_agent_tools`.
- [x] Implement; green. Run `#[ignore] parses_every_local_rollout_without_panic` once (counts per event kind; 0 malformed).

### M4a Task 7: Codex adapter (passive) and runtime wiring
**Files:** `src-tauri/src/adapters/codex/{mod.rs,tests.rs}`, fixture `src-tauri/tests/fixtures/codex/session_index.jsonl`; modify `src-tauri/src/monitor/runtime.rs`, `docs/architecture/{overview.md,data-flow.md}`.
**Produces:**
- `CodexAdapter::new(home: &Path, codex_home_env: Option<&Path>) -> Self`. Homes: `~/.codex`, `$CODEX_HOME`, and homes seen in Codex processes (`ProcInfo.env_config_dir`), deduped by canonical path; watch roots `<home>/sessions`; `config_dirs()` = the homes.
- Startup (first rescan): rollouts modified less than 10 min ago are read (from their cursor, or 0); older ones are marked read without parsing.
- A main session becomes live (inferred) on its first events: session_started `codex:{sid}:main:started:transcript:{now}`, workspace = cwd, name = the `session_index.jsonl` thread name, else the cwd's folder name. It ends (inferred) after 10 min with no new lines, or when a Codex process exits and no other running Codex process has the session's cwd (source process). Lines of an ended session revive it only when newer than the end.
- A subagent (thread with a parent) starts on its first events: subagent_started `codex:{sid}:{aid}:subagent-started` (`:revived:{now}` on a revive) with parent, name and type. Its turn end finishes it (subagent_finished, inferred); new lines revive it; it ends with its session.
- `session_index.jsonl` is read on each rescan through the tailer; a new thread name for a live session gives agent_renamed (`codex:{sid}:main:title:{updated_at}`).
- `live_agents()` lists the live sessions and subagents. The runtime adds the adapter to the pipeline (Integrations then shows Codex as passive).
- [x] Tests first (pipeline level, temp Codex home, fake processes): `recent_rollout_at_startup_appears_live`, `old_rollout_at_startup_is_skipped` (mtime set 1 h back), `codex_tool_events_drive_states`, `subagent_rollout_nests_under_its_parent`, `subagent_turn_end_finishes_it_and_new_lines_revive`, `quiet_codex_session_ends_inferred`, `codex_exit_ends_sessions_in_its_folder`, `restart_does_not_duplicate_codex_events`, `codex_home_from_process_env_is_watched`, `thread_name_renames_the_session`.
- [x] Implement; green. Live: `npm run tauri dev`; Integrations shows Codex as passive; no errors in the status bar.

### M4a Task 8: LIVE GATE — real `hooks.json`, trust, capture
- [x] Build the bins (`cargo build --manifest-path src-tauri/Cargo.toml --bins`) and run `npm run tauri dev` with `AGENTIC_OFFICE_HOOK_CAPTURE=1`.
- [x] Print the exact install diff for `~/.codex/hooks.json` (`print_codex_hook_preview`, read-only). **STOP: show the user the diff. Install only after approval.**
- [x] After approval: Install from the Integrations screen (the same diff; the user clicks it or tells me to).
- [x] Verify on the real file: the diff has only `+` lines, Orca's and rtk's groups keep their positions, and `remove_hooks` of the installed file equals the backup byte for byte.
- [x] The user starts Codex in a terminal. The "Hooks need review" screen must list only the 7 Agentic Office hooks (Orca's and rtk's stay trusted). The user trusts them and runs a short task: one shell command, one file edit, one subagent, one approval prompt. Then exits.
- [x] Read the capture log. Record, per event, the payload key names and value types, and the hook order around the permission prompt, in Ground truth. Ledger line.

### M4a Task 9: Codex hook parser
**Files:** create `src-tauri/src/adapters/codex/hook.rs`, fixtures `src-tauri/tests/fixtures/codex/hooks/*.json` (synthetic, shaped from the Task 8 Ground truth); modify `src-tauri/src/adapters/codex/mod.rs` (`on_hook`), `docs/architecture/data-flow.md`.
**Produces** (field names as Task 8 confirms them; every event observed, source hook):
- SessionStart (startup, resume, clear, fork) → session_started (`codex:{sid}:main:started:hook:{received}`); compact is ignored. SessionEnd → session_ended.
- PreToolUse → tool_started (`tool:{tool_use_id}:start`, `classify_tool`); PostToolUse → tool_finished or tool_failed (`tool:{tool_use_id}:end`). These share keys with the rollout events.
- PermissionRequest → permission_requested. SubagentStart → subagent_started (`{aid}:subagent-started`); SubagentStop → subagent_finished.
- Agent = the payload's `agent_id` mapped to the rollout's thread id, else `main`.
- A hook from an unknown session marks it live (observed) and reads its `transcript_path` rollout first, so a subagent gets its parent from `session_meta`.
- A PreToolUse that arrives after its PostToolUse (async hooks can arrive out of order) is dropped.
- A message whose ids are over 128 chars or contain control characters is ignored.
- [x] Tests first: `hook_and_rollout_tool_events_collapse` (the same call through both paths: one start and one end stored), `late_pre_tool_hook_after_post_does_not_reopen_the_tool`, `permission_request_then_post_tool_use`, `hook_for_unknown_session_starts_it_observed_and_reads_its_rollout`, `subagent_hooks_use_the_rollout_parent`, `session_end_hook_ends_session`, `hostile_payload_is_ignored`, `no_payload_text_is_kept`.
- [x] Implement; green.

### M4a Task 10: Docs, live checks, check-in
**Files:**
- New: `docs/architecture/decisions/0006-hook-relay-and-named-pipe.md` (+ index).
- Updated: `docs/architecture/{overview.md,data-flow.md}`, `docs/api/README.md`, `docs/guides/{setup.md,testing.md}`, `docs/glossary.md` (relay, hook trust, capture mode, code mode), `CLAUDE.md` (structure line for `src-tauri/src/bin/`), this plan (Status) and the ledger.
- [x] `cargo test`, clippy, `npm test`, `npm run build`, `graphify update .`.
- [x] Live checks (PASS or FAIL in the ledger): all 5 PASS after the fixes they led to.
  1. Codex alone: name, workspace and model; live tool states; a subagent nests under its parent; a permission prompt shows permission_required and ends with the tool's result; exit gives disconnected.
  2. Every hook in the session changes the view within 1 s (debug latency log).
  3. With the app closed, Codex runs a task with no hook errors.
  4. Orca still works: Orca's Codex status still updates, and Orca's trust entries in `config.toml` are unchanged (read-only compare).
  5. Remove, after its diff, leaves `~/.codex/hooks.json` byte-identical to the pre-install backup.
- [x] **STOP: check in with the user before M4b.**

### M4b tasks (re-checked at the M4a check-in)

**M4b Task 1: OpenCode adapter (read-only SQLite).**
- First record in Ground truth the shapes (key names and types only) of `session_v2` columns and `session_message.data` per `type`: how a tool call, a permission prompt, a child session and busy/idle look.
- Open with rusqlite read-only + URI flags (`file:…?mode=ro`, context7 first), busy timeout 200 ms, never a writing PRAGMA. Watch `opencode.db-wal` (extend `is_watched_file`). Cursors are `source_cursors` rows with the paths `<db>#session_message` (rowid) and `<db>#session_v2` (time_updated). The first run skips history.
- Mapping: a `session_v2` row is a main agent, or a subagent when `parent_id` is set (parent = that session). Title → name, agent → type, directory → workspace, model. `time_busy` newer than `time_idle` → processing, otherwise idle (observed). Tool parts → tool events by call id. Permission → permission_requested if the database records it.
- Tests use a synthetic database built in a temp dir with the same columns (the real one is never copied). Live check: OpenCode with DeepSeek.

**M4b Task 2: OpenCode plugin (optional).** Only if Task 1 finds no live permission or status signal: `~/.config/opencode/plugins/agentic-office.js` writes to the pipe as `open_code`, with the same preview, approval and remove flow as hooks. Decided with the user at M4b start.

**M4b Task 3: Gemini CLI adapter, labeled "Unverified".** Session files and hook format from Gemini CLI's docs (context7); passive parser with fixtures shaped like the docs; `Integration.verified = false` shows "Unverified (not installed here)". No hook install (cannot be tested here).

**M4b Task 4: Generic adapter.**
- `Harness::Generic` (a unit variant; `Harness` stays `Copy`); session id `<tool>:<id>`.
- The pipe accepts unified events from `agentic-office-hook generic`: kind and state checked strictly, source plugin, evidence inferred unless given. Format in `docs/api/README.md`.
- User-defined process signatures (setting `generic.signatures`, a small UI) give presence-only agents (processing, inferred) that end when the process exits.
- Tests: `generic_event_from_pipe_becomes_agent_event`, `bad_generic_event_is_dropped`, `user_signature_gives_presence_only_agent`, `presence_agent_ends_on_exit`.

**M4b Task 5: Per-harness enable/disable (spec Phase 11).**
- Setting `integration.<harness>.enabled` (default on). The pipeline skips disabled adapters and their hook messages; disabling ends that harness's live agents (inferred).
- IPC `set_integration_enabled(harness, enabled)`, sent to the monitor thread over a channel; a toggle per Integrations row.
- Tests: `disabled_harness_produces_no_events`, `disabling_ends_its_live_agents`, `enabled_state_survives_restart`, Vitest "toggle sends set_integration_enabled".

**As built (M4b, details and rulings in the ledger):** OpenCode tools also come from `session_part` (OpenCode 2.4); no persisted OpenCode cursors; the plugin is an OpenCode 2 `export default {id, setup}` that runs our relay; Gemini CLI has no hook parser; Other tools has a program-name editor on the Integrations screen and presence ends are inferred; a turned-off harness's adapter keeps running while its events are dropped. ADR-0007.

**M4b Task 6: Docs, final review, check-in.** Docs for M4b. One final review of all of M4 by a fresh reviewer, then one fix pass. Live checks: OpenCode with DeepSeek, several harnesses at once, enable/disable. **STOP: check in with the user.**

## Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)

Written on 2026-11-25 after the M4b check-in, from the outline the user approved at plan review. Stops: this task list (the user's approval); Task 0 (the user runs one interactive OpenCode turn); the end of M5 (fresh review, one fix pass, live checks with the 1 h soak, check-in). M5 writes no real harness config. Any step that would touch Codex `hooks.json` or `~/.config/opencode/plugins/` stops first with the exact diff.

Exit criteria: Agentic Office installs per user as a Windows app (NSIS). Closing the window hides it to the tray; monitoring and hooks go on and the office stops drawing. Only one instance runs. Start with Windows is optional (off by default) and starts in the tray. Notifications cover permission prompts, errors and finished turns while the window is in the background (toggles; at most 1 per agent per 10 s; never for history). There is a compact always-on-top office window. Session History has a labelled replay at 1×/4×/16×. The agents panel can group agents by workspace. The user can change an agent's color, pick a custom office layout, and set all of this on a Settings screen. Events older than the retention period are removed. Uninstalling removes our Codex hooks and OpenCode plugin (never during an update). The CSP is verified on the release build, the Phase 13 scenarios are recorded, and the 1 h soak with 30 agents passes (CPU, memory, no lost events). All tests pass.

**Shared decisions for all M5 tasks** (rulings in the ledger):
- New crates only: `tauri-plugin-single-instance`, `tauri-plugin-autostart`, `tauri-plugin-notification`, plus the `tray-icon` feature of `tauri`. The plugins are used from Rust only: no `@tauri-apps/plugin-*` npm packages and no plugin permissions in `capabilities/`. Notifications come from the backend state machine; autostart is switched by `save_settings`.
- Settings live in the `settings` table, read and written only through `src-tauri/src/settings.rs` (`AppSettings`, camelCase on the wire). Each task adds its own fields. Window-only preferences (panels, grouping) stay in `localStorage`.
- New window events: `app://visible {visible}` (hidden to the tray, or shown again) and `app://compact {compact}`.
- Replay never touches the live pipeline, the database or notifications: it runs stored events through a fresh `AgentManager`.
- Every task: tests first and seen failing; `cargo test --manifest-path src-tauri/Cargo.toml`, clippy `--all-targets -D warnings`, `npm test` and `npm run build` where touched; the matching doc in the same task; one ledger line per ruling; `graphify update .`. Context7 before Tauri 2 and plugin, rusqlite, tokio, notify or PixiJS code.
- Live checks in development use one `npm run tauri dev` that I start and stop (stopped before any `npm install`). I never kill an `agentic-office.exe` I did not start; I ask. The development app and the installed app share the identifier, so only one runs at a time.
- OpenCode stays as built in M4: read-only (`mode=ro`), opened only while `opencode.db-wal` exists, never a writing PRAGMA; tests build synthetic databases. Gemini CLI stays labelled unverified (not installed here).

**M5 review focus** (each line is pinned by the owning task's tests or live check):
1. The window's X hides it to the tray. Monitoring and hooks go on, the tray tooltip shows the live count, Quit really exits, and a second launch focuses the first instance (Task 3).
2. Startup after months away with a large `events` table: pruning runs in chunks and the window stays responsive (Task 6 `prune_deletes_more_than_one_chunk`; timed on the soak database in Task 14).
3. Notification storms: startup catch-up, restored agents or 30 agents failing at once give no flood: never for history, at most 1 per agent per 10 s (Task 7).
4. Uninstall versus update: our hooks and plugin go on uninstall only, never in an update's uninstall step, and Orca's and rtk's entries stay byte-identical (Task 12 tests, the `$UpdateMode` check in `hooks.nsh`, the sandbox uninstall).
5. A broken hand-made layout (missing area, unreachable point, unknown tile, huge map, bad JSON) is refused with a message, and the default office is shown (Task 11).

### M5 Task 0: Close M4 (no code)
- [x] `cargo test --manifest-path src-tauri/Cargo.toml` with no dev app holding `target\debug\agentic-office.exe`: 270 passed (lib 263, `hook_relay` 7), 7 ignored (2026-11-25, before this plan).
- [x] Interactive OpenCode check passed in a fresh standalone test session. The app recorded the approval request for `echo hi`, shell completion, the question's waiting state, the reply back to processing, and turn completion. See the ledger.

### M5 Task 1: History data fixes
**Files:** modify `src-tauri/src/storage/{mod.rs,repo.rs}`, `src-tauri/src/monitor/pipeline.rs` (`save_session`), `src-tauri/src/adapters/claude/{transcript.rs,mod.rs}`; docs `docs/database/schema.md`, `docs/architecture/data-flow.md`.
**Interfaces:**
- `SessionRow.starts_session: bool`, true for a main-agent `session_started`. `upsert_session` keeps `ended_at`, except: a row that ends the session sets it, and a row that starts it again at or after the stored end clears it.
- `transcript::first_timestamp(lines: &[String]) -> Option<i64>`. The Claude adapter (main and subagent files): before parsing a batch while `tctx.last_ts_ms == 0`, it sets `last_ts_ms` to `first_timestamp(&lines)`, else to `ctx.now_ms`. A file that starts with an untimed `permission-mode` or `ai-title` line then gets the time of its first real line.
- Migration 2: index `agents_session ON agents(session_key)` (History counts agents per session). Repair `started_at < 1e12` from the session's first event at or after 1e12 (else `last_event_at`). Repair `ended_at IS NULL` from the newest main `session_ended` when no newer main `session_started` exists. The stored time-0 events go with the first prune (Task 6).
- [x] Tests first:
  - `ended_at_survives_later_events`: end at 100, then a subagent event at 150 and a main tool event at 160: `ended_at` stays 100.
  - `session_started_after_the_end_clears_ended_at`: end 100, main `session_started` 200: NULL. A late main `session_started` at 90: stays 100.
  - `untimed_meta_line_first_in_file_takes_the_next_lines_time` (pipeline): a transcript that starts with `permission-mode`, then a user line at T: `mode_changed` stored at T, and the session's `started_at` is T, never 0.
  - `untimed_meta_line_alone_takes_the_read_time`: after a restart (cursor at the end, fresh transcript context), only an `ai-title` line is appended: `agent_renamed` at the read time, not 0.
  - `migration_2_repairs_zero_start_and_lost_end`: a version-1 database with one bad row of each kind is repaired; a healthy row is unchanged.
- [x] Implement; green; clippy.

### M5 Task 2: Tailer read budget
**Files:** modify `src-tauri/src/monitor/{tailer.rs,pipeline.rs,runtime.rs}`; docs `docs/architecture/data-flow.md`.
**Interfaces:**
- `READ_BUDGET_BYTES = 4 MiB`; `Tailer::with_budget(bytes)` (tests only).
- `read_new_lines` reads line by line through a `BufReader`, up to the file size seen when the call starts, and stops after the line that reaches the budget. No whole-file buffer. Each line keeps the current limit (`MAX_LINE_BYTES`, oversized lines skipped). When complete unread data remains, the path is pending.
- `Tailer::take_pending(&mut self) -> Vec<PathBuf>`. `Pipeline::read_pending(&mut self, procs: &dyn ProcessQuery, now_ms: i64)` passes the pending paths to `on_paths`. `Pipeline::set_read_budget(bytes)` (tests only). The runtime calls `read_pending` on every 100 ms flush tick, so a 44 MB transcript is read in about 11 rounds (about 1 s) instead of all at once.
- [x] Tests first:
  - `budget_splits_a_big_read_into_batches`: budget 1 KiB, 100 lines of 100 B: each call returns at most 1 KiB plus one line; `take_pending` lists the file until its end; every line once, in order.
  - `pending_is_cleared_when_the_file_is_read_to_the_end`.
  - `a_big_live_transcript_is_read_in_bounded_rounds` (pipeline, budget 4 KiB, a live session with 200 tool calls): after the startup rescan only part is stored; after the `read_pending` rounds, every tool start and end is stored exactly once.
  - The existing tailer tests stay green unchanged (partial line, truncation, BOM and CRLF, huge line, cursor resume).
- [x] Implement; green. Live: the dev app starts with this PC's live sessions, with no warnings.

### M5 Task 3: Desktop shell: one instance, tray, close to tray, start hidden, app icon
**Files:**
- `src-tauri/Cargo.toml` (`tauri` feature `tray-icon`; `tauri-plugin-single-instance`), `src-tauri/tauri.conf.json` (main window `"visible": false`); create `src-tauri/src/desktop.rs`; modify `src-tauri/src/lib.rs`, `src-tauri/src/monitor/runtime.rs` (tray tooltip on the 1 s tick, when it changed).
- `src/ipc/backend.ts` (`onWindowVisible(cb)`), `src/App.tsx` (the office draws only while the window is visible and the Office view is shown).
- Art: create `tools/pixel-art/icon.ts` (+ `icon.test.ts`); modify `tools/pixel-art/build.ts`. `npm run art` also writes `src-tauri/icons/{icon.ico,32x32.png,128x128.png,128x128@2x.png,icon.png}` from the mascot. Today these are Tauri's template logo; the other template icon files stay untouched.

**Interfaces:**
- `desktop::MAIN_WINDOW = "main"`; `show_main(app: &AppHandle)` (unminimize, show, focus, emit `app://visible {visible: true}`); `hide_main(app: &AppHandle)` (hide, emit `{visible: false}`); `build_tray(app: &tauri::App) -> tauri::Result<()>` (tray id `main`, the app icon, menu "Show Agentic Office" and "Quit"; a left click shows the window); `starts_hidden(args: &[String]) -> bool` (`--hidden`); `tooltip(views: &[AgentView]) -> String`.
- Builder: the single-instance plugin is registered first; its callback calls `show_main` unless the new process got `--hidden`. `on_window_event`: `CloseRequested` on the main window → `prevent_close` + `hide_main`. `setup`: `build_tray`, then `show_main` unless `starts_hidden`.
- Art: `appIcon(size: 16 | 24 | 32 | 48 | 64 | 128 | 256): Grid` (the mascot in agent ramp 0, centered on a transparent square, at whole-pixel scale only); `encodeIco(images: {size: number; png: Uint8Array}[]): Uint8Array` (ICO with PNG entries).
- [x] Tests first:
  - Rust `tooltip_counts_live_agents_and_prompts`: none → "Agentic Office\nNo agents live"; 3 live (1 of them permission_required) and 1 disconnected → "Agentic Office\n3 agents live, 1 needs permission".
  - Rust `hidden_flag_is_read_from_args`.
  - Vitest "ico lists 16, 24, 32, 48, 64 and 256 px PNG entries" (count 6, sizes, each blob starts with the PNG signature) and "every icon is square, on palette, with the mascot centered".
- [x] Context7: tray (`TrayIconBuilder`, menu events), single-instance (order, callback), window events. Implement; green.
- [x] Live: verified the tray icon and count, close-to-tray with continued monitoring, left-click to restore, single-instance focus, and Quit. The installed build's hidden WebView2 CPU measured 1.2% of one core.
- [x] Docs: `docs/architecture/overview.md` (desktop shell), `docs/api/README.md` (`app://visible`), `docs/guides/setup.md` (one instance; the dev app and the installed app share it).

### M5 Task 4: Compact always-on-top window
**Files:** modify `src-tauri/src/{desktop.rs,commands.rs,lib.rs}`, `src/ipc/backend.ts` (+ test), `src/App.tsx`, `src/ui/icons.tsx`; docs `docs/api/README.md`.
**Interfaces:**
- `desktop::set_compact(app: &AppHandle, compact: bool) -> tauri::Result<()>`. Compact: saves the window's position and size (managed state), sets the minimum size to 320×220 and the size to 480×320 (logical), always on top. Normal: not on top, minimum 900×600, the saved position and size. Both emit `app://compact {compact}`. Tray menu item "Compact window" (id `compact`) toggles it.
- IPC `set_compact(compact: bool)`; TS `setCompact(compact)`, `onCompact(cb)`.
- App: the compact layout is the office alone with an "Exit compact" button at the top right. The normal layout gets a "Compact window" button in the office's corner. Compact mode is not remembered across restarts.
- [x] Test first: Vitest "compact button sends set_compact". The window calls are checked live.
- [x] Implement compact mode. The ledger records that the in-app toggle restored the old window size and position, and that the tray menu entered compact mode with the window on top.
- [x] Verify that the tray menu also exits compact mode and restores the old window bounds.

### M5 Task 5: Settings screen and start with Windows
**Files:** `src-tauri/Cargo.toml` (`tauri-plugin-autostart`); create `src-tauri/src/settings.rs`; modify `src-tauri/src/{lib.rs,commands.rs}`; `src/ipc/backend.ts` (+ test); create `src/ui/SettingsView.tsx`; modify `src/ui/{NavRail.tsx,icons.tsx}`, `src/App.tsx`; docs `docs/api/README.md`, `docs/guides/setup.md`.
**Interfaces:**
- `AppSettings { autostart: bool }` (camelCase; later tasks add fields). `settings::load(db: &Db) -> AppSettings`; `settings::save(db: &Db, s: &AppSettings) -> anyhow::Result<()>` (validates; `autostart` is not stored, because the Windows registration is the truth).
- Autostart from Rust only: `tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--hidden"]))`. Off by default: nothing is registered until the user turns it on.
- IPC `get_settings() -> AppSettings` (autostart from `autolaunch().is_enabled()`); `save_settings(settings) -> AppSettings`: switches autostart first (if that fails, nothing is saved and the error is returned), saves the rest, and returns what is now in effect.
- NavRail gets "Settings". `SettingsView` section "General": "Start Agentic Office with Windows (in the tray)". Each toggle saves at once.
- [x] Tests first: Rust `settings_default_and_round_trip`; Vitest "saving settings sends save_settings with the whole object".
- [x] Context7: autostart plugin. Implement; green.
- [x] Live (dev): on → `reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run` lists our value with `--hidden`; off → gone. I leave it off and record the value's name for Task 12.

### M5 Task 6: Event retention
**Files:** modify `src-tauri/src/storage/repo.rs`, `src-tauri/src/settings.rs`, `src-tauri/src/monitor/runtime.rs`, `src-tauri/src/commands.rs`; `src/ui/SettingsView.tsx`, `src/ipc/backend.ts`; docs `docs/database/schema.md`.
**Interfaces:**
- `AppSettings.retention_days: u32`: 7, 30 or 90 (default 30), setting `history.retention_days`.
- `Db::prune(cutoff_ms: i64) -> anyhow::Result<Pruned { events: u64, sessions: u64, agents: u64 }>`. First the events older than the cutoff, in chunks of 5,000 rows (one statement each, so the window's commands never wait long). Then the sessions whose newest event is older than the cutoff and that have no live agent. Then disconnected agents last updated before it. No VACUUM: SQLite reuses the freed pages.
- Runtime: prune after the startup scan, then every hour, and log the counts. `Control::Settings(AppSettings)`, sent by `save_settings`, updates the retention and prunes at once.
- `SettingsView` section "History": "Keep activity for 7 / 30 / 90 days".
- [x] Tests first:
  - `prune_removes_old_rows_and_keeps_live_sessions`: an old event, an old ended session and an old disconnected agent are removed; a new event stays; a live agent's session stays although its events were old.
  - `prune_deletes_more_than_one_chunk`: 12,000 old events → 0 left; the count is 12,000.
  - `retention_accepts_only_7_30_90`.
- [x] Implement and verify retention. The dev app logged startup pruning, and the read-only database check confirmed no time-zero events remained.

### M5 Task 7: Notifications
**Files:** `src-tauri/Cargo.toml` (`tauri-plugin-notification`); create `src-tauri/src/notify.rs`; modify `src-tauri/src/{lib.rs,settings.rs}`, `src-tauri/src/events/model.rs` (`Harness::label`), `src-tauri/src/monitor/runtime.rs`; `src/ui/SettingsView.tsx`, `src/ipc/backend.ts`; docs `docs/architecture/data-flow.md`.
**Interfaces:**
- `AppSettings.notify_permission`, `notify_error`, `notify_completed`: on by default (settings `notify.permission`, `notify.error`, `notify.completed`).
- `notify::Notifier::on_batch(&mut self, changed: &[AgentView], removed: &[String], prefs: NotifyPrefs, now_ms: i64) -> Vec<Notice>`; `Notice { key, title, body }`; `NOTIFY_GAP_MS = 10_000`. A notice is made when an agent enters, or is first seen in, permission_required, error, or completed (main agents only, depth 0), and its view is fresh (`now − updated_at_ms` ≤ 30 s), and that kind is on, and the agent had no notice in the last 10 s. Removed keys are forgotten.
- Texts hold no command, path or prompt: "Permission needed" / "{name} · {harness label}[ · {tool}]"; "Tool failed" / the same; "Turn finished" / "{name} · {harness label}". An inferred state adds " · inferred" to the body, as the UI tags it.
- Runtime: after each UI batch, it shows the notices with the plugin (from Rust) only while the main window is hidden, minimized or not focused. Each shown notice logs its kind and agent key at info.
- `SettingsView` section "Notifications": three toggles, and the note "Shown only while Agentic Office is in the background; at most one per agent every 10 seconds."
- [x] Tests first: `permission_prompt_notifies_once_per_10s`, `history_and_restored_states_do_not_notify`, `completed_notifies_only_main_agents`, `turned_off_kinds_stay_silent`, `fresh_first_sight_in_permission_notifies`, `inferred_states_say_so`, `removed_agents_are_forgotten`.
- [x] Context7: notification plugin (desktop, Windows app id). Implement; green.
- [x] Verify notification dispatch for permission, tool failure, and turn completion in the background, suppression with the app focused, and suppression for a disabled notification kind. The ledger records successful notification calls.
- [x] Confirm that Windows displays the three notification banners on screen. The user saw all three on the installed build.

### M5 Task 8: Session History and replay
**Files:** create `src-tauri/src/history.rs`; modify `src-tauri/src/storage/repo.rs`, `src-tauri/src/{commands.rs,lib.rs}`; create `src/store/shown.ts`, `src/history/{player.ts,player.test.ts,historyRows.ts,historyRows.test.ts,HistoryView.tsx,ReplayBar.tsx}`; modify `src/store/agents.ts` (+ test), `src/ipc/backend.ts`, `src/App.tsx`, `src/ui/{NavRail.tsx,icons.tsx,AgentList.tsx,AgentDetails.tsx,ActivityFeed.tsx}`; docs `docs/api/README.md`, `docs/architecture/{overview.md,data-flow.md}`.
**Interfaces:**
- `Db::list_sessions(limit: u32, workspace: Option<&str>) -> anyhow::Result<Vec<SessionStats>>`, `SessionStats { row: SessionRow, events: u32, agents: u32 }`, newest `started_at` first.
- `Db::session_events(session_key: &str, limit: u32) -> anyhow::Result<Vec<AgentEvent>>`, in arrival order (rowid).
- `history::timeline(events: &[AgentEvent]) -> Vec<ReplayFrame>`; `ReplayFrame { t_ms, agents: Vec<AgentView>, removed: Vec<String>, events: Vec<AgentEvent> }` (camelCase). A fresh `AgentManager` applies the events in arrival order. Frame time is the largest event time so far, so it never goes back. Between events, and for 31 s after the last one, `tick` runs once per replayed second (completed → idle, error → processing, disconnected → removed). Events with the same frame time share a frame. Colors are picked fresh.
- IPC `list_sessions(workspace: Option<String>) -> SessionSummary[]` (at most 300; the row's fields plus `events`, `agents` and `live`: an agent of the session is in the live snapshot). `get_replay(session_key) -> { frames, truncated }` (the first 10,000 events).
- TS: `createAgentsStore()` in `store/agents.ts`; `useAgents` stays the live store with the same API; `useReplayAgents = createAgentsStore()`. `ShownStore` (React context, default `useAgents`) and `useShown(selector)`: AgentList, AgentDetails and ActivityFeed read through it. NavRail's live count stays on `useAgents`.
- `player.ts`: `SPEEDS = [1, 4, 16] as const`; `advance(clockMs, dtMs, speed, nextFrameMs?) -> number` (clock + dt × speed; more than 30 s of session time to the next frame jumps to 1 s before it); `dueUntil(frames, from, clockMs) -> number`.
- `historyRows(sessions, nowMs) -> HistoryRow[]` (title, else folder name; harness label; workspace folder; start; duration to the end, else to the last event; status live, ended, or "end unknown") and `workspaceOptions(sessions) -> string[]`.
- Views: History (new nav entry) lists sessions with a workspace filter and a Replay button per row. Replay opens the office with a second `OfficeView` fed by `useReplayAgents`; the live office stays mounted and paused under it. `ReplayBar`: amber "REPLAY" label, session title, the replay clock, 1×/4×/16×, pause and play, Stop (back to live). The panels and the feed show the replay through `ShownStore`.
- [x] Tests first:
  - Rust: `timeline_replays_states_in_order` (start → reading → completed, then idle 4 s later from a tick), `timeline_removes_disconnected_agents_after_30s`, `timeline_time_never_goes_back` (arrival order with an older ts), `list_sessions_newest_first_with_counts`, `list_sessions_filters_by_workspace`, `session_events_in_arrival_order_and_capped`.
  - Vitest: "speed multiplies elapsed time", "long idle gaps jump to just before the next frame", "frames up to the clock are due in order", "replay store is separate from the live store", "history rows show live, ended and unknown ends", "duration uses the end, else the last event", "workspace options are distinct and sorted".
- [x] Implement History and replay. The ledger records real session dates, two 16× replays, and a return to the live office.

### M5 Task 9: Workspaces in the agents panel
**Files:** create `src/ui/workspaces.ts` (+ test); modify `src/ui/AgentList.tsx` (and `src/ui/tree.ts` if keyboard order needs it).
**Interfaces:** `groupByWorkspace(agents: AgentView[]) -> WorkspaceGroup[]`, `WorkspaceGroup { key: string; label: string; title: string; nodes: TreeNode[] }`. Label = the workspace's last folder name (`/` or `\`); title = the full path. Agents without a workspace come last, as "No workspace". A subagent stays in its root agent's group. Groups are sorted by label. A "By workspace" toggle in the panel header (saved in `localStorage` as `panel.byWorkspace`); arrow keys walk the groups in order. History's workspace filter is Task 8.
- [x] Tests first: "agents group under their workspace folder name", "subagents stay with their root's group", "agents without a workspace come last".
- [x] Implement workspace grouping. The ledger records the workspace grouping tests and switching grouping during installed-build QA.

### M5 Task 10: Change an agent's color
**Files:** modify `src-tauri/src/agents/manager.rs`, `src-tauri/src/monitor/{pipeline.rs,runtime.rs}`, `src-tauri/src/{commands.rs,lib.rs}`; `src/ipc/backend.ts` (+ test), `src/ui/AgentDetails.tsx`; docs `docs/api/README.md`.
**Interfaces:** `AgentManager::set_color(&mut self, key: &str, color: u8) -> bool`; `Pipeline::set_color(&mut self, key: &str, color: u8)` (saved to `agents` and sent in the next batch); `Control::SetColor(String, u8)`; IPC `set_agent_color(key, color)` (color 0–15, else an error). AgentDetails shows 16 swatches (buttons with `aria-label` "Color N"; the current one is marked). The user's choice wins over uniqueness, and new agents avoid it like any color in use. It lasts for the agent's session (saved with its view).
- [x] Tests first: `set_color_changes_only_that_agent`, `chosen_color_is_saved_and_sent` (pipeline: the `agents` row and the next output), `out_of_range_color_is_refused`, Vitest "swatch sends set_agent_color".
- [x] Implement agent color changes. The ledger records the persistence and output tests and a live color change on the installed build.
- [x] Verify live that the mascot, list dot, and feed rows update together and the selected color survives an app restart.

### M5 Task 11: Custom office layouts
**Files:** create `src-tauri/src/layouts.rs`; modify `src-tauri/src/{settings.rs,commands.rs,lib.rs}`; create `src/office/layout.ts` (+ `layout.test.ts`); modify `src/office/{OfficeView.tsx,officeMap.test.ts}`, `src/App.tsx`, `src/ui/SettingsView.tsx`, `src/ipc/backend.ts`; docs `docs/guides/setup.md` (how to make a layout), `docs/api/README.md`.
**Interfaces:**
- Folder `%APPDATA%\com.agenticoffice.desktop\layouts\`. `layouts::valid_name(&str) -> bool` (`^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$`); `list(dir) -> Vec<String>` (stems of `*.tmj` files with valid names, sorted, at most 50); `read(dir, name) -> anyhow::Result<String>` (valid name, at most 2 MiB, UTF-8); `write_starter(dir) -> anyhow::Result<()>` (the built-in `office.tmj` as `example.tmj`, plus `tiles.tsj` and `tiles.png`, embedded with `include_bytes!`; existing files are never overwritten).
- `AppSettings.layout: String`: "default" or a listed name (setting `office.layout`). IPC `list_layouts()`, `read_layout(name)`, `open_layouts_folder()` (creates the folder, writes the starter files, opens it in Explorer).
- `parseLayout(text: string, tsj: unknown) -> { map: OfficeMap } | { errors: string[] }` never throws. `validateLayout(map) -> string[]`: all 10 areas; at least one interaction per area, inside its area and on a free tile; every interaction reachable from the entrance; unique points; at most 128×128 tiles; every floor, wall and furniture tile id known to the tileset. Custom maps always use the built-in tileset.
- `OfficeView` takes `map: OfficeMap` (`Scene` gets it in its constructor). App loads the chosen layout; if it fails, it shows the default office and Settings shows the errors.
- `SettingsView` section "Office layout": the choice list, "Open layouts folder", errors.
- [x] Tests first:
  - Rust: `lists_only_valid_tmj_names`, `read_refuses_bad_names_and_big_files` (`..\x`, `a/b`, `.hidden`, 2 MiB + 1 byte), `starter_files_never_overwrite`.
  - Vitest: "the built-in office passes validation" (the existing map checks move into `validateLayout`; the check for at least 4 points per area stays for the built-in map), "a layout without an area is refused", "an unreachable point is refused", "unknown tile ids are refused", "bad JSON gives errors instead of throwing".
- [x] Implement; green. Live: "Open layouts folder" writes the starter files and opens Explorer. A copy of `example.tmj` with one desk moved (edited by me in that folder, which is our own data folder) is chosen and drawn. A copy without the `lounge` area is refused with its message, and the default office stays.

### M5 Task 12: Installer, uninstall cleanup, release build
**Files:** modify `src-tauri/tauri.conf.json` (`bundle.targets: ["nsis"]`; `bundle.windows.nsis: {installMode: "currentUser", installerHooks: "windows/hooks.nsh"}`); create `src-tauri/windows/hooks.nsh`; modify `src-tauri/src/{main.rs,lib.rs}`, `src-tauri/src/integrations/installer.rs`; docs `docs/guides/deploy.md` (build, install, uninstall), `docs/guides/testing.md` (sandbox uninstall).
**Interfaces:**
- `installer::IDENTIFIER = "com.agenticoffice.desktop"`. `installer::cleanup_paths(env: impl Fn(&str) -> Option<OsString>, exe_dir: &Path) -> Option<HookPaths>`: home from `USERPROFILE`, data from `APPDATA\<id>`, local data from `LOCALAPPDATA\<id>`. `installer::remove_all(paths: &HookPaths, now_ms: i64) -> Vec<(Harness, anyhow::Result<bool>)>`: the Codex hooks and the OpenCode plugin, each removed through the existing preview → token → apply path (backup kept) when installed or partial. Not installed or unreadable: untouched.
- `agentic-office.exe --uninstall-cleanup` is handled in `main.rs` before Tauri starts. It runs `remove_all`, logs each result to the app log, and always exits 0, so it never blocks an uninstall.
- `hooks.nsh` `NSIS_HOOK_PREUNINSTALL`: only when `$UpdateMode <> 1`, `ExecWait` the cleanup, then delete our `HKCU\…\Run` value (name recorded in Task 5).
- [x] Tests first: `identifier_matches_tauri_conf`; `cleanup_paths_come_from_the_environment`; `remove_all_removes_only_our_codex_hooks_and_plugin` (temp home: the Orca/rtk fixture with our entries installed → byte-identical to the fixture again; our plugin deleted; an Orca plugin file untouched; backups written); `remove_all_leaves_foreign_and_missing_files` (a foreign file at our plugin path and no hooks file: nothing written). Plus `#[ignore]` helpers `prepare_uninstall_sandbox` and `check_uninstall_sandbox` for the live check.
- [x] Context7: Tauri NSIS config and installer hooks. Implement; green.
- [x] Live release and sandbox checks:
  1. `npm run tauri build` (release; the first run downloads Tauri's NSIS tools to `%LOCALAPPDATA%\tauri`). The release exe shows the office with its textures, live agents and feed updates: the CSP is verified on the release build.
   2. The per-user install created the app folder, Start menu shortcut and uninstall entry. The installed build started hidden, kept one instance, and logged successful notification dispatch.
  3. Sandbox uninstall, with autostart left on: `prepare_uninstall_sandbox` writes a temp `USERPROFILE`/`APPDATA`/`LOCALAPPDATA` tree with synthetic Orca and rtk hooks plus ours, and our plugin. The installed uninstaller runs silently with those three variables set to the tree. `check_uninstall_sandbox` shows our entries gone, everything else byte-identical, backups made. The `Run` value is gone. The real `~/.codex/hooks.json` and `~/.config/opencode/plugins/` are unchanged (hashes before and after). The app's data folder stays (the "delete app data" box stays off).
- [x] Verify the installed app registers autostart with the installed executable path and `--hidden`.
- [x] Confirm the app name shown on a Windows notification banner. The user saw Agentic Office on all three banners.

### M5 Task 13: Soak driver
**Files:** create `tools/soak/{soak.ts,soak.test.ts,sample.ps1,node-shim.d.ts}`; docs `docs/guides/testing.md` ("Soak test").
**Interfaces:**
- `plan({seed, sessions, subagents, minutes}) -> {atMs, payload}[]`, deterministic. `sessions` main agents (tool `soak`, sessions `s1`, `s2`, …), each keeping `subagents` subagents alive; a subagent finishes after 1–3 min and a new one replaces it. Every agent changes state every 3–10 s through valid `prompt_submitted`, `tool_started`, `tool_finished` and `turn_completed` events. Unique `id`s; names start with "SOAK"; evidence inferred; at the end every session ends.
- `node tools/soak/soak.ts --minutes 60 --sessions 6 --subagents 4` sends each payload as a v1 message (`harness: "generic"`) over `\\.\pipe\agentic-office-v1`, one connection per message as the relay does, and prints how many it sent.
- `tools/soak/sample.ps1 -Minutes 60 -Out <csv>`: every 30 s, the CPU seconds and working set of `agentic-office.exe` and of the WebView2 processes whose command line names our data folder; at the end it prints averages and growth.
- [x] Tests first: "peak live agents is sessions × (1 + subagents)" (6 × 5 = 30), "every payload has a valid kind and state", "every subagent that starts finishes", "ids are unique".
- [x] Implement the soak driver and verify the five-minute release trial. All 2,724 sent events were stored with no send failures, and the trial rows were removed afterward.

### M5 Task 14: Docs, final review, fix pass, live checks, soak, check-in
**Files:** create `docs/architecture/decisions/0008-desktop-shell-and-installer.md` and `0009-history-retention-and-replay.md` (+ index); update `docs/architecture/{overview.md,data-flow.md}`, `docs/api/README.md`, `docs/database/schema.md`, `docs/guides/{setup.md,deploy.md,testing.md}`, `docs/glossary.md` (tray, compact window, replay, retention, layout, soak), `CLAUDE.md` (structure lines for `tools/soak/` and `src/history/`), this plan (Status) and the ledger.
- [x] Full checks: `cargo test`, clippy, `npm test`, `npm run build`, `npm run art` (outputs unchanged), `graphify update .`.
- [x] Final review and fix pass recorded. The closeout review checked the earlier findings against the current tree, and the four remaining code findings have regression checks in the ledger.
- [x] Rebuild and install the release. The installer completed and all four existing harness files kept their original hashes.
- [x] Complete the release live checks. Results are recorded in the ledger and in `docs/guides/testing.md`:
  1. Desktop: tray (hide on close, show, quit), one instance, start hidden (`--hidden`), compact window, notifications (permission, error, finished; only in the background; at most 1 per agent per 10 s), Settings kept across a restart.
  2. History and the replay of a real session; the startup prune line.
  3. Phase 13 scenarios:
     - Claude Code in Orca (this session), and in a plain PowerShell (`claude -p` with a tiny prompt).
     - Codex alone (`codex exec`, a tiny task in a temp folder).
     - OpenCode with DeepSeek (a headless run in a temp folder).
     - Several harnesses at once; two sessions of one harness; one agent without subagents.
     - Two parallel subagents: two small read-only subagents from this Claude session.
     - Sessions that started before the app; rapid transitions (the soak).
     - Missing or incomplete information: a minimal generic event; Gemini CLI stays unverified.
     - Completion and exit.
     - Existing hooks preserved: Orca's and rtk's Codex entries against the newest backup, the mtimes of Orca's OpenCode plugins; Claude settings are never written.
     - Closing the app while an agent works (no hook errors); reopening (sessions recovered, no duplicate events).
     - 30 animated characters (the soak); the pixel-art check (screenshots against `references/`).
     - Standalone harness apps: none installed (NOT RUN).
  4. The sandbox uninstall (as in Task 12); real harness files unchanged.
   5. [x] The 1 h soak on the installed release build: 50 min with the window visible, then 10 min hidden in the tray, 30 agents at the peak. Pass: no crash and no error; stored soak events equal the sent count; the working set over minutes 45–50 is within +15 % of minutes 10–15 (app and WebView2 each); hidden, WebView2 uses at most 2 % of one core; CPU while visible is reported. The soak rows were deleted after the app closed.
- [x] **STOP: check in with the user** (verified, inferred and not run, kept apart). The user approved M5 on 2026-11-26.

## Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)

Approved by the user on 2026-11-26. Every ruling and result goes to the ledger (`agentic-office-progress.md`, section "Milestone 6").

Decisions from the user: Claude keeps its mascot (never redrawn or recoloured); Codex = purple terminal cloud (floats), DeepSeek = blue whale (bobs, tail), Gemini = blue and lavender sparkle (floats, pulses), every other model = Custom Agent robot in the agent's colour; each agent's own colour on its ring, name tag and in lists. Random free codename from the approved 50 for every agent (helpers too), kept for the session and across restarts, numbered repeat when all 50 are in use. Pixel icon bubbles only (talk, handoff, done, ask). 5 departments on about 24×18 tiles (Meeting room top-left, Engineering top-right, Library left-middle, Lounge bottom-left, Reception with a door bottom-right), thin glass partitions with door gaps, own floor and sign per department. Researching = web and docs only (file search counts as Reading). The harness name becomes `title`, shown only as "Working on" in details and muted in History.

My calls (approved with the plan): 4-way walking with a turn cost; new characters get front and back designs and code makes the other facings; seated pose = frame cropped above the legs and lifted (no new Claude art); last-spot memory instead of home desks; processing stays put except from Reception or Lounge to a desk; finished helpers stay, then leave; area ids kept (`conference` = Meeting room, `research` = Library, `entrance` = Reception) and validation needs only the 5 used; tiles only appended; `?` bubble = waiting while own helpers run; selected tag = codename + activity; codenames and colours in the backend with an identity memory (restart, resume, replay); walk speed 3.5 tiles/s.

### M6 Phase 1 — static art, then STOP
- [x] Task 1: Characters (palette brand ramps, `characters.ts` + 4 modules, sheet `columns`, sheets, `docs/art/characters@4x.png`; Claude's `mascot.png` byte-identical).
- [x] Task 2: Tiles, appended only (low-back chairs + front parts, sofa halves, armchair, glass, low front wall and door, reception desk, signs, runner floor, workstation with dark monitors and a screen anchor; properties `seat`, `edges`, `layer`, `screen`).
- [x] Task 3: Screens sheet and bubble tags.
- [x] Task 4: Office map (24×18, 5 departments) and staged previews (`office-preview@2x`, `seating@4x`) drawn with `src/office/depth.ts`.
- [x] **STOP: the user approves the previews.** (approved 2026-11-26)

### M6 Phase 2 — office behaviour
- [x] Task 5: Loader and paths (tile properties, `isSeat`, edges, 4-way A* with turn cost, 5 required areas, M5 map fixture still valid).
- [x] Task 6: Activities (new table, facing from the step, seats on routes, seated flag, processing and helper rules, door fade, last-spot memory, speed 3.5).
- [x] Task 7: Office view (sheets per character, `characterFor`, seated crop and lift, floating offsets, layers, screens, bubbles, name tags, zoom buttons and keys).
- [x] Task 8: Synthetic replay with all 5 characters.

### M6 Phase 3 — identity
- [x] Task 9: Codenames, `title`, identity memory (startup and replay), `pipeline.rs` sends `title`, file search → reading.
- [x] Task 10: Identity in the UI (names map, feed, "Working on", History codename + title).

### M6 Phase 4 — words
- [x] Task 11: Plain-words table in UI and Rust strings.

### M6 Phase 5 — docs, checks, live, review
- [x] Task 12: Docs (ADR-0010, style guide, glossary, overview, data flow, API, schema, setup, testing).
- [x] Task 13: Full checks (Vitest, build, art twice, cargo test, clippy, graphify).
- [x] Task 14: Live captures (demo and stress replay, zoom 1/2/4, ≥ 55 fps), one real Claude session, fresh review, fix pass, check-in.

## Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)

Every ruling and result goes to the ledger (`agentic-office-progress.md`, section "Milestone 7").

Decisions from the user: the office grows to fix "too many agents cannot get on a computer". 24×18 becomes **40×26 tiles**, one floor. Engineering goes from 16 to **40 desk seats** (5 double workstations × 4 rows). New rooms **Planning**, **Architecture**, **QA lab**, **Review** and **Break room**; a **server alcove** (racks behind glass) inside Engineering, decor only. Area ids are the five existing (`entrance`, `engineering`, `conference`, `research`, `lounge`) plus `planning`, `architecture`, `testing`, `review` and the new `break`. `REQUIRED_AREAS` stays the five, so old layouts still load; a missing room falls back (planning/architecting → conference, testing/reviewing → engineering, idle/completed → lounge). States route planning → Planning, architecting → Architecture, testing → QA lab, reviewing → Review; idle and completed split between Lounge and Break room, one stable room per agent for its session. Walking speed 3.5 → 4.5 tiles/s. 14 appended tiles: `tv`, `game_console`, `lava_lamp`, `bean_bag` (seat), `arcade`, `sign_{x,y}_{flask,magnifier,compass}`, `sign_stand_{flask,magnifier,cup}`. A new ADR-0011 records this and replaces the size and department parts of ADR-0010.

### M7 Phase 1 — engine
- [x] Task 1: Area ids and optional rooms (`planning`, `architecture`, `testing`, `review`, `break` legal; `REQUIRED_AREAS` still the five; old layouts still load).
- [x] Task 2: Activity fallbacks (a missing room falls back as decided, both in the activity table and in the controller).
- [x] Task 3: Stable rest split for idle and completed between Lounge and Break room, one room per agent for its session.
- [x] Task 4: Controller walking speed 4.5 tiles/s.
- [x] Task 5: Tests (area ids, fallbacks, rest split is stable, speed; suites green).

### M7 Phase 2 — art
- [x] Task 6: Furniture (bean bag as a seat, the three sign glyphs, the three sign stands).
- [x] Task 7: Tiles appended at the end (14: tv, game_console, lava_lamp, bean_bag, arcade, the six signs and the three sign stands; older tiles unchanged).
- [x] Task 8: The 40×26 map (room rectangles for the ten rooms, 40 desks in Engineering, server alcove behind glass, signs, door).
- [x] Task 9: Previews (`office-preview@2x`, `seating@4x`, `signs@4x`).
- [x] Task 10: Art tests (map data: ten areas, 40 desk seats, points reachable from the entrance).

### M7 Phase 3 — docs and gates
- [x] Task 11: ADR-0011 (and the ADR index).
- [x] Task 12: Docs (glossary, setup, overview, style guide).
- [x] Task 13: Plan and ledger updated with the rulings and results.
- [x] Task 14: `npm test`; `npm run build`; `npm run art` twice, identical outputs; `cargo test`; `cargo clippy --all-targets -- -D warnings`; `graphify update .`.
- [x] Task 15: Demo and stress replay at 1×, 2× and 4× at ≥ 55 fps; one real session. The ledger records the Edge renderer benchmark and the separate live Codex check in the Tauri dev app.
- [x] **STOP: check in with the user.** The user approved M7 on 2026-11-26.

Known limitation: at 100 % Windows scaling with both side panels open, the whole 40×26 office does not fit the default 1280×800 window at 1×; it fits at 200 % scaling or with the panels closed. Integer zoom 1..6 is unchanged.

## Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)

Every ruling and result goes to the ledger (`agentic-office-progress.md`, section "Milestone 9").

The user's brief: redesign the existing 40×26 office into a single-floor **Central Operations Hub** in a true isometric cutaway — rear Planning and Coordination, middle Central Operations, front Execution and Support — with a wide central corridor, a compact rectangular plan, Engineering as the largest room, every room on the corridor, and no change to pixel-art style, tile size or asset quality. Projection, camera and depth sorting must not change.

### What is already true (checked, 2026-11-26)

- The projection is already 2:1 dimetric with a fixed orthographic camera: 32×16 tiles, `x=(tx−ty)·16`, `y=(tx+ty)·8`, integer zoom 1..6, `roundPixels`, nearest-neighbour, no rotation and no vanishing point (`src/office/iso.ts:1-11`, `tools/pixel-art/iso.ts:4-18`, `src/office/OfficeView.tsx:194-199`).
- Rear walls are full height, front walls are low, rooms are bounded by 14 px half walls (`tools/pixel-art/office.ts:65-69,248-250`, ADR-0012).
- **No projection, camera, depth-sort, sprite or character change is in scope.** This milestone is a floor-plan rewrite plus one appended door tile.
- Baseline before the change: `npm test` 198/198 in 35 files, `npx tsc --noEmit` clean.

### Rulings

- **Ruling: seven visual rooms, ten area ids.** The brief names seven departments; the engine needs ten ids for state routing, saved layouts and fallbacks. Research and Planning share one open-plan room, Lounge and Break share one, and QA, Testing and Review share one. Area ids, `REQUIRED_AREAS`, fallbacks and the activity table are untouched. Cost: a shared room cannot tell its two ids apart on screen, and `areaAt` decides by rectangle order.
- **Ruling: the door moves to the front-center edge.** `doorFrame` only frames a tile's +x edge, so a front entrance needs a second door tile. **As built:** `door_x_cream` is appended by `appended()` *after* `withFacings()` has generated every earlier tile's missing facings, so it lands at **gid 245** and every one of the 244 tiles before it keeps its gid (a first attempt appended it inside `defs()`, which put it at gid 123 and shifted 125 saved gids — caught and fixed before any asset was generated). It is drawn by the same `doorFrame` with the floor axes swapped, `layer: "front"`. Cost: one more appended gid, plus four generated facings.
- **Ruling (as built): column 39 belongs to the rooms, not a public strip.** The plan reserved a one-tile public edge on the right so the old right-edge door had a point inside Reception. With the door on the front edge that strip has no purpose, so the rear and front bands extend to tx 39: Architecture is `x27-39` (13 wide) and QA & Testing is `x31-39` (`testing` 4 + `review` 5). Cost: no corridor along the right wall; the two right-hand rooms end at the map edge.
- **Ruling (as built): 118 half walls, 117 distinct tiles.** The plan's 116 count came from the right-edge strip. The corner at (10,22) carries both an x-run and a y-run piece, so it draws as an L. As built the runs and gaps are: `wallX(9, 1, 39, [3, 8, 15, 22, 31])`; `wallY(11, 1, 8, [])`; `wallY(27, 1, 8, [])`; `wallX(13, 1, 39, [2, 7, 11, 20, 29, 32, 36])`; `wallY(10, 14, 24, [17, 23])`; `wallY(31, 14, 24, [17, 23])`; `wallX(22, 10, 30, [11, 17, 23])`. The front run carries one doorway per Engineering aisle (`11, 20, 29`) plus one for each front room (`2, 7` for Lounge & Break, `32, 36` for QA & Testing).
- **Ruling: the corridor carries no landmark.** The middle band is one continuous stone run with **no interaction points and no furniture**. **As built:** the navy platform, its two consoles and its four chairs were all removed at the user's request (2026-11-26 and 2026-11-27), so the corridor reads as pure circulation. Cost: the floor has no centrepiece; the three bands are what read as the plan.
- **Ruling: 2:1 is kept, not literal 30°.** A literal 30° axis means redrawing every tile and sprite, which contradicts "preserve the existing pixel-art style, asset quality and scale". 2:1 gives 26.6°, and the brief names 2:1 first. Cost: the angle is 3.4° off the text's approximation.
- **Ruling: 48 desks, not 40.** The rear/middle/front bands cost rows, so Engineering keeps 6 double workstations × 4 desk rows = 48 seats (it needs ≥40) with aisles at `x 13,16,19,22,25,28`. Cost: the room is denser than the old 5-station layout.
- **Ruling: Reception is a 2-row strip.** Engineering needs 9 rows (one wall row + 4 desk rows + 4 chair rows); Reception gets rows 23-24 behind its own wall at row 22. Cost: a shallow lobby, and the counter must sit clear of the door lane.

### Floor plan (final)

Rows used exactly, `ty 0..25`, `tx 0..39`:

| Row(s) | Content |
|---|---|
| 0 | full-height back wall (cream, windows over the rear rooms) |
| 1-8 | rear band: Research & Planning `x1-10`, Conference `x11-26`, Architecture Lab `x27-38` |
| 9 | rear half-wall run (bounds the corridor from the rear rooms) |
| 10-12 | **main corridor, full width**, 3 clear rows; navy hub platform at `x17-22` |
| 13 | front half-wall run (bounds the corridor from the front rooms) |
| 14-21 | Engineering desk band |
| 22 | half-wall run between Engineering and Reception |
| 23-24 | Reception & Spawn strip `x10-30` |
| 25 | low front wall, `door_x_cream` at `x20` |

Front-left rooms run `rows 14-24`; front-right rooms the same. Area rectangles:

| Zone | Room | Area ids | Rect(s) `tx,ty,w,h` | Tiles |
|---|---|---|---|---|
| Rear-left | Research & Planning | `research` + `planning` | 1,1,5,8 + 6,1,5,8 | 80 |
| Rear-center | Conference Room | `conference` | 11,1,16,8 | 128 |
| Rear-right | Architecture Lab | `architecture` | 27,1,13,8 | 104 |
| Middle | corridor + hub | — (public stone) | corridor `1,10,38,3` | 114 |
| Front-left | Lounge & Break | `lounge` + `break` | 1,14,5,11 + 6,14,4,11 | 99 |
| Front-center | **Engineering** (largest) | `engineering` | 10,14,21,8 | **168** |
| Front-right | QA & Testing | `testing` + `review` | 31,14,4,11 + 35,14,5,11 | 99 |
| Frontmost | Reception & Spawn | `entrance` | 10,23,21,2 | 42 |

- Engineering is the largest functional area (168 tiles; Conference 128). Rooms are within one rectangle, no overlaps, none on row 0 / column 0 / row 25.
- **Corridor:** rows 10-12 are one continuous public stone run. **As built: no platform and no furniture at all** — the navy platform, its consoles and its chairs were all removed at the user's request, so the entire corridor is open floor that agents walk straight across.
- **Door:** `DOOR = (20,24)`, facing `ne`, first interaction point in `entrance`, `door_x_cream` at `(20,25)`.
- **Half walls: 118 pieces (117 distinct tiles)** — the corner at (10,22) carries both an x and a y piece. Per run: row 9 34 of 38 minus 5 doorways; column 11 8; column 27 8; row 13 32 of 38 minus 7; column 10 9 of 11 minus 2; column 31 9 of 11 minus 2; row 22 18 of 21 minus 3. `prompt03.test.ts` needs >100.
- **Doorways:** rear `x3, x8, x15, x22, x31`; front `x2, x7, x11, x20, x29, x32, x36`; side links `x10` at `y17, y23` and `x31` at `y17, y23`; Engineering↔Reception at `x11, x17, x23` on row 22.
- Every room touches the corridor (or Reception through Engineering). The front band is a **loop** — Engineering↔Reception↔Lounge and Engineering↔Reception↔QA — so there are no dead ends and no disconnected areas.
- **Seats per room (as built):** engineering 48, conference 10, planning 6, architecture 6, lounge 8, break 7, testing 4, review 4, entrance 9 (the door plus 8 standing spots), research 7 (3 look spots + 4 reading seats). Conference 2×2 table cluster, Library shelves on the left wall (`bookshelf_se`, `tx ≤ 1`), Lounge sofa pair and armchair groups, Break TV wall and bean bags, QA benches in a column with a second row, Review twin desks, Reception counter at `x14-15` clear of the door lane.
- Longest door→desk walk ≈ 24 tiles ≈ 5 s at 4.5 tiles/s; the test budget is 20 s.

### File changes

| File | Change |
|---|---|
| `tools/pixel-art/office.ts` | Rewrite `AREAS`, floor fill (incl. hub navy override), back-wall colours and windows, furniture, half-wall runs and gaps, front wall, `DOOR`, interactions, header comment |
| `tools/pixel-art/tiles.ts` | Append `door_x_cream` (gid 245, `layer: "front"`, swapped axes) through a new `appended()` list so no earlier gid moves |
| `tools/pixel-art/build.ts` | Move every preview agent to the new rooms; add a hub and reception view |
| `tools/pixel-art/office.test.ts` | Door on the front edge plus a door tile at `(20,25)`; new cases: three bands, rectangles do not overlap, Engineering is the largest, rows 10-12 free of body pieces outside the hub |
| `tools/pixel-art/prompt03.test.ts` | Unchanged; must still pass (>100 half walls, reachability, no boxed seats, `_se` at `tx ≤ 1`) |
| `src/office/officeMap.test.ts` | Door point `[20,24]`; keep every per-room minimum |
| `src/office/realMap.test.ts` | Must pass unchanged (30 coders, rest split, walk <20 s) |
| `docs/architecture/decisions/0013-central-operations-hub.md` | New ADR: seven rooms on ten ids, three bands, corridor, hub, front-center door, 48 desks. Supersedes the room positions of 0011; 0011 is not edited |
| `docs/architecture/decisions/README.md` | New row for 0013; 0011 annotated as partly replaced |
| `docs/art/style-guide.md`, `docs/architecture/overview.md`, `docs/glossary.md` | Department list, room positions, seat count, appended tile, projection note |
| Regenerated (do not hand-edit) | `src/assets/office/office.tmj`, `tiles.tsj`, `tiles.png`, `docs/art/office-preview@2x.png` |

### Ten agents (one writer per file)

| # | Agent | Scope | Phase |
|---|---|---|---|
| 1 | Layout core | `tools/pixel-art/office.ts` only | 1 |
| 2 | Door tile | `tools/pixel-art/tiles.ts`, `door_x_cream` | 1 (parallel; no shared file) |
| 3 | Generator tests | `tools/pixel-art/office.test.ts` | 2 |
| 4 | Preview staging | `tools/pixel-art/build.ts` | 2 |
| 5 | Map and route tests | `src/office/officeMap.test.ts`; confirm `realMap.test.ts` unchanged | 2 |
| 6 | Read-only auditor | Overlaps, reachability, gaps, facing, corridor lanes, seat counts; reports to agent 1 | gate after 1-2 |
| 7 | ADR | `0013`, decisions README | 3 |
| 8 | Docs | style guide, overview, glossary | 3 |
| 9 | Asset build | `npm run art` twice, atlas and tile-count check | 4 |
| 10 | Final verify | `npm test`, `npx tsc --noEmit`, layout validation, preview review | 5 |

- Phases run in order 1-2 → 3-5 → 6 → 7-8 → 9 → 10. No two agents write the same file.
- Agent 6 is read-only by instruction; agent 9 is the only one that writes generated assets.

### Tasks

- [ ] Task 1: Area rectangles, floor fill, hub navy override, back-wall colours and windows, front wall, `DOOR` (`office.ts`).
- [ ] Task 2: Furniture per room, half-wall runs and doorway gaps, interaction points and spots (`office.ts`).
- [ ] Task 3: Append `door_x_cream` after every existing gid; confirm the other 244 gids keep their names and order (`tiles.ts`).
- [ ] Task 4: Generator tests — door on the front edge, Engineering largest, three bands, no overlaps, corridor lanes clear (`office.test.ts`).
- [ ] Task 5: Preview staging for the new rooms plus hub and reception views (`build.ts`).
- [ ] Task 6: `officeMap.test.ts` door coordinates; `realMap.test.ts` green with no edit.
- [ ] Task 7: Read-only audit; every finding reported back and fixed by its owning agent.
- [ ] Task 8: ADR-0013 and the ADR index.
- [ ] Task 9: Docs — style guide, overview, glossary.
- [ ] Task 10: `npm run art` twice, byte-identical; atlas and tile count checked.
- [ ] Task 11: `npm test`, `npx tsc --noEmit`, `validateLayout(DEFAULT_MAP)` empty; previews checked by eye against the references.
- [ ] Task 12: Plan status and the ledger updated with rulings and results.
- [ ] **STOP: check in with the user with the new preview.**

### Accepted limits

- 2:1 gives 26.6°, not a literal 30°.
- Reception is a 2-row strip, not a deep lobby.
- With 30 idle agents, Lounge and Break partly overflow into standing spots; seat counts still pass the tests.
- `door_x_cream` must be checked by eye in the preview; the fallback is an entrance on the right edge with no new tile.
- A shared open-plan room cannot show which of its two ids an agent is in; only the activity and the seat tell.
- The 40×26 office still needs 2× zoom on a 1280×800 window at 100 % scaling; the fit-zoom limit is unchanged.

## Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27)

Every ruling and result goes to the ledger (`agentic-office-progress.md`, section "Milestone 10"). Decision record: ADR-0014.

The user's brief (`prompts/prompt-05.md`): make the isometric office consistent and faithful to the floor-plan image. Align and orient every piece. Give each department continuous walls in its own theme and give walkways their own floor. Add at least 10 new props in all four facings (40+ sprites). Keep the layout, cut dead space without filling it at random, and check the arrangement visually before it is final.

### User decisions (2026-11-27)

- Follow the floor plan's shape and keep today's seat counts.
- Walls take the room's colour and share one cream trim.
- Twelve props tied to the rooms' work, each in four facings.

### As built

- Rects: Lounge & Break, Engineering and QA & Testing on rows 13-21; Reception `x13-27`, rows 22-24, with side doors at row 23; public walkways `x1-12` and `x28-39` on rows 22-24. The rear rooms, area ids, door point, routing and seat counts are unchanged.
- Half walls: 141 pieces on 137 cells in nine runs (rows 9, 13 and 22 from x0; dividers at columns 11 and 27 from row 0; columns 10 and 31 on rows 13-21; Reception's sides at columns 13 and 28). Low walls on row 25 (x0-39) and column 39 (rows 0-25).
- Tiles: 208 appended from gid 249 (456 in all). Walls are drawn per theme as closed and `_join` pieces (`seamless()` in `tiles.ts`); back walls also have `_win`, `_edge` (pilaster) and a corner, and block their tile. New floors: `walk`, `walk_lane`, `walk_lane_mid`, `slate`, `lab`. Props: `PROMPT05_PROPS` in `tiles.ts`.
- Previews: `docs/art/assets@4x.png` and `docs/art/walls@4x.png` (new), `reception@4x.png` (now a crop of the real map), `seating@4x.png` (seamless walls), `office-preview@2x.png`, `corridor@4x.png`.

### Tasks

- [x] Task 1: Art primitives: `showsBack`, wall themes and joins, the new floors, the twelve props, the rack's back view; `assets@4x.png` and `walls@4x.png` reviewed zoomed and fixed.
- [x] Task 2: Layout (`office.ts`) per ADR-0014.
- [x] Task 3: Tests: new `prompt05.test.ts`; `office.test.ts`, `prompt03.test.ts`, `tiles.test.ts` and `officeMap.test.ts` updated; `realMap.test.ts` unedited and green.
- [x] Task 4: Visual validation: the office preview, the close-ups and 4x crops of every room, checked for orientation, alignment, spacing, balance, purpose and match with the floor plan.
- [x] **STOP: check in with the user.** Previews approved on 2026-11-27.
- [x] Task 5: ADR-0014 and the index, style guide, overview, glossary, this plan and the ledger; `graphify update .`.

## Milestone 11 — prompt-06: GUI visual hierarchy (2026-11-27)

Every ruling and result goes to the ledger (`agentic-office-progress.md`, section "Milestone 11").

The user's brief (`prompts/prompt-06.md`): give the text-heavy GUI a clear visual hierarchy, with icons, status indicators and grouped content, consistent across every page and both themes.

### User decisions (2026-11-27)

- Refine the REUI look (keep the components, Inter, light and dark). No new visual identity.
- Accent: first Claude orange, then (same day) the default REUI neutral accent; status colours stay.
- Follow-ups (same day): full-width History, Integrations and Settings; History pages of 30 rows; Light, Dark and System theme cards; drag-to-resize agents, details and activity panels (double-click resets); the side panels go compact when narrow.

### As built

- Tokens (`src/index.css`): `--brand` (the REUI primary: near-black in light, near-white in dark), `--primary` follows it; `--surface-raised` for floating toolbars; `--color-working` (violet) for thinking states; the dark page lifts from black to `oklch(0.145 0 0)`.
- Shared: `stateTone` (`src/ui/labels.ts`), `STATE_ICONS` (`src/ui/icons.tsx`), `StateBadge` and `EvidenceMark`, `src/ui/Page.tsx` (`PageHeader`, `SectionCard`, `SettingRow`, `AgentAvatar`, `StatusDot`), `src/components/ui/switch.tsx`.
- Sidebar, agent list, agent details, activity feed, zoom and replay toolbars, Settings, Integrations and History restyled; behaviour, IPC and keyboard handling unchanged.
- `src/ui/ResizeHandle.tsx`: `ResizeHandle` and `usePanelSize` (sizes in localStorage `panel.agents.width`, `panel.details.width`, `panel.feed.height`); `pageOf` and `PAGE_SIZE` in `src/history/historyRows.ts`; theme `light | dark | system` in localStorage `appearance.theme`.

### Tasks

- [x] Task 1: Tokens and shared pieces.
- [x] Task 2: Sidebar, agent list, agent details, activity feed, office toolbars.
- [x] Task 3: Settings, Integrations, History.
- [x] Task 4: Tests, build, design detector, browser check in both themes at 1440×900 and 900×600.
- [x] Task 5: Setup guide, glossary, this plan and the ledger; `graphify update .`.

## Milestone 18 — prompt-17: title screen (2026-12-01)

The user's brief (`prompts/prompt-17.md`): a full-window title screen at launch with the animated Agentopia logo, a START button, the theme's background and particles, and a Settings section to change them.

- [x] W1: the screen and the START button canvas (`src/ui/TitleScreen.tsx`, `src/ui/logo/buttonCore.ts`).
- [x] W2: engine options for particle speed, wind, layer, burst size, click bursts, hidden effects and vertical offset (`src/ui/logo/logoCore.ts`).
- [x] W3: the preferences store and the Settings section (`src/store/titleScreen.ts`, `src/ui/SettingsView.tsx`).
- [x] W4: App wiring, ADR-0027 and docs.
- Ruling (user): the title screen shows once per launch when the window starts visible and not compact; not on a `--hidden` start, not on a tray restore. Settings → Title Screen has Preview title screen.
- Ruling: the options are one JSON value in localStorage `appearance.titleScreen`; no Rust, IPC or database change. The screen uses the current logo theme, not a second picker.
- Ruling: under reduced motion the gradient stays and bounce, shine, particles and click bursts are off; Settings cannot override the system setting.
- Checks: `npx tsc --noEmit -p .`, `npm test`, `npm run build`.

## Review Focus

1. Orca (or a harness) rewrites `hooks.json` and drops our hook entries. Expected: status shows Partial or Not installed, and Repair re-adds only ours at the end of their lists, with Orca's and rtk's entries byte-identical and at their positions (so Codex keeps them trusted). Pinned by M4a `status_detects_removed_entries`, `orca_entries_untouched_byte_for_byte` and `install_is_idempotent`.
2. A transcript has a half-written last line, is truncated or rotated, or has one huge line (a multi-MB tool result). Expected: no lost or duplicated events and no memory spike. Pinned by the Task 7 tailer tests, including `huge_line_is_handled`. (Open item: the first read of a large unread file is still a memory spike.)
3. The same session is seen twice (Orca junction plus `~/.claude`, hook plus rollout, recovery plus live tail). Expected: exactly one agent and one event per action. Pinned by `config_dirs_dedupe_same_canonical_path`, `duplicate_dedupe_key_is_rejected`, `restart_does_not_duplicate_events`, and M4a `hook_and_rollout_tool_events_collapse` and `hook_for_unknown_session_starts_it_observed_and_reads_its_rollout`.
4. A PID is reused, or `sessions/<pid>.json` is stale after a crash. Expected: no ghost agent. Pinned by `alive_rejects_reused_pid` and `stale_session_file_with_dead_pid_is_ignored`.
5. The app is closed or crashes while agents work. Expected: harnesses are unaffected (the relay exits 0 at once and prints nothing), and on reopen the catch-up events do not flood the feed or notifications. Pinned by M4a `no_server_exits_zero_under_300ms`, `open_stdin_is_cut_by_the_watchdog`, M4a live check 3, and M1 Task 9 `catch_up_events_not_emitted_to_feed`.

## Verification

- Every task: `cargo test --manifest-path src-tauri/Cargo.toml` (no workspace; it also builds the hook relay for its integration tests), `npm test`, `npm run build` (tsc + vite).
- Every milestone:
  - Run `npm run tauri dev` with the milestone's live checks against real sessions (Orca, PowerShell, Windows Terminal).
  - Run `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`.
  - Run `graphify update .`.
  - Write a check-in report that separates verified results from inferred or unverified ones.
- Visual (M3+): screenshots of the Vite dev page through the Playwright MCP or Claude in Chrome. This needs a browser (`npx playwright install chrome`), and I will ask before installing it.
- Cannot be verified on this PC: Gemini CLI, DeepSeek harness, Command Code (not installed).

## Risks

- The harness formats are undocumented and change between versions; Claude 2.1.330 already writes many new entry types and runs subagents in the background. M1 showed this: the meta.json timing was first misread. Mitigation: tolerant parsers, unknown entries ignored, local smoke tests after each Claude Code update, and checking real files before each ruling.
- Orca may regenerate its settings files. Mitigation: status checks plus repair.
- Art quality depends on the references. Mitigation: the style sample check early in M3.
- M3 is the largest milestone and may be split into M3a (engine) and M3b (art) at the check-in.

## Prompt-20: logo kit scenes, room plates and stingers

- Scope: bring the newest logo kit into the app (65 themes in Classic and Agentopia Office groups, scenes and matched scenes, 65 stingers, 11 new particle types, 4-tuple button styles) and rebuild the hq, library and lounge themes with the repo's real office art.
- Shared interface: W1 vendors `src/ui/logo/kit/` with its `.d.ts` and one app patch, then re-exports `THEME_GROUPS`, `paintScene`, `paintSceneMatched`, `sceneRamp` from `logoCore.ts`; W2 adds `src/sandbox/pictureImage.ts`, `src/ui/logo/roomPlates.ts` (`loadRoomPlates`, `whenRoomPlates`) and the three `src/assets/office/scenes/*.tmj` rooms; W3 adds `src/ui/logo/stingers.ts` (`playThemeStinger`, `cancelThemeStinger`, `loadStingerSprites`), the real-asset draws and the START flow; W4 adds persistence, the Background/Settings/Title UI and docs.
- Rulings R1-R14 (see `.claude/plan/agentic-office-progress.md`): room contents; room scale `s = H >= 200 ? 2 : 1` on 10×10 rooms; native-size stinger content; pending-pick helper; the `summer`/`desert` artifact defect; the 50-track audio scope; W1/W2/W3/W4 ownership; one atlas decode; and the eraser rasterized with `react-dom/client`.
- Saved format: `backgroundVariant` (`scene`, `matched`, `gradient`; default gradient) on an Agentopia background, read leniently; `FORMAT_VERSION` stays 1. The title screen's `backdrop` option (default scene) lives in `appearance.titleScreen`.

## Prompt-22: trailer enhancement and Office Builder showcase (planned 2026-12-05)

- Spec: `prompts/prompt-22.md`. Run: one Claude session, inline, auto mode. Orca orchestration only when Claude's 5-hour usage reaches 85% (user rule); a background check watches `orca account list --json`.
- Gates (from the spec): the user approves the 10 offices before any trailer scene uses them; the user approves the pre-render review before the final renders.
- Office Builder is the app's My Office builder (`src/sandbox/`). Native format: the `.tmj` that `toTmj(officeToDoc(office))` writes (`src/sandbox/format.ts`, ADR-0017); the live office accepts it through `parseLayout`.

### Work packages

1. Review (Phase 1): `trailer/storyboard/review-22.md` lists default-office reuse, dead scenes, placeholders, animation and noclip faults, sub-agent gaps, builder tools and how the app can be driven and recorded.
2. Offices (Phase 2, gate): `tools/trailer-offices/offices.test.ts` builds 10 offices with the app's own code (`newOffice`, `grid.check`, `officeToDoc`, `toTmj`), checks each one (every asset passes `check`, `parseLayout` accepts it, required rooms, every seat reachable from Reception) and keeps the files in `trailer/offices/` as file snapshots (`-u` rewrites them). Screenshots: the app's UI (Vite) in Playwright Chromium at 1920×1080 with an IPC stub outside the repo that serves the office, and `VITE_OFFICE_REPLAY` agents (leads and robot sub-agents). `trailer/offices/README.md`: one line per office.
3. Music and beat map: main = first 147.000 s, an end accent found by analysis, a synthetic reverb tail and fade that end at 147.000 s, no offset; re-run the analysis into `data/beatmap.main.json` (4,410 frames) and the hit lists. Frames = `round(seconds × 30)`.
4. Camera: one frame-driven camera (keyframes on cues, eased position and zoom, integer zoom at rest, whole-pixel snap, overshoot only on punch-ins, shake as a separate layer); screen text stays outside the camera.
5. Characters and stingers: one roster grid (same card size and sprite scale), lead agents and robot sub-agents, beat-synced reveals and P1 cursor, "YOUR AGENT IS READY" and "FEATURING OFFICE BUILDER" stingers, pixel VFX.
6. Animation and noclip: walk paths from the map's blocked cells and edges, the app's frame timing and facings, depth by `mascotDepth`; tests per scene path.
7. Theme showcase: scenes 05 and 06 become one run of 65 complete title screens with eased acceleration, ending on the grid hit.
8. End card: "YOUR AI AGENTS OFFICE" under the title; no placeholder text; download and release lines only with real details from the user.
9. After the offices gate: builder footage (Playwright-driven app at 1920×1080, real clicks, the app's own cursor art drawn at the pointer), offices in scenes 02/03b/04/07/07b, storyboard and stills, hit map, beat-marker preview. Then the pre-render review (gate).
10. After that gate: the 60 s and 15 s cuts, final renders, `npm run verify`.

### Timeline (to confirm against the new map)

Cold open f0–293; Offices Come Alive f293–902; AI model selection f902–1456; "YOUR AGENT IS READY" at the break; Agents at Work f1512 to bar 34; Office Builder from bar 34 to the drop lead-in (longest section; Part B montage in the rebuild); theme showcase from the lead-in to the grid hit f3617; taglines on f3727/3741/3768; recap; end card on the end accent until f4410.

## Milestone 19 — prompt-26: Integrations page (planned 2026-12-07)

The user's brief (`prompts/prompt-26.md`) calls for **CLI-Based Harnesses** and **Desktop Applications**, copyable commands for terminal tools, official download links for desktop apps, and help finding existing installs. Rulings and results go in the [progress ledger](agentic-office-progress.md#milestone-19-prompt-26-integrations-page-planned-2026-12-07). Proposed decision record: [ADR-0030](../../docs/architecture/decisions/0030-integrations-copy-and-download.md).

**Architecture.** Rust supplies typed Windows detection evidence and read-only installation information. React renders the two sections and the actions available for each row. The existing desktop-download IPC opens a browser using a catalog ID.

### Global Constraints

- Agentopia never runs a harness installation command or opens a terminal to install a harness. CLI and TUI rows only offer Copy for approved command text. A desktop row's installation action only opens its official download page.
- Keep the existing 18 product and harness identities, mappings from products to harnesses, and monitoring, Follow, processes, live agents, last event, found paths, live-update and plugin behavior. Existing hook setup and repair remain available. Keep detection evidence Windows-specific and keep monitoring independent of the installation badge.
- Publish exact vendor text for documented Windows and macOS methods with explicit shell or platform labels. Use the project's own maintainer as the authority for a community integration and identify it as community. An unsupported or unverified platform gets guidance without an installation action.
- The backend selects the desktop URL from static HTTPS entries. The UI sends a product ID and, for a macOS reference download, the fixed platform enum. Keep the ID-only Windows call compatible. Reject unknown IDs, CLI/TUI IDs and absent platform entries without launching a process.
- Build fixtures without using live harness data. The implementation tasks start after the coordinator reviews this plan. Do not release the intermediate Rust contract before the updated UI and documentation are ready.

### Planning rulings

1. **Gemini CLI stays with no public Copy action.** Keep its detection and monitoring for eligible users and link Google’s setup documentation. The npm package is public, but account access changed for the free tier and personal subscriptions. [Gemini CLI installation](https://geminicli.com/docs/get-started/installation/) · [Google’s transition notice](https://github.com/google-gemini/gemini-cli/discussions/27274)
2. **Show verified macOS options in a collapsed “On a Mac” disclosure on applicable Windows rows.** This covers the in-page Windows and macOS requirement while keeping Mac reference commands, download links and locator steps separate from local Windows evidence. Use “Agentopia runs on Windows and cannot detect macOS installs. These are reference instructions for your Mac.”
3. **Keep Other tools within CLI-Based Harnesses after the named tools.** Its existing monitoring card and Programs editor manage custom terminal programs and carry no product type, install status or install action. Exclude the card from the 11 named CLI/TUI items.
4. **Delete both install IPC commands and their UI buttons.** Removing the Rust registration, spawn helpers and TypeScript wrappers takes away the execution path. The hook and plugin controls use separate IPC.
5. **A detected harness hides its install commands.** A config-only card keeps Follow, stats and details, and offers locator help and a supported Copy option because its executable is still unconfirmed.
6. **Show Download only without confirmed desktop installation evidence.** Files found only and running-only states still get locator guidance and a verified Download where available. A running process stays visible in its own field.

### Task 1: Per-OS contract, detection evidence and installer command removal

**Goal.** Land the Rust contract and remove harness installation execution. **Depends on** plan approval.

**Files:** `src-tauri/src/integrations.rs`, `src-tauri/src/integrations/install.rs`, `src-tauri/src/integrations/catalog.rs`, `src-tauri/src/monitor/runtime.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`. Rust tests live in their owning modules.

**Interfaces and work:**

- [ ] Share the display-only install types in `integrations/install.rs`. Keep `ProductKind` and reuse it on named harness rows. The wire fields shared by named harnesses and products are `status: "detected" | "files_found_only" | "not_detected"`, `evidence: { path, kind: "program" | "config" | "data" | "package" | "appx" }[]`, `lookedIn: string[]`, `commands: { os: "windows" | "macos", shell: "powershell" | "cmd" | "terminal", command, needs, sourceUrl }[]`, and `guideUrl: string | null`. Derive `lookedIn` from the existing lookup inputs for the row, including applicable PATH, known locations and package registration checks. Keep `program` and the existing `found` path list for compatibility. On Other tools, `kind` and `status` are null, `found` remains the signature names, and the evidence and action lists are empty. Each desktop row also carries `downloads: { os, url, requirements }[]`. Add a short verified note only for entries that need an access, community, launch-only or platform explanation.
- [ ] Tag each path at its existing detection site. An executable, usable package or registered AppX family gives **Detected**. Config and residual data alone give **Files found only**. A process alone leaves **Not detected** and retains the running count. Keep current lookup order and add the documented Codex standalone directory only to the Codex executable lookup. Retain the Gemini-specific session-directory check and the distinction between packaged and CLI Claude executables. [Codex Windows deployment guide](https://learn.chatgpt.com/docs/enterprise/windows-deployment)
- [ ] Remove `install_harness`, `install_product`, the PowerShell spawn path and install-only npm probing. Keep `open_product_download` and its system-browser launch. Resolve the optional Windows/macOS argument against the static catalog, with Windows as the default. Use the existing `sysinfo` Windows build value for the Hermes Windows 11 22H2 floor and omit the Windows action if the build is older or unknown. Use the same lookup guard in status and direct IPC. macOS links are reference destinations with visible architecture requirements and are never selected as a result of Windows detection. [Hermes platform support](https://hermes-agent.nousresearch.com/docs/getting-started/platform-support)
- [ ] The structural pass removes old action strings from the execution contract. Leave data slots empty pending Task 2 where necessary. Do not duplicate old presets into the new table.

**Tests and acceptance:** Tests 4–7 cover the Codex off-PATH launcher, typed evidence, status precedence and the static ID/platform browser path. `cargo test --manifest-path src-tauri/Cargo.toml --lib` must pass. A source search must find no installer registration or install-only spawn helper.

### Task 2: Populate the verified catalog

**Goal.** Enter current catalog values into the new shape, omitting unresolved values. **Depends on** Task 1. Tasks 1 and 2 share Rust files and run in order.

**Files:** `src-tauri/src/integrations/install.rs` and `src-tauri/src/integrations/catalog.rs`, including the per-platform and exact-value tests.

- [ ] Copy each approved source entry below character-for-character. Use one command per supported OS unless the source explicitly requires multiple steps. Windows npm and npx instructions use **Command Prompt** to run the literal vendor command without a PowerShell shim rewrite. macOS **Terminal** examples retain the vendor's explicit interpreter where one is part of the command. Label dependencies separately from the copied text and keep Copy usable even when a prerequisite is absent locally.
- [ ] For OpenCode on Windows, show setup guidance linking to the vendor's documented standalone CLI route. Keep its action as guidance without a Copy command or a desktop Download button. For DeepSeek Harness CLI, label the official `npx` text “Run with Node.js” and explain that it may leave no permanent command on PATH. For DeepSeek TUI, use the community maintainer's copyable commands for both Windows and macOS, with the documented Node.js 24.9+ and pnpm 10+ prerequisites. For Gemini CLI, link Google's instructions for eligible users without a public Copy action, using the repository status and eligibility section as the guide link.
- [ ] Prefer vendor download pages or a vendor-linked Store listing. Use DeepSeek's public Harness download page for the Windows x64 and Apple Silicon options. The live Intel DMG mentioned in the report has no confirmed current public download listing, so exclude Intel from this deliverable. Use the current Hermes Store route for Windows and list the Apple Silicon requirement with the Mac download guidance.

**Terminal catalog decisions.** Source evidence from `ctx_7319707a3fd3` and `ctx_a78ffd8d35a1`, 2026-12-07. A dash means an action slot is empty.

| Integration | Windows | macOS | Source |
|---|---|---|---|
| Claude Code | PowerShell: `irm https://claude.ai/install.ps1 \| iex` | Terminal: `curl -fsSL https://claude.ai/install.sh \| bash` | [Claude Code setup](https://code.claude.com/docs/en/setup) |
| Codex | PowerShell: `powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 \| iex"` | Terminal: `curl -fsSL https://chatgpt.com/codex/install.sh \| sh` | [OpenAI Codex README](https://github.com/openai/codex) |
| OpenCode | —. Refer to the standalone CLI section. | Terminal: `curl -fsSL https://opencode.ai/v2/install \| bash` | [OpenCode docs](https://opencode.ai/docs/) |
| Gemini CLI | —. Eligible accounts use Google’s setup documentation. | —. Same guidance. | [Gemini CLI status and eligibility](https://github.com/google-gemini/gemini-cli#gemini-cli) · [Gemini CLI installation](https://geminicli.com/docs/get-started/installation/) |
| Antigravity CLI | PowerShell: `irm https://antigravity.google/cli/install.ps1 \| iex` | Terminal: `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | [Antigravity quickstart](https://antigravity.google/docs/getting-started/) |
| DeepSeek Harness CLI | Command Prompt: `npx @deepseek-ai/dsh web`, Node.js required, launch only | Terminal: same vendor quickstart and Node.js prerequisite, launch only | [DeepSeek Harness README](https://github.com/deepseek-ai/deepseek-harness) |
| DeepSeek TUI (dsh-tui) | Command Prompt: `npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui`, with maintainers’ Node.js 24.9+ and pnpm 10+ prerequisites | Terminal: same global command and prerequisites | [dsh-tui getting started](https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/getting-started.en.md) |
| Command Code | Command Prompt: `npm i -g command-code@latest`, Node.js 22+ | Terminal: same command and prerequisite | [Command Code quickstart](https://commandcode.ai/docs/quickstart) |
| Pi | PowerShell: `powershell -c "irm https://pi.dev/install.ps1 \| iex"` | Terminal: `curl -fsSL https://pi.dev/install.sh \| sh` | [Pi setup](https://pi.dev) |
| OMP | PowerShell: `irm https://omp.sh/install.ps1 \| iex` | Terminal: `curl -fsSL https://omp.sh/install \| sh` | [OMP install](https://omp.sh/docs/install) |
| Hermes Agent | PowerShell: `iex (irm https://hermes-agent.nousresearch.com/install.ps1)` | Terminal: `curl -fsSL https://hermes-agent.nousresearch.com/install.sh \| bash` | [Hermes installation](https://hermes-agent.nousresearch.com/docs/getting-started/installation) |

**Desktop catalog decisions.**

| Integration | Windows Download | macOS reference Download |
|---|---|---|
| Antigravity | [Google Antigravity download](https://antigravity.google/download/) | [Google Antigravity download](https://antigravity.google/download/) |
| Claude Desktop | [Claude download](https://claude.com/download) | [Claude download](https://claude.com/download) |
| ChatGPT Desktop | [ChatGPT in the Microsoft Store](https://apps.microsoft.com/detail/9plm9xgg6vks) | [ChatGPT download](https://chatgpt.com/download/) |
| OpenCode Desktop | [OpenCode Desktop](https://opencode.ai/product) | [OpenCode Desktop](https://opencode.ai/product) |
| DeepSeek Harness Desktop | Windows x64, [DeepSeek Harness download](https://deepseek.com/harness/) | Apple Silicon, [DeepSeek Harness download](https://deepseek.com/harness/) |
| Command Code Desktop | [Command Code Desktop docs and downloads](https://commandcode.ai/docs/desktop) | [Command Code Desktop docs and downloads](https://commandcode.ai/docs/desktop) |
| Hermes Desktop | Windows 11 22H2+, [Hermes in the Microsoft Store](https://apps.microsoft.com/detail/9PMXK8CZC7KR) | macOS 13+, Apple Silicon, [Hermes desktop download](https://hermes-agent.nousresearch.com/#downloads) · [platform support](https://hermes-agent.nousresearch.com/docs/getting-started/platform-support) |

**Tests and acceptance:** Tests 1–3 and 17 cover every stable ID, exact commands and URLs, empty action slots, and vendor evidence. `cargo test --manifest-path src-tauri/Cargo.toml --lib` must pass. Before implementation signs off, reopen each source and check final URL, provider and platform support without executing installers. For vendor material that changed since exploration, record the replacement evidence or omit the affected action.

### Task 3: Integrations sections, actions and guidance

**Goal.** Use the new status contract in the page and keep existing monitoring controls accessible in every state they support. **Depends on** Tasks 1 and 2. Can run in parallel with Task 4.

**Files:** `src/ipc/backend.ts`, `src/ipc/backend.test.ts`, `src/ui/Integrations.tsx`, `src/ui/integrationRows.ts`, `src/ui/integrationRows.test.ts`, `src/ui/integrations/IntegrationCard.tsx`, `src/ui/integrations/MissingCard.tsx`, `src/ui/integrations/InstallBlock.tsx`, `src/ui/integrations/ProductCatalog.tsx`, `src/ui/integrations/pieces.tsx`, `src/ui/integrations/productRows.ts`, `src/ui/integrations/productRows.test.ts`. Create `src/ui/integrations/Integrations.test.ts` for markup.

- [ ] Mirror Task 1 types in `backend.ts` and delete both install wrappers. Partition named harness cards and catalog rows with the existing row models. The top-level headings are **CLI-Based Harnesses** and **Desktop Applications**. Keep CLI, TUI and Desktop labels, stable order within each group and the existing responsive card/list styling. Place Other tools after the named terminal entries. Keep Follow status separate from installation status, retain the full monitoring card for config-only harnesses, and preserve the existing conditions for enabling hook and plugin controls.
- [ ] Reuse `InstallBlock` for both kinds of terminal rows. Keep the Windows Copy option visible on an eligible undetected row. Copy the literal string with the existing clipboard behavior and announce success or failure. Wrap long commands and label each OS/shell block. Keep Mac reference options behind the disclosure and local locator help within Details. The Download control is desktop-only and sends the product ID and selected reference platform. Give evidence labels and actions readable names, keyboard focus and enough space at narrow widths.
- [ ] Expose locator help in the expanded details of every undetected or files-only row. For CLI use its specific executable or alias in the Windows PowerShell command lookup and point to verified default folders or vendor instructions when applicable. Name the locations Agentopia actually checks as search locations. For an off-PATH executable, explain that adding its directory to user PATH requires restarting Agentopia. On Mac, tell users to find the named CLI in Terminal and use documented folders where verified. Desktop rows point to Installed apps, the Start menu or Task Manager for a running app, and Finder → Applications in the Mac reference area. For Store installations use Installed apps. Keep executable, package and config/data evidence visibly separate. Never publish guessed default folders. Preserve product exceptions from the detection report, including Codex’s standalone path, OpenCode’s portable ZIP, the Gemini-specific data scope, the Antigravity `agy` alias, DSH’s on-demand launch, Command Code’s native Windows alias `cmdc`, Pi/OMP’s separate roots, Hermes’ platform floor, and desktop app versus CLI identity.

**Tests and acceptance:** Tests 8–15 cover grouping, actions, rendered controls, clipboard and IPC behavior, OS labels, guidance and existing Follow/hook/status behavior. Run `npx vitest run src/ui/integrations src/ui/integrationRows.test.ts src/ipc/backend.test.ts` and `npm run build`. Use `renderToStaticMarkup` in the existing `.test.ts` pattern. Use mocks or the live smoke where a click needs runtime evidence.

### Task 4: Documentation and decision index

**Goal.** Bring active project documentation into agreement with prompt-26 and ADR-0030. **Depends on** Tasks 1 and 2. Can run in parallel with Task 3.

**Files:** `README.md`, `docs/api/README.md`, `docs/architecture/overview.md`, `docs/architecture/data-flow.md`, `docs/architecture/decisions/README.md`, `docs/architecture/decisions/0030-integrations-copy-and-download.md`, `docs/guides/setup.md`, `docs/guides/testing.md`, `docs/glossary.md`.

- [ ] After plan approval, update the ADR status and index, recording that ADR-0030 replaces only ADR-0019's installer action. Update the IPC, network, discovery, first-run and testing docs. Cross-reference the verified Windows/macOS source table. Keep the historic ADR file intact.
- [ ] Run `git diff --check -- README.md docs/api/README.md docs/architecture/overview.md docs/architecture/data-flow.md docs/architecture/decisions/README.md docs/architecture/decisions/0030-integrations-copy-and-download.md docs/guides/setup.md docs/guides/testing.md docs/glossary.md`. Search the touched docs for obsolete installer IPC or action claims. Old test instructions must be explicitly marked as historical or replaced.

**Acceptance:** The docs match the merged contract and screen behavior. Each caveat or unsupported platform is traceable to the same implementation evidence as its row.

### Acceptance and final gates

| Criterion in prompt-26 | Proof from the detection worker’s numbered test plan |
|---|---|
| AC1. Dedicated sections | **1** catalog kinds and stable IDs, **8** correct section membership (11 CLI/TUI, 7 desktop, Other tools outside the count), **10** exact rendered headings, **16** Windows smoke |
| AC2. Copy for undetected CLI/TUI | **2** exact text, **7** installer IPC absent, **9** state/action matrix and exceptions, **10** Copy markup and no Install control, **11** clipboard text and feedback, **15** IPC contract, **16** live clipboard |
| AC3. Official Download for undetected desktop | **1** download entries, **7** desktop-only ID lookup, **9** Download eligibility, **10** rendered control, **11** ID/OS dispatch, **15** IPC contract, **16** browser handoff |
| AC4. Appropriate Windows and macOS instructions | **2** exact commands, **3** unsupported/action gaps, **12** Windows section and explicit Mac reference, **16** display smoke, **17** source review |
| AC5. Find an existing install | **4** Codex off-PATH fixture, **5** typed evidence, **6** status matrix, **9** files-only and running-only behavior, **13** per-product locator guidance, **14** preserve existing details, **16** live/synthetic checks |
| AC6. Official source verification | **1** source per shipped action, **2** literal catalog assertions, **3** OS limits, **17** reopen source and check destination for every row |
| AC7. Consistent layout and status | **5** evidence labels, **6** status precedence, **8** sections/counts, **10** markup, **14** Follow and live data regression, **16** responsive and keyboard checks |

- [ ] Run the 12 minimum automated checks **1–3 and 5–13**, plus focused checks **4, 14, 15**, the Windows smoke **16** and source review **17**. Adapt checks 9 and 12 from exploration to the rulings above: running-only still has undetected guidance, and verified Mac options live inside the disclosure.
- [ ] After Tasks 3 and 4, review the complete diff against AC1–AC7 before testing. Run `npm test` (51 s), `npm run build` (22 s), `cargo test --manifest-path src-tauri/Cargo.toml` (2 m 12 s) and `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` (59 s). These are Phase 1 baseline timings, about 4.5 min serial on a warm checkout. Record actual implementation results in the ledger.
- [ ] Run `npm run tauri dev` on Windows and cover missing, files-only, detected and running-only states using live evidence where available and synthetic fixtures for the rest. Compare pasted text with the catalog without running it. Confirm Download opens the expected browser page and no installer window. Exercise Follow, existing live/plugin status, keyboard focus, long paths, both themes and 900×600 / 1440×900 at common display scales. Verify no write to harness data from Copy or Download. Record which checks used fixtures and which ran live.
- [ ] Run `graphify update .` after source changes, then report verified results and open gaps to the coordinator.
