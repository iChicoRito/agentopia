# 0003. Agent state lives in the Rust backend; the UI sees only the unified format

- Status: accepted
- Date: 2026-11-24

## Context

Agent state must keep updating while the window is hidden, drive notifications later, combine several sources (registry files, transcripts, processes, hooks) into one identity per agent, and survive restarts. The spec also says the renderer must not depend on harness-specific formats.

## Decision

Adapters turn harness data into `AgentEvent`s. A pure state machine (`agents/fsm.rs`) and the agent manager in Rust own every agent's state, hierarchy and color; both are persisted in SQLite. The UI receives `AgentView` snapshots and deltas with a sequence number over Tauri IPC and never sees a harness format.

## Consequences

- Adding a harness touches only `src-tauri/src/adapters/`.
- State rules are tested in Rust without a UI.
- The UI types in `src/types/agent.ts` mirror the Rust types by hand and must be updated together.
