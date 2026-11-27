# 0009. History is kept for a set number of days, and replay re-runs stored events through the backend state machine

- Status: accepted
- Date: 2026-11-25

## Context

Milestone 5 adds Session History and replay (spec Phase 12). The `events` table grew without limit (about 600 B per event, about 5,000 events a day while developing). The agent state machine lives in the backend (ADR-0003); a second copy in the window would drift from it. Two older bugs broke history: later events wiped `sessions.ended_at`, and untimed Claude meta lines were stored at time 0, so some sessions started in 1970.

## Decision

- **Retention by days**: 7, 30 or 90 (default 30), in Settings. Pruning runs right after the startup scan, every hour, and when the setting changes. Events go in chunks of 5,000 rows so the shared connection is never held long; then sessions whose newest event is older than the cutoff and that have no live agent, and disconnected agents last updated before it. No VACUUM.
- **History repairs**: `ended_at` is kept through later events and cleared only by a main-agent `session_started` at or after it; untimed meta lines take the time of their read's first timestamped line, else the read time. Migration 2 repaired the rows written before (and added an `agents(session_key)` index for the History counts).
- **Replay in the backend**: `get_replay` runs a session's stored events (the first 10,000, in arrival order) through a fresh `AgentManager`, with its timers ticking once per replayed second for 31 s after each event. Frames are shaped like `agents://changed`. Nothing live, stored or notified changes.
- **Replay in the window**: a separate store and a second office view under an amber REPLAY label, played at 1×/4×/16×, with idle stretches over 30 s of session time skipped. The live office stays mounted and paused under it; the panels read whichever store is shown.
- **Workspaces** are a grouping of the agents panel plus a workspace filter in History, not a separate screen.

## Consequences

- A replay shows the states the live app showed, by the same rules, but its colors are picked fresh.
- A session that started before the retention cutoff replays only its newer part; a session over 10,000 events replays only its start.
- The database file does not shrink after pruning; SQLite reuses the space.
