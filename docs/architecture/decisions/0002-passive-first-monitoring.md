# 0002. Passive monitoring first; hooks are an opt-in upgrade

- Status: accepted
- Date: 2026-11-24

## Context

Hooks give real-time events but change harness config files, need the user's approval, and must coexist with hooks other tools install (Orca registers 16 Claude Code hook events). Claude Code 2.1 already exposes a lot without hooks: a live registry file per running session (`sessions/<pid>.json`: session id, folder, busy status, process start time), transcripts with every tool call, and one transcript per subagent.

## Decision

Monitor passively by default: running processes, live registry files and transcripts, all read-only. Agentic Office works with zero setup. Hooks (milestone 2) are an upgrade the user installs from the Integrations screen after seeing the exact change. Events from both paths share dedupe keys (Claude's tool_use ids), so the same action is never counted twice.

## Consequences

- Sessions already running when the app starts are found right away.
- Permission prompts and exact tool start times need hooks; in passive mode an agent waiting for permission keeps showing the tool's state (for example executing) until the result arrives.
- Transcript and registry formats are undocumented and change between versions. Parsers ignore what they do not know, tests use synthetic fixtures shaped like real files, and a hand-run test parses every local transcript after Claude Code updates.
