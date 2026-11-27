# 0007. OpenCode is read from its database, with an optional plugin; other tools use the generic adapter

- Status: accepted
- Date: 2026-11-25

## Context

OpenCode 2.4 keeps everything in one SQLite database (`~/.local/share/opencode/opencode.db`, WAL) and writes no transcript files. The database holds sessions, child sessions, prompts, tool calls and turn ends, but no pending permission prompt. Gemini CLI is not installed on the development PC. DeepSeek's harness and Command Code have no adapter.

## Decision

- **OpenCode, passive.** The adapter opens the database read-only (`file:…?mode=ro`, URI flag, 200 ms busy timeout, never a PRAGMA), only while OpenCode has it open (a closed WAL database would get `-wal`/`-shm` files even from a read-only open), and reads what changed when `opencode.db` or `opencode.db-wal` changes. Tool calls come from assistant rows (older form) and `session_part` rows (OpenCode 2.4 while a message runs); both are rewritten in place, so the adapter keeps in-memory cursors on `time_updated`. Tests build their own synthetic database; the real one is never copied.
- **OpenCode plugin, opt-in.** For permission prompts, questions and busy/idle, the user can install `~/.config/opencode/plugins/agentic-office.js` from the Integrations screen after seeing the whole file. It is a file of our own (a marker line; a file without it is never touched), it runs our existing relay with ids and names only, and Remove deletes it. Same preview, token, backup and apply flow as ADR-0006.
- **Gemini CLI** is built from its source (chat recording files) and labelled unverified. No Gemini hooks.
- **Other tools (generic).** Any tool can send unified events with `agentic-office-hook generic`, checked strictly and inferred unless the sender says otherwise. Program names the user lists make running programs presence-only agents (processing, inferred).
- **Per-harness Follow switch.** A turned-off harness's events are dropped before storage and its live agents end; its adapter keeps running so turning it on again starts from the truth.

## Consequences

- OpenCode needs no setup to show sessions, subagents and tools; prompts need the plugin.
- OpenCode's plugin API changed between 1.x and 2 (default export `{id, setup}`); the plugin carries both forms. A future OpenCode change can again refuse it: OpenCode logs the refusal, and the Integrations row then shows no plugin events.
- Gemini CLI support is unproven until someone runs it.
- Presence agents say only that a program runs.
