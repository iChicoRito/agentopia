# Graph Report - Agentic Office  (2026-11-30)

## Corpus Check
- 339 files · ~621,878 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 22 file(s) not represented in the graph (top: .jsonl 8, (none) 4, .tmj 3)

## Summary
- 4007 nodes · 11028 edges · 188 communities (152 shown, 36 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 697 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fd6dbbfd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- officeTiles
- AgentDetails.tsx
- pipeline.rs
- manager.rs
- office.ts
- NNNN. [DECISION TITLE]
- OfficePicker.tsx
- Skills and plugins
- SourceCtx
- Fill-in prompt (agents-md-kit)
- AGENTS.md
- check-work.md
- git.md
- graphify.md
- keep-it-simple.md
- plain-language.md
- plan-before-bigger-tasks.md
- 0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first
- generic/mod.rs
- opencode/mod.rs
- pixel-art/build.ts
- runtime.rs
- Objective: Pixel-art redesign of the Agentic Office desktop GUI
- dependencies
- rollout.rs
- **Tasks**
- layout.ts
- opencode/tests.rs
- AgentState
- docs/README.md
- office/tiled.ts
- tests.rs
- compilerOptions
- tauri.conf.json
- EventKind
- rooms.ts
- transcript.rs
- install.rs
- Decision
- pixel-art/palette.ts
- compilerOptions
- default.json
- gemini/mod.rs
- Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)
- gemini/tests.rs
- react
- agentic-office
- store.ts
- AgentList.tsx
- node-shim.d.ts
- default.test.ts
- Db
- hooks_json.rs
- furniture.ts
- catalog.ts
- integrations.rs
- OfficeFiles.tsx
- backgrounds.ts
- sprites.ts
- generic/tests.rs
- agent.ts
- Decision
- pipe_server.rs
- export-library.py
- watcher.rs
- session_file.rs
- opencode_target
- commands.rs
- classify.rs
- AgentView
- codex/mod.rs
- hook.rs
- StartScreen.tsx
- Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)
- agent.ts
- App.tsx
- parseLayout
- desktop.rs
- SandboxState
- characterFor
- office.test.ts
- **Tasks**
- **Tasks**
- Progress ledger — plan: .claude/plan/agentic-office-plan.md
- Decision
- scene.ts
- **Objective: Redesign the Default Isometric Office**
- layouts.rs
- Tasks
- db.rs
- parse_line
- OfficeView.tsx
- prompt03.test.ts
- default.ts
- settings.rs
- notify.rs
- collection-models.ts
- NewOfficeDialog.tsx
- HistoryView.tsx
- Decision
- Socket
- opencode-plugin.js
- AppHandle
- AssetPanel.tsx
- Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24
- **Objective: Improve the Overall GUI Design and Visual Hierarchy**
- HookState
- Decision
- tiles.ts
- effects.ts
- Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)
- CharacterController
- Testing
- repo.rs
- model.rs
- hook_relay.rs
- Reservations
- **Tasks**
- controller.ts
- Docs
- ActivityStatus
- **Objective: UI Improvements and Local AI Harness Integration**
- Multi-Agent Orchestration
- 0015. A square Default office is the default; the 40×26 office stays as the Built-in office
- decisions/README.md
- 0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter
- 0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall
- hook_info
- CLAUDE.md
- Which skill for which task
- Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)
- SandboxOffice
- 0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine
- prompt05.test.ts
- EventSource
- Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)
- pixel-art/iso.ts
- Deploy
- Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)
- 0019. Integrations installs missing harnesses with the harness's own official installer
- 0020. Built-in offices and layouts-folder offices are picked on the My Office page
- HarnessAdapter
- ClaudeFile
- lib.rs
- Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27)
- Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)
- history.rs
- package.json
- 0003. Agent state lives in the Rust backend; the UI sees only the unified format
- 0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it
- preview
- 0016. My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\`
- summarize_command
- parse_rfc3339_ms
- 0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended
- **Tasks**
- 0017. My Office rooms; a saved office can be the live office
- Database schema
- Confirm
- **Objective: Redesign Agent Character Sprites and Sub-Agent Variants**
- unified_diff
- 0005. Office art is code; the office is drawn with PixiJS from the unified format only
- agentic-office-hook.rs
- astar.test.ts
- Agentic Office — Implementation Plan
- super

## God Nodes (most connected - your core abstractions)
1. `Grid` - 78 edges
2. `SourceCtx` - 70 edges
3. `Pipeline` - 65 edges
4. `isoBox()` - 60 edges
5. `vitest` - 59 edges
6. `SandboxScene` - 48 edges
7. `toScreen()` - 48 edges
8. `useOfficeFiles()` - 40 edges
9. `useSandbox` - 39 edges
10. `soon()` - 38 edges

## Surprising Connections (you probably didn't know these)
- `Decision` --references--> `Integration`  [INFERRED]
  docs/architecture/decisions/0019-install-missing-harnesses.md → src/ipc/backend.ts
- `M5 Task 5: Settings screen and start with Windows` --references--> `SettingsView()`  [INFERRED]
  .claude/plan/agentic-office-plan.md → src/ui/SettingsView.tsx
- `M5 Task 6: Event retention` --references--> `SettingsView()`  [INFERRED]
  .claude/plan/agentic-office-plan.md → src/ui/SettingsView.tsx
- `Milestone 10 (prompt-05: floor-plan office, continuous themed walls, walkways, room props, 2026-11-27)` --references--> `TileInfo`  [INFERRED]
  .claude/plan/agentic-office-progress.md → src/office/tiled.ts
- `Hook pipe` --references--> `Harness`  [INFERRED]
  docs/api/README.md → src/types/agent.ts

## Import Cycles
- 2-file cycle: `src-tauri/src/storage/mod.rs -> src-tauri/src/storage/repo.rs -> src-tauri/src/storage/mod.rs`
- 2-file cycle: `src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs`
- 3-file cycle: `src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs`
- 3-file cycle: `src-tauri/src/adapters/claude/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/claude/mod.rs`
- 4-file cycle: `src-tauri/src/adapters/claude/mod.rs -> src-tauri/src/adapters/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/claude/mod.rs`

## Communities (188 total, 36 thin omitted)

### Community 0 - "officeTiles"
Cohesion: 0.12
Nodes (38): Rulings, Milestone 9 (Central Operations Hub, planned 2026-11-26), tiles, along(), courses(), doorFrame(), entranceDoor(), fill() (+30 more)

### Community 1 - "AgentDetails.tsx"
Cohesion: 0.07
Nodes (28): As built, formatDuration(), HistoryRow, historyRows(), PAGE_SIZE, SessionSummary, avatar(), AgentDetails() (+20 more)

### Community 2 - "pipeline.rs"
Cohesion: 0.09
Nodes (70): a_big_live_transcript_is_read_in_bounded_rounds(), a_session_that_ended_while_closed_ends_at_its_last_activity(), agent(), agents_whose_session_ended_while_closed_are_disconnected_on_restart(), append(), catch_up_events_not_emitted_to_feed(), catch_up_rounds_with_a_tick_between_them_do_not_notify(), chosen_color_is_saved_and_sent() (+62 more)

### Community 3 - "manager.rs"
Cohesion: 0.06
Nodes (74): all_fifty_in_use_gives_a_numbered_repeat(), CODENAMES, is_codename(), pick(), picks_a_free_name_and_the_seed_decides_which(), random_seed(), recognises_its_own_names_only(), full_palette_shares_next_color_in_rotation() (+66 more)

### Community 4 - "office.ts"
Cohesion: 0.17
Nodes (16): Milestone 12 (prompt-07: square Default office, 2026-11-27), WallTheme, AREAS, COL_WINDOWS, colTheme(), Facing, frontTheme(), H (+8 more)

### Community 5 - "NNNN. [DECISION TITLE]"
Cohesion: 0.40
Nodes (4): Consequences, Context, Decision, NNNN. [DECISION TITLE]

### Community 6 - "OfficePicker.tsx"
Cohesion: 0.12
Nodes (21): ContextMenuContent(), ContextMenuItem(), ContextMenuSeparator(), OFFICE_LAYOUT_PREFIX, Badge(), BuiltinTile(), cache, CardFace() (+13 more)

### Community 7 - "Skills and plugins"
Cohesion: 0.50
Nodes (3): Main skills, Project skills, Skills and plugins

### Community 8 - "SourceCtx"
Cohesion: 0.13
Nodes (14): classifies_claude_paths(), classify_path(), ClaudeAdapter, Launch, main_event(), PERMISSION_REASONS, seed_time(), Session (+6 more)

### Community 9 - "Fill-in prompt (agents-md-kit)"
Cohesion: 0.50
Nodes (3): Fill-in prompt (agents-md-kit), How to use, Prompt

### Community 17 - "0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first"
Cohesion: 0.40
Nodes (4): 0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first, Consequences, Context, Decision

### Community 18 - "generic/mod.rs"
Cohesion: 0.13
Nodes (7): QUIET_END_MS, GenericAdapter, MAX_AGE_MS, pipe_event(), RESERVED, Session, SIGNATURES_SETTING

### Community 19 - "opencode/mod.rs"
Cohesion: 0.11
Nodes (17): same_folder(), MessageRow, messages(), session(), display_name(), event(), MAX_ANSWERED, MAX_DEPTH (+9 more)

### Community 20 - "pixel-art/build.ts"
Cohesion: 0.10
Nodes (54): sheet(), assets(), assetSheet(), CHARACTERS, commands, contactSheet(), corridor(), crop() (+46 more)

### Community 21 - "runtime.rs"
Cohesion: 0.08
Nodes (32): READ_TIMEOUT, a_follow_change_shows_at_once(), AGENTS_CHANGED, AgentsChanged, applied_hook_change_shows_at_once_and_keeps_the_last_hook_time(), CAPTURE_ENV, Control, SetColor (+24 more)

### Community 22 - "Objective: Pixel-art redesign of the Agentic Office desktop GUI"
Cohesion: 0.22
Nodes (8): Apply the style throughout the GUI, Constraints, Context, Establish the visual style, Goal, Objective: Pixel-art redesign of the Agentic Office desktop GUI, Success Criteria, Tasks

### Community 23 - "dependencies"
Cohesion: 0.09
Nodes (18): dependencies, @base-ui/react@1.9.0, class-variance-authority@0.7.1, cn@0.5.2, lucide-react@1.77.0, pixi.js@^8.23.0, react@^19.1.0, react-dom@^19.1.0 (+10 more)

### Community 24 - "rollout.rs"
Cohesion: 0.15
Nodes (18): code_mode_cell_is_processing_and_nested_items_are_pairs(), command_item_failure_marks_tool_failed(), end_kind(), FORK_ID, FORKED, forked_history_is_skipped_until_its_own_turn(), function_call_then_output_pairs_by_call_id(), key() (+10 more)

### Community 25 - "**Tasks**"
Cohesion: 0.06
Nodes (35): **Agent Character Design**, **Character Animations**, **Character Identity**, **Constraints**, **Context**, **Existing User Workflow**, **Goal**, **Hooks and Event Monitoring** (+27 more)

### Community 26 - "layout.ts"
Cohesion: 0.18
Nodes (7): errorsOf(), Json, tsj, validateLayout(), map, TEN_AREAS, REQUIRED_AREAS

### Community 27 - "opencode/tests.rs"
Cohesion: 0.15
Nodes (47): a_child_session_nests_under_its_parent(), a_child_sessions_prompt_shows_on_the_child(), a_closed_database_is_not_opened_so_no_wal_files_are_created(), a_failed_read_is_tried_again_on_the_next_change(), a_failed_tool_shows_an_error(), a_finished_child_session_is_not_revived_by_a_rewritten_row(), a_grandchild_session_nests_two_deep(), a_hostile_plugin_payload_is_ignored() (+39 more)

### Community 28 - "AgentState"
Cohesion: 0.10
Nodes (21): AgentState, Architecting, Coding, Collaborating, Completed, Debugging, Delegating, Disconnected (+13 more)

### Community 29 - "docs/README.md"
Cohesion: 0.13
Nodes (8): Data flow, Other flows, Architecture overview, External services, AI agent skills, First run on a new computer, Graphify (optional): a knowledge graph of the code, Setup

### Community 30 - "office/tiled.ts"
Cohesion: 0.13
Nodes (21): M3b Task 3: The office map, map(), setup(), screenToTile(), openMapJson(), testMapJson(), testTilesetJson, area() (+13 more)

### Community 31 - "tests.rs"
Cohesion: 0.16
Nodes (52): a_tool_only_the_rollout_reports_still_shows_in_a_hooked_session(), adapter_names_its_harness_and_folders(), agent(), append(), codex(), codex_agents(), codex_exit_ends_sessions_in_its_folder(), codex_home_from_process_env_is_watched() (+44 more)

### Community 32 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+10 more)

### Community 33 - "tauri.conf.json"
Cohesion: 0.08
Nodes (23): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+15 more)

### Community 34 - "EventKind"
Cohesion: 0.13
Nodes (15): EventKind, AgentRenamed, ModeChanged, PermissionRequested, PromptSubmitted, SessionEnded, SessionStarted, StatusChanged (+7 more)

### Community 35 - "rooms.ts"
Cohesion: 0.07
Nodes (51): DEFAULT_TSJ, Interaction, TileMeta, FOOTPRINT, Json, Prop, ADR-0017, doc() (+43 more)

### Community 36 - "transcript.rs"
Cohesion: 0.14
Nodes (26): agent_launch_is_recorded_with_type_and_description(), ai_title_renames_agent(), assistant_line(), compact_summary_is_not_a_prompt(), error_result_emits_tool_failed(), event(), interrupt_marker_ends_the_turn(), is_interrupt() (+18 more)

### Community 37 - "install.rs"
Cohesion: 0.18
Nodes (17): an_installed_harness_is_refused(), CLAUDE_CODE, CODEX, command_for(), entry(), every_supported_harness_has_its_official_command(), GEMINI_CLI, InstallOption (+9 more)

### Community 38 - "Decision"
Cohesion: 0.13
Nodes (14): 0013. Central Operations Hub: one floor, three bands, a central corridor, Consequences, Context, Decision, Engineering is the largest room, Half walls and doorways, One floor, same projection, Seats (+6 more)

### Community 39 - "pixel-art/palette.ts"
Cohesion: 0.05
Nodes (72): AsepriteJson, Rect, Tag, CODEX, DEEPSEEK, GEMINI, ROBOT, CFRAME (+64 more)

### Community 40 - "compilerOptions"
Cohesion: 0.25
Nodes (7): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, skipLibCheck, include

### Community 41 - "default.json"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 42 - "gemini/mod.rs"
Cohesion: 0.16
Nodes (10): event(), FileCtx, GeminiAdapter, identity(), is_chat_file(), MAX_HEADER_BYTES, parse_line(), Session (+2 more)

### Community 43 - "Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)"
Cohesion: 0.10
Nodes (20): M5 Task 0: Close M4 (no code), M5 Task 10: Change an agent's color, M5 Task 12: Installer, uninstall cleanup, release build, M5 Task 13: Soak driver, M5 Task 14: Docs, final review, fix pass, live checks, soak, check-in, M5 Task 1: History data fixes, M5 Task 2: Tailer read budget, M5 Task 3: Desktop shell: one instance, tray, close to tray, start hidden, app icon (+12 more)

### Community 44 - "gemini/tests.rs"
Cohesion: 0.19
Nodes (26): a_final_message_appended_again_does_not_revive_a_finished_subagent(), a_quiet_session_ends(), a_recent_session_at_startup_appears_live(), a_reply_with_plain_string_content_ends_the_turn(), a_subagent_file_nests_under_its_session(), agent(), an_approved_tool_that_runs_leaves_permission_required(), append() (+18 more)

### Community 45 - "react"
Cohesion: 0.08
Nodes (24): react, Button(), buttonVariants, Tooltip(), TooltipContent(), TooltipTrigger(), MonitorStatus, Props (+16 more)

### Community 51 - "store.ts"
Cohesion: 0.07
Nodes (57): ADR-0017, Decision, Background, AreaId, Facing, assetById(), assetAt(), cache (+49 more)

### Community 52 - "AgentList.tsx"
Cohesion: 0.14
Nodes (19): M5 final review: fix pass record (Claude), M5 last live checks (Claude, 2026-11-25, installed release build of 20:33), M5 takeover after the final review, Milestone 5 (plan section "Milestone 5"; tasks written 2026-11-25; approved by the user on 2026-11-25: "start it now, finish the whole m5"), useShown(), AgentList(), AgentRow(), countNodes() (+11 more)

### Community 53 - "node-shim.d.ts"
Cohesion: 0.50
Nodes (3): node:fs, node:process, node:zlib

### Community 54 - "default.test.ts"
Cohesion: 0.18
Nodes (14): AREAS, blocked(), body, covers(), crosses(), Dir, edgesAt(), isSeat() (+6 more)

### Community 55 - "Db"
Cohesion: 0.18
Nodes (8): saved_signatures(), batch_after_panic_still_commits(), batch_commits_its_writes(), Db, migrate(), migrate_is_idempotent(), migration_2_repairs_zero_start_and_lost_end(), MIGRATIONS

### Community 56 - "hooks_json.rs"
Cohesion: 0.14
Nodes (32): add_hooks(), check_shape(), COMMAND, CONTEXT, crlf_bom_and_four_space_files_round_trip(), detect(), EditError, NotRoundTrip (+24 more)

### Community 57 - "furniture.ts"
Cohesion: 0.07
Nodes (102): M3a Task 2: Style guide and style sample — GATE, Milestone 10 (prompt-05: floor-plan office, continuous themed walls, walkways, room props, 2026-11-27), Milestone 8 (prompt-03, 2026-11-26), Tiles and the map, drawModel(), along13(), arcade(), armchair() (+94 more)

### Community 58 - "catalog.ts"
Cohesion: 0.04
Nodes (91): ASSET_BY_ID, ASSET_SPEC, assetOfGid(), ASSETS, ATLAS_SIZE, collectionGroups, endGid(), faceOfGid() (+83 more)

### Community 59 - "integrations.rs"
Cohesion: 0.20
Nodes (18): install_harness(), detect(), Detected, detects_config_folders_per_harness(), find_npm(), find_program(), finds_program_in_a_well_known_install_folder(), finds_program_on_path() (+10 more)

### Community 60 - "OfficeFiles.tsx"
Cohesion: 0.14
Nodes (30): Milestone 15 (prompt-10: office management, autosave, backgrounds, smoke, trackpad, 2026-11-28), DialogClose(), DialogContent(), DialogDescription(), DialogTitle(), deleteOffice(), listOffices(), loadSettings() (+22 more)

### Community 61 - "backgrounds.ts"
Cohesion: 0.06
Nodes (49): pixi.js, Backdrop, mod(), ARCADE_INVADERS, ARCADE_POSES, BRICKS_LIT, BUBBLES, CLOUDS (+41 more)

### Community 62 - "sprites.ts"
Cohesion: 0.11
Nodes (21): CharacterId, ROBOT_RULES, RobotId, ROBOTS, Anims, CLAUDE, cut(), loadImage() (+13 more)

### Community 63 - "generic/tests.rs"
Cohesion: 0.07
Nodes (44): is_name(), parse_signatures(), a_bad_generic_event_is_dropped(), a_disabled_harness_produces_no_events(), a_generic_event_from_the_pipe_becomes_an_agent_event(), a_presence_agent_ends_when_its_process_exits(), a_program_started_while_other_tools_was_off_appears_when_it_is_turned_on(), a_quiet_pipe_session_ends() (+36 more)

### Community 64 - "agent.ts"
Cohesion: 0.13
Nodes (24): Architecture, ActivityStatus, AgentState, EventKind, EventSource, Evidence, ActivityFeed(), eventLook() (+16 more)

### Community 65 - "Decision"
Cohesion: 0.17
Nodes (11): 0011. A larger office with ten departments and forty desks, Consequences, Context, Decision, Fourteen appended tiles, Required rooms and fallback, Rest split, Size, floor and desks (+3 more)

### Community 66 - "pipe_server.rs"
Cohesion: 0.17
Nodes (23): capture_names_the_event_of_every_harness(), connect(), event_name(), handle(), HookMessage, malformed_or_unknown_harness_is_dropped(), oversized_message_is_dropped(), parse_message() (+15 more)

### Community 67 - "export-library.py"
Cohesion: 0.17
Nodes (14): action(), animation_strips(), card(), catalog_page(), crop(), display_name(), export(), main() (+6 more)

### Community 68 - "watcher.rs"
Cohesion: 0.17
Nodes (8): debounce(), DEBOUNCE_MS, is_watched_file(), opencode_database_and_its_wal_are_watched(), spawn(), watched_files_are_transcripts_meta_and_session_files(), watcher_reports_new_jsonl_file(), WatcherHandle

### Community 69 - "session_file.rs"
Cohesion: 0.39
Nodes (7): FILETIME_TO_UNIX_S, FILETIME_UNIX_EPOCH, LiveSession, parse_session_file(), session_file_needs_pid_and_session_id(), session_file_parses_fields(), session_file_reads_waiting_reason()

### Community 70 - "opencode_target"
Cohesion: 0.10
Nodes (30): backup(), BACKUPS_KEPT, cleanup_paths(), cleanup_paths_come_from_the_environment(), CMD_SPECIAL, codex_target(), codex_target_names_the_seven_events(), copy_relay() (+22 more)

### Community 71 - "commands.rs"
Cohesion: 0.11
Nodes (32): apply_hooks(), delete_office(), get_monitor_status(), get_recent_events(), get_replay(), get_settings(), get_snapshot(), hook_target() (+24 more)

### Community 72 - "classify.rs"
Cohesion: 0.16
Nodes (22): all_targets_are_redacted_and_bounded(), baseline_for_subagent_type(), check(), Classified, classifies_codex_agent_tools(), classifies_codex_and_opencode_tools(), classifies_known_tools(), classifies_opencode_tools() (+14 more)

### Community 73 - "AgentView"
Cohesion: 0.08
Nodes (27): Context, Task 2: Event model, time parsing, redaction, Project, Decision, Parts, Tables, advance(), dueUntil() (+19 more)

### Community 74 - "codex/mod.rs"
Cohesion: 0.11
Nodes (12): Hook, CodexAdapter, hook_event(), inside(), is_rollout(), MAX_FIRST_LINE_BYTES, MAX_HOOK_ENDED, norm() (+4 more)

### Community 75 - "hook.rs"
Cohesion: 0.17
Nodes (14): HookKind, Permission, PostTool, PreTool, SessionEnd, SessionStart, SubagentStart, SubagentStop (+6 more)

### Community 76 - "StartScreen.tsx"
Cohesion: 0.23
Nodes (12): AlertDialogClose(), AlertDialogContent(), AlertDialogDescription(), AlertDialogTitle(), listLayouts(), openLayoutsFolder(), DEFAULT_MAP, forgetSavedOffices() (+4 more)

### Community 77 - "Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)"
Cohesion: 0.14
Nodes (14): M3a Task 1: Art tool core, M3a Task 3: Exporters and placeholder assets, M3a Task 4: Pixi, iso math, Tiled loader, M3a Task 5: Navigation and reservations, M3a Task 6: Depth, layers, camera, M3a Task 7: Activity map and character controller, M3a Task 8: Office view, M3b Task 1: Tileset and furniture (+6 more)

### Community 78 - "agent.ts"
Cohesion: 0.09
Nodes (40): M4a Task 5: Integrations screen: hook setup, Events, Alert(), alertVariants, Card(), applyHooks(), HookAction, HookInfo (+32 more)

### Community 79 - "App.tsx"
Cohesion: 0.09
Nodes (30): Task 10: M1 interface (Active Agents, Hierarchy, Details, Activity Feed), App(), Office(), REPLAY, ADR-0017, useMonitorStatus(), useOfficeLayout(), usePanel() (+22 more)

### Community 80 - "parseLayout"
Cohesion: 0.20
Nodes (14): Milestone 13 (prompt-08: My Office sandbox, 2026-11-27), Decision, How the parts connect, parseLayout(), array(), asLayout(), FORMAT_VERSION, fromTmj() (+6 more)

### Community 81 - "desktop.rs"
Cohesion: 0.08
Nodes (19): autostart_command(), autostart_command_quotes_the_path(), Bounds, Compact, CompactBounds, HIDDEN_FLAG, hidden_flag_is_read_from_args(), in_background() (+11 more)

### Community 83 - "characterFor"
Cohesion: 0.15
Nodes (14): Milestone 16 (prompt-11: sub-agents as task-based robots, 2026-11-28), Characters, Characters, Facing coverage (prompt-03), Indicators and chat bubbles, Reference robots, The Claude mascot (unchanged), The other characters (+6 more)

### Community 84 - "office.test.ts"
Cohesion: 0.15
Nodes (19): area(), areaTiles(), blocked(), body, BREAK_SEATS, covers(), crosses(), Dir (+11 more)

### Community 85 - "**Tasks**"
Cohesion: 0.14
Nodes (13): **1. Sprite Alignment and Furniture Orientation**, **2. Department Wall Improvements**, **3. Walkway and Floor Sprite Improvements**, **4. Additional Furniture and Asset Creation**, **5. Office Layout Consistency**, **6. Space Utilization**, **7. Visual Planning and Placement Validation**, **Constraints** (+5 more)

### Community 86 - "**Tasks**"
Cohesion: 0.11
Nodes (17): **10. Final Integration and Validation**, **1. Multi-Agent Planning and Execution**, **2. Office Walls and Partitions**, **3. Agent Selection and Camera Tracking**, **4. Remove Potted Plants**, **5. Sprite Sheets and Isometric Facing Directions**, **6. Library Department — Exploration**, **7. Furniture Placement and Layout Consistency** (+9 more)

### Community 87 - "Progress ledger — plan: .claude/plan/agentic-office-plan.md"
Cohesion: 0.11
Nodes (15): After the M4b check-in (user: "what to fix first" → proceed with 1–3), Final review (fresh reviewer, opus): With fixes — 0 critical, 5 important, 10 minor (6 probes reproduced the bugs), M5 closeout follow-up (2026-11-26), Milestone 11 (prompt-06: GUI visual hierarchy, 2026-11-27), Milestone 14 (prompt-09: My Office game-style builder, 2026-11-28), Milestone 2 (plan section "Milestone 2"; rescoped with the user on 2026-11-24: "Passive now, hooks in M4"), Milestone 4 (plan section "Milestone 4"; M4a then M4b; approved by the user on 2026-11-24), Milestone 4b (plan section "M4b tasks"; started 2026-11-24 after the user's M4a check-in) (+7 more)

### Community 88 - "Decision"
Cohesion: 0.15
Nodes (12): 0012. Half walls, a library visit for exploration, and a follow camera, Collapsible helpers in the sidebar, Consequences, Context, Decision, Facing coverage, Half walls replace glass, No potted plants on the floor (+4 more)

### Community 89 - "scene.ts"
Cohesion: 0.07
Nodes (25): Decision, fitZoom(), wheelZoom(), depthOf(), Footprint, LAYER, Point, desk (+17 more)

### Community 90 - "**Objective: Redesign the Default Isometric Office**"
Cohesion: 0.20
Nodes (9): **1. Visualization and Layout Planning**, **2. Office Redesign**, **3. Default Office Configuration**, **Constraints**, **Context**, **Goal**, **Objective: Redesign the Default Isometric Office**, **Success Criteria** (+1 more)

### Community 91 - "layouts.rs"
Cohesion: 0.11
Nodes (25): delete(), delete_removes_only_that_office(), list(), list_offices(), list_offices_is_not_capped_like_layouts(), list_offices_keeps_the_starter_like_names(), MAX_LAYOUT_BYTES, MAX_LAYOUTS (+17 more)

### Community 92 - "Tasks"
Cohesion: 0.14
Nodes (13): Builder layout, Context, Controls, Empty state, Goal, Load office, New office modal, Objective: My Office sandbox UI/UX enhancement (+5 more)

### Community 93 - "db.rs"
Cohesion: 0.17
Nodes (12): BUSY_TIMEOUT, open(), PartRow, parts(), SESSION_COLUMNS, session_row(), SessionRow, sessions_updated_after() (+4 more)

### Community 94 - "parse_line"
Cohesion: 0.43
Nodes (14): read_identity(), all(), call_ended(), call_started(), event(), item_completed(), nested_call(), pair() (+6 more)

### Community 95 - "OfficeView.tsx"
Cohesion: 0.06
Nodes (34): M5 Task 11: Custom office layouts, Milestone 7 follow-up: monitor plane fix (2026-11-26, after the check-in), ADR-0018, vitest, bubbleFor(), BubbleKind, HANDOFF_MS, iconFor() (+26 more)

### Community 96 - "prompt03.test.ts"
Cohesion: 0.24
Nodes (10): DOOR, covers(), Dir, name(), placed, prop(), reachable(), spec (+2 more)

### Community 97 - "default.ts"
Cohesion: 0.15
Nodes (14): AREAS, COL_WINDOWS, colTheme(), defaultSpec(), DOOR, Facing, H, Rect (+6 more)

### Community 98 - "settings.rs"
Cohesion: 0.16
Nodes (16): AppSettings, BUILTIN_LAYOUT, crate::notify::NotifyPrefs, DEFAULT_LAYOUT, known_layout(), layout_can_be_an_office_saved_from_my_office(), layout_is_default_or_a_layout_name(), LAYOUT_KEY (+8 more)

### Community 99 - "notify.rs"
Cohesion: 0.23
Nodes (18): a_permission_prompt_right_after_a_failure_notice_still_notifies(), ALL, completed_notifies_only_main_agents(), fresh(), fresh_first_sight_in_permission_notifies(), history_and_restored_states_do_not_notify(), inferred_states_say_so(), key() (+10 more)

### Community 100 - "collection-models.ts"
Cohesion: 0.10
Nodes (37): arm(), back(), box(), cabinet(), cart(), cushion(), cushionTops, decor (+29 more)

### Community 101 - "NewOfficeDialog.tsx"
Cohesion: 0.26
Nodes (12): Input(), count(), EditTarget, listed(), message(), NewOfficeDialog(), Props, SelectCard() (+4 more)

### Community 102 - "HistoryView.tsx"
Cohesion: 0.08
Nodes (32): @base-ui/react, cn, lucide-react, SelectContent(), SelectItem(), SelectTrigger(), SelectValue(), Switch() (+24 more)

### Community 103 - "Decision"
Cohesion: 0.15
Nodes (12): 0014. Floor-plan office: continuous themed walls, walkways and room props, Consequences, Context, Decision, Floors and walkways, The floor plan's shape, the same seats, The wall band is solid, Tiles are append-only (+4 more)

### Community 105 - "opencode-plugin.js"
Cohesion: 0.38
Nodes (5): forward(), FORWARDED, RENAMED, send(), text()

### Community 106 - "AppHandle"
Cohesion: 0.23
Nodes (8): build_tray(), emit_visibility(), hide_main(), is_compact(), lock(), send_visible(), set_compact(), show_main()

### Community 107 - "AssetPanel.tsx"
Cohesion: 0.07
Nodes (53): Tint, AssetPanel(), FACING_ORDER, FAMILY_WORDS, firstView(), gidOf(), isSwatchActive(), isVariantActive() (+45 more)

### Community 108 - "Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24"
Cohesion: 0.20
Nodes (10): Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24, Task 11: Docs, live verification, check-in, Task 1: Scaffold, logging, Task 3: Storage, Task 4: Activity classifier, Task 5: FSM, colors, agent manager, Task 6: Claude Code parsers (pure functions), Task 7: Tailer, config-dir discovery, watcher (+2 more)

### Community 109 - "**Objective: Improve the Overall GUI Design and Visual Hierarchy**"
Cohesion: 0.20
Nodes (9): **1. Overall Layout and Structure**, **2. Visual Design and Hierarchy**, **3. Page and Component Improvements**, **4. Design Consistency**, **Context**, **Goal**, **Objective: Improve the Overall GUI Design and Visual Hierarchy**, **Success Criteria** (+1 more)

### Community 110 - "HookState"
Cohesion: 0.33
Nodes (6): HookInfo, HookState, Installed, NotInstalled, Partial, Unreadable

### Community 111 - "Decision"
Cohesion: 0.20
Nodes (9): 0010. A character per model, codenames, five departments, and agents that sit, Activities, screens and bubbles, Codenames, Consequences, Context, Decision, Five departments, Researching (+1 more)

### Community 112 - "tiles.ts"
Cohesion: 0.06
Nodes (49): expansionWalls, HALF_THEMES, MON, screenQuad(), WORKSTATION_MONITORS, Category, officeSheetLayout, SheetRow (+41 more)

### Community 113 - "effects.ts"
Cohesion: 0.11
Nodes (24): Art style guide, Browsing the art library, Light, My Office asset collection, My Office effects and backgrounds (prompt-10), Observed and inferred, Outline, Palette (+16 more)

### Community 114 - "Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)"
Cohesion: 0.18
Nodes (11): M4a Task 10: Docs, live checks, check-in, M4a Task 1: Hook relay binary, M4a Task 2: Pipe server, capture mode, hook routing, M4a Task 3: Byte-preserving `hooks.json` editor, M4a Task 4: Installer, IPC commands, hook status, M4a Task 6: Codex rollout parser, M4a Task 7: Codex adapter (passive) and runtime wiring, M4a Task 8: LIVE GATE — real `hooks.json`, trust, capture (+3 more)

### Community 115 - "CharacterController"
Cohesion: 0.32
Nodes (3): CharacterController, run(), Tile

### Community 116 - "Testing"
Cohesion: 0.20
Nodes (9): Desktop GUI visual checks, Hand-run checks on this computer, Live checks (each milestone), M5 closeout checks, Office checks (milestone 3), Sandbox uninstall (milestone 5), Soak test (milestone 5), Testing (+1 more)

### Community 117 - "repo.rs"
Cohesion: 0.06
Nodes (50): session_key(), append(), appended_lines_are_read_once(), budget_splits_a_big_read_into_batches(), cursor_resume_skips_already_read_lines(), huge_line_is_handled(), hundred_byte_lines(), MAX_LINE_BYTES (+42 more)

### Community 118 - "model.rs"
Cohesion: 0.12
Nodes (15): agent_key(), agent_key_joins_parts(), AgentEvent, AgentView, Evidence, Inferred, Observed, Harness (+7 more)

### Community 119 - "hook_relay.rs"
Cohesion: 0.16
Nodes (18): bad_harness_name_sends_nothing(), busy_pipe_is_retried_then_delivered(), delivers_payload_to_test_pipe(), finish(), no_server_exits_zero_under_300ms(), now_ms(), open_stdin_is_cut_by_the_watchdog(), oversized_payload_is_not_sent() (+10 more)

### Community 120 - "Reservations"
Cohesion: 0.33
Nodes (4): Reservations, Spot, OfficeMap, SpotRole

### Community 121 - "**Tasks**"
Cohesion: 0.11
Nodes (17): **1. Agent and Environment Interaction**, **2. Directional Sprites and Animations**, **3. Office Layout and Department Organization**, **4. State-Based Agent Activities**, **5. Agent Communication**, **6. Office Navigation**, **7. User-Friendly Terminology**, **8. Agent Naming and Visual Identity** (+9 more)

### Community 122 - "controller.ts"
Cohesion: 0.14
Nodes (17): Milestone 3 (plan section "Milestone 3"; M3a + M3b), Activity, activityFor(), EXPLORE, IDLE_PLACES, ScreenKind, TABLE, URGENT (+9 more)

### Community 123 - "Docs"
Cohesion: 0.25
Nodes (8): API, Architecture, Art, Database, Docs, Guides, Other, Plans

### Community 124 - "ActivityStatus"
Cohesion: 0.40
Nodes (5): ActivityStatus, Failed, Pending, Started, Succeeded

### Community 125 - "**Objective: UI Improvements and Local AI Harness Integration**"
Cohesion: 0.20
Nodes (9): **1. Settings UI and Office Layout Management**, **2. Global Pixelated Cursor**, **3. Local AI Harness Integration and Installation**, **Constraints**, **Goal**, **Objective: UI Improvements and Local AI Harness Integration**, **Open Questions**, **Success Criteria** (+1 more)

### Community 126 - "Multi-Agent Orchestration"
Cohesion: 0.07
Nodes (28): 1. Sidebar Navigation, 2. Office Creation and Customization, 3. Asset Library and In-Game Side Panel, 4. Tile-Based Placement System, 5. Placement Preview and Controls, 6. Existing Asset Manipulation, 7. Office Management and Persistence, Constraints (+20 more)

### Community 127 - "0015. A square Default office is the default; the 40×26 office stays as the Built-in office"
Cohesion: 0.40
Nodes (4): 0015. A square Default office is the default; the 40×26 office stays as the Built-in office, Consequences, Context, Decision

### Community 128 - "decisions/README.md"
Cohesion: 0.18
Nodes (8): 0002. Passive monitoring first; hooks are an opt-in upgrade, Consequences, Context, Decision, 0018. My Office saves by itself; saved offices can be edited and deleted; offices keep an animated background, Consequences, Context, Decisions (ADRs)

### Community 129 - "0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter"
Cohesion: 0.40
Nodes (4): 0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter, Consequences, Context, Decision

### Community 130 - "0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall"
Cohesion: 0.40
Nodes (4): 0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall, Consequences, Context, Decision

### Community 131 - "hook_info"
Cohesion: 0.46
Nodes (8): a_file_that_only_quotes_the_marker_is_not_ours(), a_plugin_file_we_did_not_write_is_never_touched(), an_old_plugin_version_is_partial_and_repair_rewrites_it(), hook_info(), is_our_plugin(), plugin_env(), plugin_installs_into_a_new_folder_and_removes_cleanly(), run_on()

### Community 132 - "CLAUDE.md"
Cohesion: 0.25
Nodes (7): Commands, Docs, Keeping this file small, Rules, Setup, Structure, Where things go

### Community 134 - "Which skill for which task"
Cohesion: 0.25
Nodes (7): Bugs and checking, Code review, Frontend and UI/UX, Help and reference, Planning and building, Which skill for which task, Writing and communication

### Community 135 - "Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)"
Cohesion: 0.29
Nodes (7): Accepted limits, File changes, Floor plan (final), Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26), Tasks, Ten agents (one writer per file), What is already true (checked, 2026-11-26)

### Community 137 - "0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine"
Cohesion: 0.40
Nodes (4): 0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine, Consequences, Context, Decision

### Community 142 - "prompt05.test.ts"
Cohesion: 0.15
Nodes (13): LANE_ROW, WING_LANE_ROW, areaAt(), covers(), floorKind(), halfWalls, name(), Piece (+5 more)

### Community 145 - "EventSource"
Cohesion: 0.29
Nodes (7): EventSource, Database, Hook, Plugin, Process, SessionFile, Transcript

### Community 146 - "Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)"
Cohesion: 0.33
Nodes (6): M6 Phase 1 — static art, then STOP, M6 Phase 2 — office behaviour, M6 Phase 3 — identity, M6 Phase 4 — words, M6 Phase 5 — docs, checks, live, review, Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)

### Community 147 - "pixel-art/iso.ts"
Cohesion: 0.05
Nodes (48): Box, Origin, TILE, Turn, Ramp, expansionFloors, FloorMaterial, Shade (+40 more)

### Community 148 - "Deploy"
Cohesion: 0.33
Nodes (5): Build, Deploy, Replace an Agentic Office installation, Uninstall, What the app keeps outside its install folder

### Community 149 - "Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)"
Cohesion: 0.40
Nodes (5): Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part), Task 1: Waiting and permission from the session file, Task 2: Integrations status (backend), Task 3: Integrations screen, Task 4: Docs, live checks, review, check-in

### Community 150 - "0019. Integrations installs missing harnesses with the harness's own official installer"
Cohesion: 0.40
Nodes (4): 0019. Integrations installs missing harnesses with the harness's own official installer, Consequences, Context, Decision

### Community 151 - "0020. Built-in offices and layouts-folder offices are picked on the My Office page"
Cohesion: 0.40
Nodes (4): 0020. Built-in offices and layouts-folder offices are picked on the My Office page, Consequences, Context, Decision

### Community 153 - "ClaudeFile"
Cohesion: 0.40
Nodes (5): ClaudeFile, Main, Meta, Session, Sub

### Community 155 - "Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27)"
Cohesion: 0.50
Nodes (4): As built, Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27), Tasks, User decisions (2026-11-27)

### Community 156 - "Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)"
Cohesion: 0.50
Nodes (4): M7 Phase 1 — engine, M7 Phase 2 — art, M7 Phase 3 — docs and gates, Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)

### Community 157 - "history.rs"
Cohesion: 0.24
Nodes (15): a_replay_keeps_the_stored_codename_and_colour(), ev(), MAIN, main_states(), push(), ReplayFrame, replays_real_sessions_from_our_database(), run_timers() (+7 more)

### Community 158 - "package.json"
Cohesion: 0.05
Nodes (45): @fontsource-variable/inter@5.3.0, @lobehub/icons-static-svg@1.106.0, tw-animate-css@1.4.0, devDependencies, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5, @tauri-apps/cli@^2, @types/react@^19.1.8 (+37 more)

### Community 159 - "0003. Agent state lives in the Rust backend; the UI sees only the unified format"
Cohesion: 0.50
Nodes (3): 0003. Agent state lives in the Rust backend; the UI sees only the unified format, Consequences, Context

### Community 160 - "0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it"
Cohesion: 0.50
Nodes (4): 0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it, Consequences, Context, Decision

### Community 161 - "preview"
Cohesion: 0.19
Nodes (18): apply(), edited(), Env, hook_info_reports_partial_and_missing_relay(), HookAction, Install, Remove, install_refuses_when_file_changed_since_preview() (+10 more)

### Community 162 - "0016. My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\`"
Cohesion: 0.50
Nodes (3): 0016. My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\`, Consequences, Context

### Community 163 - "summarize_command"
Cohesion: 0.31
Nodes (8): collapses_newlines(), keeps_harmless_commands(), MAX_CHARS, redacts_bearer_token(), redacts_known_key_prefixes(), SECRET_PATTERNS, summarize_command(), truncates_long_commands()

### Community 164 - "parse_rfc3339_ms"
Cohesion: 0.39
Nodes (7): days_from_civil(), days_in_month(), parse_rfc3339_ms(), parses_epoch(), parses_leap_day(), parses_millis_and_offset(), rejects_invalid()

### Community 165 - "0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended"
Cohesion: 0.40
Nodes (4): 0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended, Consequences, Context, Decision

### Community 166 - "**Tasks**"
Cohesion: 0.15
Nodes (12): **1. Saved Office Management**, **2. Office Creation Modal Redesign**, **3. Asset Placement Particle Animation**, **4. Automatic Office Saving**, **5. Assets Side Panel Redesign**, **6. Animated and Customizable Backgrounds**, **7. Trackpad Scrolling and Viewport Stability**, **Context** (+4 more)

### Community 167 - "0017. My Office rooms; a saved office can be the live office"
Cohesion: 0.50
Nodes (3): 0017. My Office rooms; a saved office can be the live office, Consequences, Context

### Community 168 - "Database schema"
Cohesion: 0.50
Nodes (3): Database schema, Retention, Rules

### Community 170 - "**Objective: Redesign Agent Character Sprites and Sub-Agent Variants**"
Cohesion: 0.20
Nodes (9): **1. Primary Agent Character Assignment**, **2. Sub-Agent Character Assignment**, **3. Task-Based Robot Variant Assignment**, **Context**, **Goal**, **Objective: Redesign Agent Character Sprites and Sub-Agent Variants**, **Open Questions**, **Success Criteria** (+1 more)

### Community 171 - "unified_diff"
Cohesion: 0.25
Nodes (8): edit_script(), Op, Added, Removed, Same, unified_diff(), unified_diff_marks_added_lines_with_context(), check_real_codex_hooks_install()

### Community 173 - "0005. Office art is code; the office is drawn with PixiJS from the unified format only"
Cohesion: 0.40
Nodes (4): 0005. Office art is code; the office is drawn with PixiJS from the unified format only, Consequences, Context, Decision

### Community 176 - "agentic-office-hook.rs"
Cohesion: 0.13
Nodes (11): BUSY_RETRY_EVERY, BUSY_RETRY_FOR, ERROR_PIPE_BUSY, now_ms(), open(), relay(), WATCHDOG, MAX_MESSAGE_BYTES (+3 more)

### Community 177 - "astar.test.ts"
Cohesion: 0.31
Nodes (6): DIRS, findPath(), Grid, Heap, reachableFrom(), step()

### Community 180 - "Agentic Office — Implementation Plan"
Cohesion: 0.15
Nodes (13): Agentic Office — Implementation Plan, Decisions made with the user, Global Constraints, Ground truth found on this machine (2026-11-24), Milestone 11 — prompt-06: GUI visual hierarchy (2026-11-27), My calls (the user can correct these at plan review), Open items carried from M1, Review Focus (+5 more)

### Community 183 - "super"
Cohesion: 0.13
Nodes (14): claude_config_dirs(), config_dirs_dedupe_same_canonical_path(), config_dirs_include_orca_profiles(), existing_unique_dirs(), mkdir(), watch_roots(), watch_roots_dedupe_junctioned_projects(), watch_roots_list_existing_projects_and_sessions() (+6 more)

## Knowledge Gaps
- **89 isolated node(s):** `Passive`, `NotSupported`, `SetSignatures`, `SetEnabled`, `Settings` (+84 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1263 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `OfficeView.tsx` to `AgentDetails.tsx`, `prompt05.test.ts`, `pixel-art/iso.ts`, `pixel-art/build.ts`, `layout.ts`, `office/tiled.ts`, `package.json`, `rooms.ts`, `pixel-art/palette.ts`, `store.ts`, `AgentList.tsx`, `default.test.ts`, `catalog.ts`, `OfficeFiles.tsx`, `backgrounds.ts`, `sprites.ts`, `agent.ts`, `AgentView`, `StartScreen.tsx`, `agent.ts`, `App.tsx`, `parseLayout`, `characterFor`, `office.test.ts`, `scene.ts`, `prompt03.test.ts`, `AssetPanel.tsx`, `tiles.ts`, `effects.ts`, `controller.ts`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `isoBox()` (e.g. with `Light` and `.poly()`) actually correct?**
  _`isoBox()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Passive`, `NotSupported`, `SetSignatures` to the rest of the system?**
  _89 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `officeTiles` be split into smaller, more focused modules?**
  _Cohesion score 0.1241565452091768 - nodes in this community are weakly interconnected._
- **Why does `AgentView` connect `AgentView` to `agent.ts`, `AgentDetails.tsx`, `Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)`, `0005. Office art is code; the office is drawn with PixiJS from the unified format only`, `Decision`, `agent.ts`, `App.tsx`, `characterFor`, `CharacterController`, `AgentList.tsx`, `controller.ts`, `OfficeView.tsx`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `AgentDetails.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06636500754147813 - nodes in this community are weakly interconnected._
- **Why does `Agentic Office — Implementation Plan` connect `Agentic Office — Implementation Plan` to `agent.ts`, `Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)`, `AgentView`, `Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)`, `Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24`, `Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)`, `Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)`, `Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)`, `Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)`, `Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27)`, `Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)`, `docs/README.md`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._