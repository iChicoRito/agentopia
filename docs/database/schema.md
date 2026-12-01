# Database schema

- Database: SQLite (bundled with `rusqlite`), WAL mode, at `%APPDATA%\com.agenticoffice.desktop\agentic-office.db`. Only Agentopia writes it.
- Migrations: the `MIGRATIONS` list in `src-tauri/src/storage/mod.rs`. They run automatically at startup; `PRAGMA user_version` records how many have run.
  - 1: the tables below.
  - 2 (M5): index `agents(session_key)`; repairs rows written before two fixes: a session start stored as time 0 (untimed Claude meta lines) takes the session's first real event time, and a session end wiped by a later event is restored from the newest main-agent `session_ended` that no main-agent `session_started` followed.

## Tables

| Table | Purpose | Key relations |
|---|---|---|
| `sessions` | One row per harness session: harness, session id, workspace, model, title, start, last event, end. `ended_at` is set by the main agent's `session_ended` and kept through later events; only a main-agent `session_started` at or after it clears it (the session runs again) | `key` = `"{harness}:{session_id}"` |
| `agents` | Last known view of each agent; `view_json` holds the full `AgentView` (since prompt-02 with `name` = codename and `title` = the harness's own name; rows written before have no `title` and get a codename when restored); the stored codenames and colours also seed the manager's identity memory at startup and for a History replay, plus `state`, `color`, `updated_at` for queries (index on `session_key`) | `key` = `"{harness}:{session_id}:{agent_id}"`; `session_key` points to `sessions.key` |
| `events` | Every unified event once; `event_json` holds the full `AgentEvent` | `dedupe_key` is UNIQUE: the same harness action from two sources, or read twice, is stored once; `session_key` points to `sessions.key` |
| `source_cursors` | How far each tailed file has been read (`read_offset` = end of the last complete line) | `path` |
| `settings` | Key-value app settings | none |

No foreign keys are declared; keys are text built from the formats above.

## Retention

Events older than the retention period (Settings: 7, 30 or 90 days, default 30; setting `history.retention_days`) are scheduled for removal after startup, every hour, and when the setting changes. The monitor removes at most 5,000 events per update and continues to receive live activity between chunks. Once the old events are gone, it removes sessions whose newest event is older than the cutoff and that have no live agent, and disconnected agents last updated before the cutoff. SQLite reuses the freed pages.

## Rules

- Never edit a migration that already ran. Add a new entry to `MIGRATIONS`.
- Store metadata only: tool names, file paths, commands shortened and redacted by `events/redact.rs`. Redaction masks Authorization headers (Bearer, Basic, Digest), bare Bearer tokens, JWTs, OpenAI/Anthropic, Stripe, GitHub, GitLab, Slack, Google and AWS key prefixes, PEM private keys, passwords in URLs, and password, token, secret or `api_key` values (also in JSON), then cuts the text to 160 characters. Prompt text, file contents and tool output are never stored.
- Harness titles are masked for secrets where they enter the state machine (`redact::secrets`, on create, rename and restore), so a secret in a chat title is not stored; an ordinary title stays exactly as it was.
- Rows that no longer parse are skipped with a warning, so one bad row cannot break startup.
