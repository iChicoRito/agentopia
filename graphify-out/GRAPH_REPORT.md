# Graph Report - Agentic Office  (2026-12-01)

## Corpus Check
- 390 files · ~694,792 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 21 file(s) not represented in the graph (top: .jsonl 8, (none) 4, .css 3)

## Summary
- 4589 nodes · 12365 edges · 207 communities (168 shown, 39 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 735 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `74fa7be9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- sandbox.ts
- theme/palette.ts
- pipeline.rs
- manager.rs
- Button
- NNNN. [DECISION TITLE]
- store.ts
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
- App.tsx
- opencode/mod.rs
- pixel-art/iso.ts
- runtime.rs
- Objective: Pixel-art redesign of the Agentic Office desktop GUI
- OfficeFiles
- gemini/tests.rs
- **Tasks**
- tailer.rs
- opencode/tests.rs
- AgentState
- AgentView
- collection-models.ts
- tests.rs
- compilerOptions
- tauri.conf.json
- EventKind
- classify.rs
- transcript.rs
- pixel-art/build.ts
- Decision
- scene.ts
- compilerOptions
- default.json
- gemini/mod.rs
- pipe_server.rs
- repo.rs
- AgentView
- agentic-office
- OfficeView.tsx
- HistoryView.tsx
- node-shim.d.ts
- default.test.ts
- Db
- hooks_json.rs
- furniture.ts
- catalog.ts
- screens.ts
- OfficeFiles.tsx
- backgrounds.ts
- sprites.ts
- pixel-art/palette.ts
- AssetPanel.tsx
- Decision
- logoCore.ts
- hook_relay.rs
- watcher.rs
- icon.ts
- opencode_target
- commands.rs
- scene.ts
- effects.ts
- codex/mod.rs
- music/player.ts
- color.ts
- Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24
- backend.ts
- Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)
- db.rs
- desktop.rs
- Art style guide
- **Objective: UI Sound Integration and Animated Sidebar Logo Customization**
- office.test.ts
- **Tasks**
- **Tasks**
- identity.ts
- Decision
- SandboxScene
- **Objective: Redesign the Default Isometric Office**
- layouts.rs
- Tasks
- rollout.rs
- export-library.py
- CLAUDE.md
- Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)
- **Tasks**
- settings.rs
- createLogoCanvas
- tiles.ts
- notify.rs
- SandboxState
- Decision
- Socket
- opencode-plugin.js
- install.rs
- Which skill for which task
- path
- **Objective: Improve the Overall GUI Design and Visual Hierarchy**
- agentic-office-hook.rs
- buttonCore.ts
- summarize_command
- Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)
- docs/README.md
- SettingsView.tsx
- Testing
- default.ts
- model.rs
- Progress ledger — plan: .claude/plan/agentic-office-plan.md
- agentopia-logo.js
- **Tasks**
- CharacterController
- office.ts
- prompt05.test.ts
- **Objective: UI Improvements and Local AI Harness Integration**
- Multi-Agent Orchestration
- 0015. A square Default office is the default; the 40×26 office stays as the Built-in office
- super
- 0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter
- parse_rfc3339_ms
- preview
- hook.rs
- layout.ts
- controller.ts
- dependencies
- 0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine
- astar.ts
- Docs
- Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)
- Harness
- **Objective: Fix Agent Sprite Seating and Rendering Order**
- HookState
- Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)
- office/tiled.ts
- Characters
- 0022. The app icon can be changed at runtime: window and tray, from a PNG in the app data folder
- replay.ts
- Reservations
- logoTheme.ts
- ActivityFeed.tsx
- Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)
- titleScreen.ts
- **Objective: Agentopia Title Screen and Customization Settings**
- package.json
- 0025. The logo theme colours the whole app through one set of CSS tokens
- 0003. Agent state lives in the Rust backend; the UI sees only the unified format
- .new
- prompt03.test.ts
- appIcon.ts
- decisions/README.md
- 0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended
- **Tasks**
- logoMark.ts
- EventSource
- Database schema
- **Objective: Redesign Agent Character Sprites and Sub-Agent Variants**
- unified_diff
- empty.tsx
- 0005. Office art is code; the office is drawn with PixiJS from the unified format only
- HarnessAdapter
- Setup
- scripts
- Agentic Office — Implementation Plan
- **Objective: Replace Built-in Offices with a Custom Default Office**
- Decision
- ClaudeFile
- 0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall
- 0019. Integrations installs missing harnesses with the harness's own official installer
- 0027. A title screen shows once at each visible launch, and its options live in localStorage
- 0017. My Office rooms; a saved office can be the live office
- 0023. The bundled app icon is the golden "A" of the default logo theme
- Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)
- 0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it
- 0018. My Office saves by itself; saved offices can be edited and deleted; offices keep an animated background
- Confirm

## God Nodes (most connected - your core abstractions)
1. `Grid` - 78 edges
2. `vitest` - 74 edges
3. `SourceCtx` - 70 edges
4. `Pipeline` - 66 edges
5. `isoBox()` - 60 edges
6. `SandboxScene` - 51 edges
7. `toScreen()` - 50 edges
8. `useOfficeFiles()` - 44 edges
9. `react` - 42 edges
10. `useSandbox` - 40 edges

## Surprising Connections (you probably didn't know these)
- `Tasks` --references--> `showsBack()`  [INFERRED]
  .claude/plan/agentic-office-plan.md → tools/pixel-art/iso.ts
- `Light` --references--> `isoBox()`  [INFERRED]
  docs/art/style-guide.md → tools/pixel-art/iso.ts
- `As built` --references--> `seamless()`  [INFERRED]
  .claude/plan/agentic-office-plan.md → tools/pixel-art/tiles.ts
- `File changes` --references--> `appended()`  [INFERRED]
  .claude/plan/agentic-office-plan.md → tools/pixel-art/tiles.ts
- `Twelve new props in four facings` --references--> `withFacings()`  [INFERRED]
  docs/architecture/decisions/0014-floor-plan-office-themed-walls-walkways.md → tools/pixel-art/tiles.ts

## Import Cycles
- 2-file cycle: `src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs`
- 2-file cycle: `src-tauri/src/storage/mod.rs -> src-tauri/src/storage/repo.rs -> src-tauri/src/storage/mod.rs`
- 3-file cycle: `src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs`
- 3-file cycle: `src-tauri/src/adapters/claude/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/claude/mod.rs`
- 4-file cycle: `src-tauri/src/adapters/claude/mod.rs -> src-tauri/src/adapters/mod.rs -> src-tauri/src/monitor/process.rs -> src-tauri/src/adapters/codex/mod.rs -> src-tauri/src/adapters/claude/mod.rs`

## Communities (207 total, 39 thin omitted)

### Community 0 - "sandbox.ts"
Cohesion: 0.03
Nodes (23): lastAt, oneOf(), PLACE_SOUNDS, SANDBOX_ACTIONS, SANDBOX_SOUNDS, SandboxAction, sandboxSound(), SandboxSoundEvent (+15 more)

### Community 1 - "theme/palette.ts"
Cohesion: 0.16
Nodes (20): formatOklch(), applyAppTheme(), applyPalette(), clamp(), clearPalette(), DEFAULT_PALETTE, DEFAULT_THEME_ID, derivedPalette() (+12 more)

### Community 2 - "pipeline.rs"
Cohesion: 0.09
Nodes (71): a_big_live_transcript_is_read_in_bounded_rounds(), a_session_that_ended_while_closed_ends_at_its_last_activity(), agent(), agents_whose_session_ended_while_closed_are_disconnected_on_restart(), append(), catch_up_events_not_emitted_to_feed(), catch_up_rounds_with_a_tick_between_them_do_not_notify(), chosen_color_is_saved_and_sent() (+63 more)

### Community 3 - "manager.rs"
Cohesion: 0.06
Nodes (84): full_palette_shares_next_color_in_rotation(), PALETTE_SIZE, pick_color(), released_color_is_not_reused_immediately(), rotation_wraps_and_skips_used_colors(), sixteen_live_agents_get_distinct_colors(), COMPLETED_MS, DISCOVERED_MS (+76 more)

### Community 4 - "Button"
Cohesion: 0.12
Nodes (28): Button(), buttonVariants, Tooltip(), TooltipContent(), TooltipTrigger(), MonitorStatus, useMusic, AssetPanel() (+20 more)

### Community 5 - "NNNN. [DECISION TITLE]"
Cohesion: 0.40
Nodes (4): Consequences, Context, Decision, NNNN. [DECISION TITLE]

### Community 6 - "store.ts"
Cohesion: 0.06
Nodes (53): Decision, Decision, AGENTOPIA_PATTERN, patternById(), Facing, assetById(), assetAt(), cache (+45 more)

### Community 7 - "Skills and plugins"
Cohesion: 0.50
Nodes (3): Main skills, Project skills, Skills and plugins

### Community 8 - "SourceCtx"
Cohesion: 0.13
Nodes (13): classifies_claude_paths(), classify_path(), ClaudeAdapter, Launch, main_event(), PERMISSION_REASONS, seed_time(), Session (+5 more)

### Community 9 - "Fill-in prompt (agents-md-kit)"
Cohesion: 0.50
Nodes (3): Fill-in prompt (agents-md-kit), How to use, Prompt

### Community 17 - "0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first"
Cohesion: 0.40
Nodes (4): 0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first, Consequences, Context, Decision

### Community 18 - "App.tsx"
Cohesion: 0.10
Nodes (28): react, App(), Office(), REPLAY, ADR-0017, useMonitorStatus(), usePanel(), TooltipProvider() (+20 more)

### Community 19 - "opencode/mod.rs"
Cohesion: 0.11
Nodes (17): same_folder(), MessageRow, messages(), session(), display_name(), event(), MAX_ANSWERED, MAX_DEPTH (+9 more)

### Community 20 - "pixel-art/iso.ts"
Cohesion: 0.05
Nodes (48): Box, Origin, TILE, toWorld(), Turn, Ramp, expansionFloors, FloorMaterial (+40 more)

### Community 21 - "runtime.rs"
Cohesion: 0.08
Nodes (32): HookPaths, AGENTS_CHANGED, AgentsChanged, applied_hook_change_shows_at_once_and_keeps_the_last_hook_time(), CAPTURE_ENV, Control, SetColor, SetEnabled (+24 more)

### Community 22 - "Objective: Pixel-art redesign of the Agentic Office desktop GUI"
Cohesion: 0.22
Nodes (8): Apply the style throughout the GUI, Constraints, Context, Establish the visual style, Goal, Objective: Pixel-art redesign of the Agentic Office desktop GUI, Success Criteria, Tasks

### Community 24 - "gemini/tests.rs"
Cohesion: 0.06
Nodes (52): QUIET_END_MS, a_final_message_appended_again_does_not_revive_a_finished_subagent(), a_quiet_session_ends(), a_recent_session_at_startup_appears_live(), a_reply_with_plain_string_content_ends_the_turn(), a_subagent_file_nests_under_its_session(), agent(), an_approved_tool_that_runs_leaves_permission_required() (+44 more)

### Community 25 - "**Tasks**"
Cohesion: 0.06
Nodes (35): **Agent Character Design**, **Character Animations**, **Character Identity**, **Constraints**, **Context**, **Existing User Workflow**, **Goal**, **Hooks and Event Monitoring** (+27 more)

### Community 26 - "tailer.rs"
Cohesion: 0.14
Nodes (18): append(), appended_lines_are_read_once(), budget_splits_a_big_read_into_batches(), cursor_resume_skips_already_read_lines(), huge_line_is_handled(), hundred_byte_lines(), MAX_LINE_BYTES, missing_file_is_an_error_not_a_panic() (+10 more)

### Community 27 - "opencode/tests.rs"
Cohesion: 0.14
Nodes (47): a_child_session_nests_under_its_parent(), a_child_sessions_prompt_shows_on_the_child(), a_closed_database_is_not_opened_so_no_wal_files_are_created(), a_failed_read_is_tried_again_on_the_next_change(), a_failed_tool_shows_an_error(), a_finished_child_session_is_not_revived_by_a_rewritten_row(), a_grandchild_session_nests_two_deep(), a_hostile_plugin_payload_is_ignored() (+39 more)

### Community 28 - "AgentState"
Cohesion: 0.10
Nodes (21): AgentState, Architecting, Coding, Collaborating, Completed, Debugging, Delegating, Disconnected (+13 more)

### Community 29 - "AgentView"
Cohesion: 0.11
Nodes (23): frame(), useShown(), event(), view(), AgentList(), AgentRow, countNodes(), findNode() (+15 more)

### Community 30 - "collection-models.ts"
Cohesion: 0.10
Nodes (36): arm(), back(), box(), cabinet(), cart(), cushion(), cushionTops, decor (+28 more)

### Community 31 - "tests.rs"
Cohesion: 0.08
Nodes (77): a_tool_only_the_rollout_reports_still_shows_in_a_hooked_session(), adapter_names_its_harness_and_folders(), agent(), append(), codex(), codex_agents(), codex_exit_ends_sessions_in_its_folder(), codex_home_from_process_env_is_watched() (+69 more)

### Community 32 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+10 more)

### Community 33 - "tauri.conf.json"
Cohesion: 0.08
Nodes (23): app, security, windows, build, beforeBuildCommand, beforeDevCommand, devUrl, frontendDist (+15 more)

### Community 34 - "EventKind"
Cohesion: 0.13
Nodes (15): EventKind, AgentRenamed, ModeChanged, PermissionRequested, PromptSubmitted, SessionEnded, SessionStarted, StatusChanged (+7 more)

### Community 35 - "classify.rs"
Cohesion: 0.16
Nodes (22): all_targets_are_redacted_and_bounded(), baseline_for_subagent_type(), check(), Classified, classifies_codex_agent_tools(), classifies_codex_and_opencode_tools(), classifies_known_tools(), classifies_opencode_tools() (+14 more)

### Community 36 - "transcript.rs"
Cohesion: 0.15
Nodes (27): agent_launch_is_recorded_with_type_and_description(), ai_title_renames_agent(), assistant_line(), ChildLaunch, compact_summary_is_not_a_prompt(), error_result_emits_tool_failed(), event(), interrupt_marker_ends_the_turn() (+19 more)

### Community 37 - "pixel-art/build.ts"
Cohesion: 0.09
Nodes (59): sheet(), assets(), assetSheet(), CHARACTERS, commands, contactSheet(), corridor(), crop() (+51 more)

### Community 38 - "Decision"
Cohesion: 0.13
Nodes (14): 0013. Central Operations Hub: one floor, three bands, a central corridor, Consequences, Context, Decision, Engineering is the largest room, Half walls and doorways, One floor, same projection, Seats (+6 more)

### Community 39 - "scene.ts"
Cohesion: 0.12
Nodes (21): Other flows, loadSprites(), Bounds, mapBounds(), screenToTile(), TILE_H, TILE_W, tileToScreen() (+13 more)

### Community 40 - "compilerOptions"
Cohesion: 0.25
Nodes (7): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, skipLibCheck, include

### Community 41 - "default.json"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

### Community 42 - "gemini/mod.rs"
Cohesion: 0.15
Nodes (10): event(), FileCtx, GeminiAdapter, identity(), is_chat_file(), MAX_HEADER_BYTES, parse_line(), Session (+2 more)

### Community 43 - "pipe_server.rs"
Cohesion: 0.16
Nodes (24): capture_names_the_event_of_every_harness(), connect(), event_name(), handle(), HookMessage, malformed_or_unknown_harness_is_dropped(), oversized_message_is_dropped(), parse_message() (+16 more)

### Community 44 - "repo.rs"
Cohesion: 0.09
Nodes (33): session_key(), a_follow_change_shows_at_once(), add_session(), count(), Cursor, cursor_round_trip(), Db, duplicate_dedupe_key_is_rejected() (+25 more)

### Community 45 - "AgentView"
Cohesion: 0.10
Nodes (22): M5 Task 8: Session History and replay, Task 2: Event model, time parsing, redaction, Commands, Parts, advance(), dueUntil(), GAP_SKIP_MS, ReplayFrame (+14 more)

### Community 51 - "OfficeView.tsx"
Cohesion: 0.05
Nodes (42): ADR-0018, bubbleFor(), BubbleKind, HANDOFF_MS, iconFor(), INDICATOR, TALK_CYCLE_MS, base (+34 more)

### Community 52 - "HistoryView.tsx"
Cohesion: 0.15
Nodes (17): Table(), TableBody(), TableCell(), TableHead(), TableHeader(), TableRow(), formatDuration(), HistoryRow (+9 more)

### Community 53 - "node-shim.d.ts"
Cohesion: 0.50
Nodes (3): node:fs, node:process, node:zlib

### Community 54 - "default.test.ts"
Cohesion: 0.18
Nodes (14): AREAS, blocked(), body, covers(), crosses(), Dir, edgesAt(), isSeat() (+6 more)

### Community 55 - "Db"
Cohesion: 0.18
Nodes (7): batch_after_panic_still_commits(), batch_commits_its_writes(), Db, migrate(), migrate_is_idempotent(), migration_2_repairs_zero_start_and_lost_end(), MIGRATIONS

### Community 56 - "hooks_json.rs"
Cohesion: 0.16
Nodes (32): add_hooks(), check_shape(), COMMAND, CONTEXT, crlf_bom_and_four_space_files_round_trip(), detect(), EditError, NotRoundTrip (+24 more)

### Community 57 - "furniture.ts"
Cohesion: 0.06
Nodes (125): M3a Task 2: Style guide and style sample — GATE, Milestone 10 (prompt-05: floor-plan office, continuous themed walls, walkways, room props, 2026-11-27), Milestone 8 (prompt-03, 2026-11-26), Tiles and the map, along(), along13(), arcade(), armchair() (+117 more)

### Community 58 - "catalog.ts"
Cohesion: 0.04
Nodes (98): ASSET_BY_ID, ASSET_SPEC, assetOfGid(), ASSETS, bothJoinGid(), collectionGroups, cornerJoinGid(), endGid() (+90 more)

### Community 59 - "screens.ts"
Cohesion: 0.12
Nodes (21): MON, screenQuad(), WORKSTATION_MONITORS, bbox(), content(), drawScreen(), faceQuad(), FRAMES (+13 more)

### Community 60 - "OfficeFiles.tsx"
Cohesion: 0.06
Nodes (88): Milestone 15 (prompt-10: office management, autosave, backgrounds, smoke, trackpad, 2026-11-28), Decision, How the parts connect, useOfficeLayout(), ContextMenu(), ContextMenuContent(), ContextMenuItem(), ContextMenuSeparator() (+80 more)

### Community 61 - "backgrounds.ts"
Cohesion: 0.04
Nodes (65): M5 Task 11: Custom office layouts, 0021. The Agentopia background: a logo theme's gradient, particles and click sparkles, saved with the office, Consequences, Context, Decision, pixi.js@^8.23.0, pixi.js, Backdrop (+57 more)

### Community 62 - "sprites.ts"
Cohesion: 0.12
Nodes (17): Anims, CLAUDE, cut(), loadAllSprites(), rgb(), robotJsons, robotPath(), robotPngs (+9 more)

### Community 63 - "pixel-art/palette.ts"
Cohesion: 0.05
Nodes (79): vitest, doorTiles(), someoneAt(), STEP, AsepriteJson, Rect, Tag, CODEX (+71 more)

### Community 64 - "AssetPanel.tsx"
Cohesion: 0.05
Nodes (64): Pattern, Tint, BACKGROUND_SECTIONS, BackgroundSection, FACING_ORDER, FAMILY_WORDS, Field(), firstView() (+56 more)

### Community 65 - "Decision"
Cohesion: 0.17
Nodes (11): 0011. A larger office with ten departments and forty desks, Consequences, Context, Decision, Fourteen appended tiles, Required rooms and fallback, Rest split, Size, floor and desks (+3 more)

### Community 66 - "logoCore.ts"
Cohesion: 0.13
Nodes (23): AgentopiaLogo(), AgentopiaLogoProps, BACKDROPS, EdgeFade, edgeFade(), EmitPreset, EmitRuntime, FxPreset (+15 more)

### Community 67 - "hook_relay.rs"
Cohesion: 0.16
Nodes (18): bad_harness_name_sends_nothing(), busy_pipe_is_retried_then_delivered(), delivers_payload_to_test_pipe(), finish(), no_server_exits_zero_under_300ms(), now_ms(), open_stdin_is_cut_by_the_watchdog(), oversized_payload_is_not_sent() (+10 more)

### Community 68 - "watcher.rs"
Cohesion: 0.20
Nodes (8): debounce(), DEBOUNCE_MS, is_watched_file(), opencode_database_and_its_wal_are_watched(), spawn(), watched_files_are_transcripts_meta_and_session_files(), watcher_reports_new_jsonl_file(), WatcherHandle

### Community 69 - "icon.ts"
Cohesion: 0.12
Nodes (18): ADR-0023, BACKGROUNDS, appIco(), appIcon(), downscale(), encodeIco(), GLYPH, glyphCells() (+10 more)

### Community 70 - "opencode_target"
Cohesion: 0.09
Nodes (28): BACKUPS_KEPT, cleanup_paths(), cleanup_paths_come_from_the_environment(), CMD_SPECIAL, codex_target(), codex_target_names_the_seven_events(), copy_relay(), hook_command() (+20 more)

### Community 71 - "commands.rs"
Cohesion: 0.10
Nodes (32): a_png_with_huge_declared_sides_is_refused_before_decoding(), apply_hooks(), check_icon_size(), check_signatures_text(), explorer_exe(), get_monitor_status(), get_recent_events(), get_replay() (+24 more)

### Community 72 - "scene.ts"
Cohesion: 0.05
Nodes (66): Decision, Background, DEFAULT_TSJ, Interaction, tileMeta(), FOOTPRINT, FORMAT_VERSION, Json (+58 more)

### Community 73 - "effects.ts"
Cohesion: 0.20
Nodes (14): disc(), effectFrames(), PARTICLES, POP, POP_TEXT, popFrames(), popText(), PUFF (+6 more)

### Community 74 - "codex/mod.rs"
Cohesion: 0.10
Nodes (12): CodexAdapter, hook_event(), inside(), is_rollout(), MAX_FIRST_LINE_BYTES, MAX_HOOK_ENDED, norm(), read_identity() (+4 more)

### Community 75 - "music/player.ts"
Cohesion: 0.07
Nodes (11): createMusicStore(), cycle, LoopMode, MusicRoute, MusicState, routeGain(), FakeAudio, Track (+3 more)

### Community 76 - "color.ts"
Cohesion: 0.23
Nodes (16): clamp(), composite(), contrastOklch(), contrastRatio(), hexToOklch(), inSrgbGamut(), linearToOklab(), linearToSrgb() (+8 more)

### Community 77 - "Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24"
Cohesion: 0.20
Nodes (10): Milestone 1 — App foundation, monitoring engine, Claude Code (spec Phases 1–4, 9 data, part of 10) — DONE 2026-11-24, Task 11: Docs, live verification, check-in, Task 1: Scaffold, logging, Task 3: Storage, Task 4: Activity classifier, Task 5: FSM, colors, agent manager, Task 6: Claude Code parsers (pure functions), Task 7: Tailer, config-dir discovery, watcher (+2 more)

### Community 78 - "backend.ts"
Cohesion: 0.08
Nodes (41): M4a Task 5: Integrations screen: hook setup, Task 10: M1 interface (Active Agents, Hierarchy, Details, Activity Feed), Milestone 11 (prompt-06: GUI visual hierarchy, 2026-11-27), Alert(), alertVariants, Input(), applyHooks(), connectBackend() (+33 more)

### Community 79 - "Milestone 4 — Hook system and more harness adapters (spec Phases 2 hooks, 3 completion, 11)"
Cohesion: 0.18
Nodes (11): M4a Task 10: Docs, live checks, check-in, M4a Task 1: Hook relay binary, M4a Task 2: Pipe server, capture mode, hook routing, M4a Task 3: Byte-preserving `hooks.json` editor, M4a Task 4: Installer, IPC commands, hook status, M4a Task 6: Codex rollout parser, M4a Task 7: Codex adapter (passive) and runtime wiring, M4a Task 8: LIVE GATE — real `hooks.json`, trust, capture (+3 more)

### Community 80 - "db.rs"
Cohesion: 0.12
Nodes (18): FILETIME_TO_UNIX_S, FILETIME_UNIX_EPOCH, LiveSession, parse_session_file(), session_file_needs_pid_and_session_id(), session_file_parses_fields(), session_file_reads_waiting_reason(), BUSY_TIMEOUT (+10 more)

### Community 81 - "desktop.rs"
Cohesion: 0.05
Nodes (48): APP_ICON_FILE, APP_ICON_MAX_BYTES, APP_ICON_MAX_SIDE, apply_icon(), apply_saved_icon(), autostart_command(), autostart_command_quotes_the_path(), Bounds (+40 more)

### Community 82 - "Art style guide"
Cohesion: 0.20
Nodes (10): Art style guide, Browsing the art library, Light, My Office asset collection, My Office effects and backgrounds (prompt-10), Observed and inferred, Outline, Palette (+2 more)

### Community 83 - "**Objective: UI Sound Integration and Animated Sidebar Logo Customization**"
Cohesion: 0.18
Nodes (10): **1. General UI Sound Integration**, **2. Office Builder Sandbox Sound Integration**, **3. Animated Sidebar Logo**, **4. Logo Theme Customization**, **Constraints**, **Context**, **Goal**, **Objective: UI Sound Integration and Animated Sidebar Logo Customization** (+2 more)

### Community 84 - "office.test.ts"
Cohesion: 0.15
Nodes (19): area(), areaTiles(), blocked(), body, BREAK_SEATS, covers(), crosses(), Dir (+11 more)

### Community 85 - "**Tasks**"
Cohesion: 0.14
Nodes (13): **1. Sprite Alignment and Furniture Orientation**, **2. Department Wall Improvements**, **3. Walkway and Floor Sprite Improvements**, **4. Additional Furniture and Asset Creation**, **5. Office Layout Consistency**, **6. Space Utilization**, **7. Visual Planning and Placement Validation**, **Constraints** (+5 more)

### Community 86 - "**Tasks**"
Cohesion: 0.11
Nodes (17): **10. Final Integration and Validation**, **1. Multi-Agent Planning and Execution**, **2. Office Walls and Partitions**, **3. Agent Selection and Camera Tracking**, **4. Remove Potted Plants**, **5. Sprite Sheets and Isometric Facing Directions**, **6. Library Department — Exploration**, **7. Furniture Placement and Layout Consistency** (+9 more)

### Community 87 - "identity.ts"
Cohesion: 0.17
Nodes (12): Milestone 16 (prompt-11: sub-agents as task-based robots, 2026-11-28), Characters, Reference robots, Glossary, Words on screen, PatternId, characterFor(), CharacterId (+4 more)

### Community 88 - "Decision"
Cohesion: 0.15
Nodes (12): 0012. Half walls, a library visit for exploration, and a follow camera, Collapsible helpers in the sidebar, Consequences, Context, Decision, Facing coverage, Half walls replace glass, No potted plants on the floor (+4 more)

### Community 89 - "SandboxScene"
Cohesion: 0.11
Nodes (5): loadImage(), SandboxCanvas(), SandboxScene, Ghost, RoomDraft

### Community 90 - "**Objective: Redesign the Default Isometric Office**"
Cohesion: 0.20
Nodes (9): **1. Visualization and Layout Planning**, **2. Office Redesign**, **3. Default Office Configuration**, **Constraints**, **Context**, **Goal**, **Objective: Redesign the Default Isometric Office**, **Success Criteria** (+1 more)

### Community 91 - "layouts.rs"
Cohesion: 0.09
Nodes (36): delete_office(), layouts_dir(), list_layouts(), list_offices(), offices_dir(), open_layouts_folder(), read_layout(), read_office() (+28 more)

### Community 92 - "Tasks"
Cohesion: 0.14
Nodes (13): Builder layout, Context, Controls, Empty state, Goal, Load office, New office modal, Objective: My Office sandbox UI/UX enhancement (+5 more)

### Community 93 - "rollout.rs"
Cohesion: 0.16
Nodes (31): all(), call_ended(), call_started(), code_mode_cell_is_processing_and_nested_items_are_pairs(), command_item_failure_marks_tool_failed(), end_kind(), event(), FORK_ID (+23 more)

### Community 94 - "export-library.py"
Cohesion: 0.17
Nodes (14): action(), animation_strips(), card(), catalog_page(), crop(), display_name(), export(), main() (+6 more)

### Community 95 - "CLAUDE.md"
Cohesion: 0.22
Nodes (8): Commands, Docs, Keeping this file small, Project, Rules, Setup, Structure, Where things go

### Community 96 - "Milestone 5 — Desktop features, history and replay, QA (spec Phases 10, 12, 13)"
Cohesion: 0.14
Nodes (14): M5 Task 0: Close M4 (no code), M5 Task 10: Change an agent's color, M5 Task 12: Installer, uninstall cleanup, release build, M5 Task 13: Soak driver, M5 Task 14: Docs, final review, fix pass, live checks, soak, check-in, M5 Task 1: History data fixes, M5 Task 2: Tailer read budget, M5 Task 3: Desktop shell: one instance, tray, close to tray, start hidden, app icon (+6 more)

### Community 97 - "**Tasks**"
Cohesion: 0.14
Nodes (13): **1. Performance Investigation**, **2. Application-Wide Optimization**, **3. Security Hardening**, **4. Office Builder Sound Effects**, **5. Office Builder Wall Placement**, **6. Walls Category Organization**, **7. Testing and Validation**, **Constraints** (+5 more)

### Community 98 - "settings.rs"
Cohesion: 0.15
Nodes (17): valid_name(), AppSettings, crate::notify::NotifyPrefs, DEFAULT_LAYOUT, known_layout(), layout_can_be_an_office_saved_from_my_office(), layout_is_default_or_a_layout_name(), LAYOUT_KEY (+9 more)

### Community 99 - "createLogoCanvas"
Cohesion: 0.18
Nodes (9): createLogoCanvas(), draw(), drawParticle(), spawn(), step(), EFFECT_LABELS, isBehindLayer(), renderPNG() (+1 more)

### Community 100 - "tiles.ts"
Cohesion: 0.07
Nodes (46): Rulings, Milestone 9 (Central Operations Hub, planned 2026-11-26), WallFitting, tiles, drawModel(), doorFrame(), expansionWalls, Category (+38 more)

### Community 101 - "notify.rs"
Cohesion: 0.13
Nodes (25): all_fifty_in_use_gives_a_numbered_repeat(), CODENAMES, is_codename(), pick(), picks_a_free_name_and_the_seed_decides_which(), recognises_its_own_names_only(), a_permission_prompt_right_after_a_failure_notice_still_notifies(), ALL (+17 more)

### Community 103 - "Decision"
Cohesion: 0.15
Nodes (12): 0014. Floor-plan office: continuous themed walls, walkways and room props, Consequences, Context, Decision, Floors and walkways, The floor plan's shape, the same seats, The wall band is solid, Tiles are append-only (+4 more)

### Community 105 - "opencode-plugin.js"
Cohesion: 0.38
Nodes (5): forward(), FORWARDED, RENAMED, send(), text()

### Community 106 - "install.rs"
Cohesion: 0.09
Nodes (36): detect(), Detected, detects_config_folders_per_harness(), find_npm(), find_program(), finds_program_in_a_well_known_install_folder(), finds_program_on_path(), found_for() (+28 more)

### Community 107 - "Which skill for which task"
Cohesion: 0.25
Nodes (7): Bugs and checking, Code review, Frontend and UI/UX, Help and reference, Planning and building, Which skill for which task, Writing and communication

### Community 108 - "path"
Cohesion: 0.16
Nodes (10): claude_config_dirs(), config_dirs_dedupe_same_canonical_path(), config_dirs_include_orca_profiles(), existing_unique_dirs(), mkdir(), watch_roots(), watch_roots_dedupe_junctioned_projects(), watch_roots_list_existing_projects_and_sessions() (+2 more)

### Community 109 - "**Objective: Improve the Overall GUI Design and Visual Hierarchy**"
Cohesion: 0.20
Nodes (9): **1. Overall Layout and Structure**, **2. Visual Design and Hierarchy**, **3. Page and Component Improvements**, **4. Design Consistency**, **Context**, **Goal**, **Objective: Improve the Overall GUI Design and Visual Hierarchy**, **Success Criteria** (+1 more)

### Community 110 - "agentic-office-hook.rs"
Cohesion: 0.12
Nodes (11): BUSY_RETRY_EVERY, BUSY_RETRY_FOR, ERROR_PIPE_BUSY, now_ms(), open(), relay(), WATCHDOG, MAX_MESSAGE_BYTES (+3 more)

### Community 111 - "buttonCore.ts"
Cohesion: 0.12
Nodes (14): BTN, ButtonCore, ButtonStyle, Colours, createButtonCanvas(), draw(), face(), inShape() (+6 more)

### Community 112 - "summarize_command"
Cohesion: 0.25
Nodes (11): collapses_newlines(), keeps_harmless_commands(), MAX_CHARS, redacts_bearer_token(), redacts_every_common_secret_shape(), redacts_known_key_prefixes(), SECRET_PATTERNS, secrets() (+3 more)

### Community 113 - "Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)"
Cohesion: 0.13
Nodes (15): M3a Task 1: Art tool core, M3a Task 3: Exporters and placeholder assets, M3a Task 4: Pixi, iso math, Tiled loader, M3a Task 5: Navigation and reservations, M3a Task 6: Depth, layers, camera, M3a Task 7: Activity map and character controller, M3a Task 8: Office view, M3b Task 1: Tileset and furniture (+7 more)

### Community 114 - "docs/README.md"
Cohesion: 0.12
Nodes (9): Data flow, Architecture overview, External services, Security, Build, Deploy, Replace an Agentic Office installation, Uninstall (+1 more)

### Community 115 - "SettingsView.tsx"
Cohesion: 0.08
Nodes (35): @base-ui/react, cn, Badge(), badgeVariants, Card(), Checkbox(), SelectContent(), SelectItem() (+27 more)

### Community 116 - "Testing"
Cohesion: 0.20
Nodes (9): Desktop GUI visual checks, Hand-run checks on this computer, Live checks (each milestone), M5 closeout checks, Office checks (milestone 3), Sandbox uninstall (milestone 5), Soak test (milestone 5), Testing (+1 more)

### Community 117 - "default.ts"
Cohesion: 0.15
Nodes (14): AREAS, COL_WINDOWS, colTheme(), defaultSpec(), DOOR, Facing, H, Rect (+6 more)

### Community 118 - "model.rs"
Cohesion: 0.16
Nodes (13): ActivityStatus, Failed, Pending, Started, Succeeded, agent_key(), agent_key_joins_parts(), AgentEvent (+5 more)

### Community 119 - "Progress ledger — plan: .claude/plan/agentic-office-plan.md"
Cohesion: 0.08
Nodes (22): After the M4b check-in (user: "what to fix first" → proceed with 1–3), Final review (fresh reviewer, opus): With fixes — 0 critical, 5 important, 10 minor (6 probes reproduced the bugs), M5 closeout follow-up (2026-11-26), M5 final review: fix pass record (Claude), M5 last live checks (Claude, 2026-11-25, installed release build of 20:33), M5 takeover after the final review, Milestone 17 (prompt-14: My office becomes the only bundled Default office, 2026-11-30), Milestone 18 (prompt-17: title screen, 2026-12-01) (+14 more)

### Community 120 - "agentopia-logo.js"
Cohesion: 0.14
Nodes (14): BACKDROPS, BACKGROUNDS, createAgentopiaLogo(), createBackground(), createLogoCanvas(), draw(), drawParticle(), spawn() (+6 more)

### Community 121 - "**Tasks**"
Cohesion: 0.11
Nodes (17): **1. Agent and Environment Interaction**, **2. Directional Sprites and Animations**, **3. Office Layout and Department Organization**, **4. State-Based Agent Activities**, **5. Agent Communication**, **6. Office Navigation**, **7. User-Friendly Terminology**, **8. Agent Naming and Visual Identity** (+9 more)

### Community 122 - "CharacterController"
Cohesion: 0.29
Nodes (3): CharacterController, run(), Tile

### Community 123 - "office.ts"
Cohesion: 0.17
Nodes (16): Milestone 12 (prompt-07: square Default office, 2026-11-27), WallTheme, AREAS, COL_WINDOWS, colTheme(), Facing, frontTheme(), H (+8 more)

### Community 124 - "prompt05.test.ts"
Cohesion: 0.16
Nodes (11): LANE_ROW, WING_LANE_ROW, floorKind(), halfWalls, name(), Piece, ROOM, roomAt() (+3 more)

### Community 125 - "**Objective: UI Improvements and Local AI Harness Integration**"
Cohesion: 0.20
Nodes (9): **1. Settings UI and Office Layout Management**, **2. Global Pixelated Cursor**, **3. Local AI Harness Integration and Installation**, **Constraints**, **Goal**, **Objective: UI Improvements and Local AI Harness Integration**, **Open Questions**, **Success Criteria** (+1 more)

### Community 126 - "Multi-Agent Orchestration"
Cohesion: 0.07
Nodes (28): 1. Sidebar Navigation, 2. Office Creation and Customization, 3. Asset Library and In-Game Side Panel, 4. Tile-Based Placement System, 5. Placement Preview and Controls, 6. Existing Asset Manipulation, 7. Office Management and Persistence, Constraints (+20 more)

### Community 127 - "0015. A square Default office is the default; the 40×26 office stays as the Built-in office"
Cohesion: 0.13
Nodes (12): 0015. A square Default office is the default; the 40×26 office stays as the Built-in office, Consequences, Context, Decision, 0020. Built-in offices and layouts-folder offices are picked on the My Office page, Consequences, Context, Decision (+4 more)

### Community 128 - "super"
Cohesion: 0.23
Nodes (13): meta_parses_tool_use_id_depth_finished(), parse_subagent_meta(), SubagentMeta, read_meta(), a_message_quoting_a_path_loses_the_user_name(), a_path_under_home_starts_at_the_tilde(), a_sibling_or_other_folder_is_unchanged(), HOME (+5 more)

### Community 129 - "0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter"
Cohesion: 0.40
Nodes (4): 0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter, Consequences, Context, Decision

### Community 130 - "parse_rfc3339_ms"
Cohesion: 0.39
Nodes (7): days_from_civil(), days_in_month(), parse_rfc3339_ms(), parses_epoch(), parses_leap_day(), parses_millis_and_offset(), rejects_invalid()

### Community 131 - "preview"
Cohesion: 0.25
Nodes (19): a_file_that_only_quotes_the_marker_is_not_ours(), a_plugin_file_we_did_not_write_is_never_touched(), an_old_plugin_version_is_partial_and_repair_rewrites_it(), apply(), backup(), edited(), hook_info(), HookAction (+11 more)

### Community 132 - "hook.rs"
Cohesion: 0.18
Nodes (15): Hook, HookKind, Permission, PostTool, PreTool, SessionEnd, SessionStart, SubagentStart (+7 more)

### Community 134 - "layout.ts"
Cohesion: 0.14
Nodes (9): DWELL_MS, run(), DEFAULT_MAP, errorsOf(), Json, tsj, validateLayout(), MAX_SIDE (+1 more)

### Community 135 - "controller.ts"
Cohesion: 0.23
Nodes (11): Activity, activityFor(), EXPLORE, IDLE_PLACES, ScreenKind, TABLE, URGENT, EXIT_MS (+3 more)

### Community 136 - "dependencies"
Cohesion: 0.11
Nodes (23): dependencies, @base-ui/react@1.9.0, class-variance-authority@0.7.1, cn@0.5.2, @fontsource-variable/inter@5.3.0, @lobehub/icons-static-svg@1.106.0, lucide-react@1.77.0, react@^19.1.0 (+15 more)

### Community 137 - "0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine"
Cohesion: 0.40
Nodes (4): 0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine, Consequences, Context, Decision

### Community 138 - "astar.ts"
Cohesion: 0.31
Nodes (6): DIRS, findPath(), Grid, Heap, reachableFrom(), step()

### Community 139 - "Docs"
Cohesion: 0.25
Nodes (8): API, Architecture, Art, Database, Docs, Guides, Other, Plans

### Community 142 - "Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26)"
Cohesion: 0.29
Nodes (7): Accepted limits, File changes, Floor plan (final), Milestone 9 — Central Operations Hub: one floor, three bands, a central corridor (planned 2026-11-26), Tasks, Ten agents (one writer per file), What is already true (checked, 2026-11-26)

### Community 144 - "Harness"
Cohesion: 0.25
Nodes (6): Harness, ClaudeCode, Codex, GeminiCli, Generic, OpenCode

### Community 145 - "**Objective: Fix Agent Sprite Seating and Rendering Order**"
Cohesion: 0.33
Nodes (5): **Context**, **Goal**, **Objective: Fix Agent Sprite Seating and Rendering Order**, **Success Criteria**, **Tasks**

### Community 146 - "HookState"
Cohesion: 0.33
Nodes (6): HookInfo, HookState, Installed, NotInstalled, Partial, Unreadable

### Community 147 - "Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)"
Cohesion: 0.33
Nodes (6): M6 Phase 1 — static art, then STOP, M6 Phase 2 — office behaviour, M6 Phase 3 — identity, M6 Phase 4 — words, M6 Phase 5 — docs, checks, live, review, Milestone 6 — prompt-02: office, characters, seating, words (spec `prompts/prompt-02.md`)

### Community 148 - "office/tiled.ts"
Cohesion: 0.15
Nodes (20): map(), setup(), officeTestMapJson(), openMapJson(), testMapJson(), testTilesetJson, area(), AREA_IDS (+12 more)

### Community 149 - "Characters"
Cohesion: 0.33
Nodes (6): Characters, Facing coverage (prompt-03), Indicators and chat bubbles, The Claude mascot (unchanged), The other characters, tagFor()

### Community 150 - "0022. The app icon can be changed at runtime: window and tray, from a PNG in the app data folder"
Cohesion: 0.40
Nodes (4): 0022. The app icon can be changed at runtime: window and tray, from a PNG in the app data folder, Consequences, Context, Decision

### Community 151 - "replay.ts"
Cohesion: 0.19
Nodes (11): at(), CAST, DEMO, MODELS, NAMES, replayFrame(), ReplayKind, Script (+3 more)

### Community 152 - "Reservations"
Cohesion: 0.33
Nodes (5): Reservations, Spot, AreaId, OfficeMap, SpotRole

### Community 153 - "logoTheme.ts"
Cohesion: 0.27
Nodes (7): createLogoThemeStore(), LOGO_THEME_APP_KEY, LOGO_THEME_KEY, LogoThemeState, storedApplyToApp(), storedTheme(), LOGO_THEMES

### Community 154 - "ActivityFeed.tsx"
Cohesion: 0.05
Nodes (49): Architecture, As built, API conventions, Events, Hook pipe, lucide-react, Integration, ActivityStatus (+41 more)

### Community 155 - "Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part)"
Cohesion: 0.40
Nodes (5): Milestone 2 — Passive permission and waiting, Integrations screen (spec Phases 2, 10 and 11 in part), Task 1: Waiting and permission from the session file, Task 2: Integrations status (backend), Task 3: Integrations screen, Task 4: Docs, live checks, review, check-in

### Community 156 - "titleScreen.ts"
Cohesion: 0.20
Nodes (13): createTitleScreenStore(), isRecord(), loadPrefs(), normalizePrefs(), numberField(), ParticleLayer, savePrefs(), snap() (+5 more)

### Community 157 - "**Objective: Agentopia Title Screen and Customization Settings**"
Cohesion: 0.18
Nodes (10): **1. Title Screen Implementation**, **2. Title Screen Customization Settings**, **3. Visual Customization**, **Context**, **Goal**, **Motion**, **Objective: Agentopia Title Screen and Customization Settings**, **Particles and Effects** (+2 more)

### Community 158 - "package.json"
Cohesion: 0.07
Nodes (28): devDependencies, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5, @tauri-apps/cli@^2, @types/react@^19.1.8, @types/react-dom@^19.1.6, typescript@~6.0.3, vite@^8.0.16 (+20 more)

### Community 159 - "0025. The logo theme colours the whole app through one set of CSS tokens"
Cohesion: 0.40
Nodes (4): 0025. The logo theme colours the whole app through one set of CSS tokens, Consequences, Context, Decision

### Community 160 - "0003. Agent state lives in the Rust backend; the UI sees only the unified format"
Cohesion: 0.40
Nodes (4): 0003. Agent state lives in the Rust backend; the UI sees only the unified format, Consequences, Context, Decision

### Community 161 - ".new"
Cohesion: 0.29
Nodes (7): Env, hook_info_reports_partial_and_missing_relay(), keeps_last_three_backups(), missing_relay_is_reported_and_nothing_written(), relay_copy_skipped_when_identical(), remove_all_removes_only_our_codex_hooks_and_plugin(), remove_restores_original_bytes()

### Community 162 - "prompt03.test.ts"
Cohesion: 0.24
Nodes (10): DOOR, covers(), Dir, name(), placed, prop(), reachable(), spec (+2 more)

### Community 163 - "appIcon.ts"
Cohesion: 0.21
Nodes (14): APP_ICON_SIZE, AppIconFit, appIconFit(), cache, clipRoundedSquare(), compose(), iconCanvas(), renderAppIconPNG() (+6 more)

### Community 164 - "decisions/README.md"
Cohesion: 0.13
Nodes (11): 0002. Passive monitoring first; hooks are an opt-in upgrade, Consequences, Context, Decision, 0016. My Office is a separate sandbox; its saved offices are Tiled `.tmj` files in `offices\`, Consequences, Context, 0026. Wall pieces share tiles with furniture (+3 more)

### Community 165 - "0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended"
Cohesion: 0.40
Nodes (4): 0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended, Consequences, Context, Decision

### Community 166 - "**Tasks**"
Cohesion: 0.15
Nodes (12): **1. Saved Office Management**, **2. Office Creation Modal Redesign**, **3. Asset Placement Particle Animation**, **4. Automatic Office Saving**, **5. Assets Side Panel Redesign**, **6. Animated and Customizable Backgrounds**, **7. Trackpad Scrolling and Viewport Stability**, **Context** (+4 more)

### Community 167 - "logoMark.ts"
Cohesion: 0.29
Nodes (7): LOGO, cache, LogoMarkFit, logoMarkFit(), logoMarkURL(), ctx, renders

### Community 168 - "EventSource"
Cohesion: 0.22
Nodes (8): EventSource, Database, Hook, Plugin, Process, SessionFile, Transcript, serializes_ipc_shape()

### Community 169 - "Database schema"
Cohesion: 0.40
Nodes (4): Database schema, Retention, Rules, Tables

### Community 170 - "**Objective: Redesign Agent Character Sprites and Sub-Agent Variants**"
Cohesion: 0.20
Nodes (9): **1. Primary Agent Character Assignment**, **2. Sub-Agent Character Assignment**, **3. Task-Based Robot Variant Assignment**, **Context**, **Goal**, **Objective: Redesign Agent Character Sprites and Sub-Agent Variants**, **Open Questions**, **Success Criteria** (+1 more)

### Community 171 - "unified_diff"
Cohesion: 0.22
Nodes (9): edit_script(), Op, Added, Removed, Same, unified_diff(), unified_diff_marks_added_lines_with_context(), check_real_codex_hooks_install() (+1 more)

### Community 173 - "0005. Office art is code; the office is drawn with PixiJS from the unified format only"
Cohesion: 0.40
Nodes (4): 0005. Office art is code; the office is drawn with PixiJS from the unified format only, Consequences, Context, Decision

### Community 175 - "Setup"
Cohesion: 0.40
Nodes (4): AI agent skills, First run on a new computer, Graphify (optional): a knowledge graph of the code, Setup

### Community 177 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, art, build, dev, preview, tauri, test

### Community 180 - "Agentic Office — Implementation Plan"
Cohesion: 0.11
Nodes (19): Agentic Office — Implementation Plan, As built, Context, Decisions made with the user, Global Constraints, Ground truth found on this machine (2026-11-24), Milestone 10 — prompt-05: floor-plan office, continuous themed walls, walkways, room props (2026-11-27), Milestone 11 — prompt-06: GUI visual hierarchy (2026-11-27) (+11 more)

### Community 183 - "**Objective: Replace Built-in Offices with a Custom Default Office**"
Cohesion: 0.33
Nodes (5): **Context**, **Goal**, **Objective: Replace Built-in Offices with a Custom Default Office**, **Success Criteria**, **Tasks**

### Community 190 - "Decision"
Cohesion: 0.20
Nodes (9): 0010. A character per model, codenames, five departments, and agents that sit, Activities, screens and bubbles, Codenames, Consequences, Context, Decision, Five departments, Researching (+1 more)

### Community 192 - "ClaudeFile"
Cohesion: 0.40
Nodes (5): ClaudeFile, Main, Meta, Session, Sub

### Community 195 - "0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall"
Cohesion: 0.50
Nodes (4): 0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall, Consequences, Context, Decision

### Community 197 - "0019. Integrations installs missing harnesses with the harness's own official installer"
Cohesion: 0.40
Nodes (4): 0019. Integrations installs missing harnesses with the harness's own official installer, Consequences, Context, Decision

### Community 199 - "0027. A title screen shows once at each visible launch, and its options live in localStorage"
Cohesion: 0.40
Nodes (4): 0027. A title screen shows once at each visible launch, and its options live in localStorage, Consequences, Context, Decision

### Community 200 - "0017. My Office rooms; a saved office can be the live office"
Cohesion: 0.50
Nodes (3): 0017. My Office rooms; a saved office can be the live office, Consequences, Context

### Community 201 - "0023. The bundled app icon is the golden "A" of the default logo theme"
Cohesion: 0.50
Nodes (4): 0023. The bundled app icon is the golden "A" of the default logo theme, Consequences, Context, Decision

### Community 202 - "Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)"
Cohesion: 0.50
Nodes (4): M7 Phase 1 — engine, M7 Phase 2 — art, M7 Phase 3 — docs and gates, Milestone 7 — a larger office: ten departments, forty desks (approved 2026-11-26)

### Community 203 - "0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it"
Cohesion: 0.50
Nodes (4): 0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it, Consequences, Context, Decision

### Community 204 - "0018. My Office saves by itself; saved offices can be edited and deleted; offices keep an animated background"
Cohesion: 0.50
Nodes (3): 0018. My Office saves by itself; saved offices can be edited and deleted; offices keep an animated background, Consequences, Context

## Knowledge Gaps
- **88 isolated node(s):** `Failed`, `Pending`, `Started`, `Succeeded`, `Inferred` (+83 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1500 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `pixel-art/palette.ts` to `sandbox.ts`, `theme/palette.ts`, `Button`, `layout.ts`, `store.ts`, `dependencies`, `office/tiled.ts`, `pixel-art/iso.ts`, `replay.ts`, `logoTheme.ts`, `ActivityFeed.tsx`, `titleScreen.ts`, `AgentView`, `package.json`, `prompt03.test.ts`, `appIcon.ts`, `pixel-art/build.ts`, `scene.ts`, `logoMark.ts`, `AgentView`, `OfficeView.tsx`, `HistoryView.tsx`, `default.test.ts`, `catalog.ts`, `OfficeFiles.tsx`, `backgrounds.ts`, `sprites.ts`, `AssetPanel.tsx`, `logoCore.ts`, `icon.ts`, `scene.ts`, `effects.ts`, `music/player.ts`, `backend.ts`, `office.test.ts`, `identity.ts`, `createLogoCanvas`, `buttonCore.ts`, `prompt05.test.ts`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `isoBox()` (e.g. with `Light` and `.poly()`) actually correct?**
  _`isoBox()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Failed`, `Pending`, `Started` to the rest of the system?**
  _88 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `sandbox.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.029860434923726063 - nodes in this community are weakly interconnected._
- **Why does `AgentView` connect `AgentView` to `0003. Agent state lives in the Rust backend; the UI sees only the unified format`, `CharacterController`, `controller.ts`, `layout.ts`, `Database schema`, `0005. Office art is code; the office is drawn with PixiJS from the unified format only`, `backend.ts`, `Milestone 3 — Office and characters (spec Phases 5–8, 9 visuals, 10 layout)`, `OfficeView.tsx`, `Agentic Office — Implementation Plan`, `office/tiled.ts`, `SettingsView.tsx`, `identity.ts`, `replay.ts`, `ActivityFeed.tsx`, `AgentView`, `Decision`, `CLAUDE.md`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `pipeline.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.08838185156045109 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.tsx` to `AssetPanel.tsx`, `logoCore.ts`, `Button`, `dependencies`, `scene.ts`, `empty.tsx`, `AgentView`, `backend.ts`, `SettingsView.tsx`, `HistoryView.tsx`, `OfficeView.tsx`, `ActivityFeed.tsx`, `OfficeFiles.tsx`, `AgentView`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._