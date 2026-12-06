# Project

Agentopia: a local-first Windows desktop app (Tauri 2, Rust backend, React UI) that finds the AI coding agents running on this computer, turns what they really do into one event stream, and shows every agent and subagent live as an animated mascot in an isometric pixel-art office. Spec: `prompts/prompt-01.md`. Milestones, tasks and rulings so far: `.claude/plan/`.

Invariants every change keeps:

- Harness files and databases are read-only input. Agentopia reads transcripts and session files, and writes only to its own data folder.
- Every agent state shown carries its evidence: `observed` or `inferred`. Unknown activity is `processing`. Agents and subagents exist only when a harness shows them.
- The UI and renderer consume only the unified format (`AgentEvent`, `AgentView`); harness formats stay inside `src-tauri/src/adapters/`.

This is the main instruction file for all AI agents. Claude Code loads it automatically. Codex and other agents reach it through `AGENTS.md`.

# Rules

Follow every file in `.claude/rules/`. Claude Code loads them automatically. Other agents: read them at the start of each task:

- `.claude/rules/plan-before-bigger-tasks.md`
- `.claude/rules/keep-it-simple.md`
- `.claude/rules/skills-and-plugins.md`
- `.claude/rules/git.md`
- `.claude/rules/check-work.md`
- `.claude/rules/plain-language.md`
- `.claude/rules/graphify.md`

# Docs

Read the doc a task needs before changing that area. Full map: `docs/README.md`.

- Architecture: `docs/architecture/overview.md`
- Data flow: `docs/architecture/data-flow.md`
- Decisions (ADRs): `docs/architecture/decisions/`. Do not undo a decision without a new ADR.
- API: `docs/api/README.md` (Tauri IPC commands and events; there is no HTTP API)
- Database: `docs/database/schema.md`
- Guides: `docs/guides/` (setup, testing, deploy, trailer)
- Glossary: `docs/glossary.md`

When code changes behavior, update the matching doc in the same change.

# Structure

```text
src/               # React + TypeScript UI (Vite, Zustand, Tailwind); talks to Rust only through src/ipc/
src-tauri/         # Rust backend: adapters, events, agent state machine, monitor, SQLite storage
src-tauri/src/bin/ # agentic-office-hook.exe: the hook relay (std only; ADR-0006)
src-tauri/tests/fixtures/  # Synthetic harness files for tests (never real transcripts)
prompts/           # Product spec
references/        # Office art reference images (all art follows them)
tools/pixel-art/   # Art as code: draws every tile, sprite, the office map and the app icon (docs/art/style-guide.md)
tools/soak/        # Soak test: 30 synthetic agents through the hook pipe, plus a CPU and memory sampler
trailer/           # Remotion launch trailer (own package; scenes, beat maps, storyboard; docs/guides/trailer.md)
website/           # Landing page + Office Builder demo for Vercel, built from src/ (docs/guides/website.md)
.claude/plan/      # Implementation plan (milestones, tasks) and progress ledger (rulings, results)
.claude/rules/     # Rules all agents follow (one topic per file)
.claude/skills/    # Project-only skills for Claude Code only
.agents/skills/    # Project-only skills, shared by all agents
docs/              # Architecture, API, database, guides
```

# Commands

```bash
# Dev
npm install                                    # once
npm run tauri dev                              # run the app; first run compiles Rust for several minutes

# Test
npm test                                       # UI unit tests (Vitest)
npm run build                                  # type-check and build the UI
npm run art                                    # redraw all pixel art and the office map (tools/pixel-art/ -> src/assets/)
cargo test --manifest-path src-tauri/Cargo.toml                         # backend tests
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings   # backend lint
```

# Setup

Windows 11 with Rust stable (MSVC), Node 24 and WebView2. Steps, app data paths and troubleshooting: `docs/guides/setup.md`.

# Where things go

This file is an index, not a manual. Keep only what agents need in every session.

| Content | Location |
|---|---|
| Project summary, structure, main commands | This file |
| Rules (how to work) | `.claude/rules/<topic>.md`, listed above |
| Skills (reusable workflows) | Global; which to use: `.claude/rules/skills-and-plugins.md`. Project-only skills: `.agents/skills/<name>/` (all agents) or `.claude/skills/<name>/` (Claude only) |
| Notes for one folder only | `<folder>/CLAUDE.md`, plus `<folder>/AGENTS.md` pointing to it |
| Architecture, API, database, guides, decisions | `docs/`, listed in `docs/README.md` |
| Claude Code hooks and settings | `.claude/settings.json` |
| Pointer for Codex and other agents | `AGENTS.md` (do not put content there) |

# Keeping this file small

- Hard limit: 200 lines for `AGENTS.md` and `CLAUDE.md`. Claude Code checks this after every edit (`.claude/hooks/check-claude-md.js`).
- Before adding a line, ask: does every agent need this in every session? If not, put it in the table's other locations.
- New rule: add a file to `.claude/rules/` and list it under Rules.
- New folder with its own conventions: add a `CLAUDE.md` inside that folder, and an `AGENTS.md` pointing to it.
- Link to details instead of copying them.
- Delete lines that are outdated or no longer true.
