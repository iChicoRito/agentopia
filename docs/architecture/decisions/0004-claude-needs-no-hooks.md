# 0004. Claude Code needs no hooks; the hook system comes with the first harness that needs it

- Status: accepted
- Date: 2026-11-24
- Amends: [0002](0002-passive-first-monitoring.md), which planned Claude Code hooks for milestone 2 and said permission prompts need hooks

## Context

ADR-0002 planned hooks for Claude Code in milestone 2, mainly because passive monitoring could not see permission prompts. Claude Code 2.1.330 (read from its installed binary on 2026-11-24) rewrites `sessions/<pid>.json` on every status change: `busy`, `idle`, or `waiting` with a `waitingFor` reason such as `permission prompt` or `dialog open`. Its transcripts already carry every tool call, result and subagent. A hook would add almost nothing Agentic Office does not already see. Installing one edits the user's Claude settings and starts a process on every hook event. Only tool and subagent hook events share an id with transcript events; the others would need extra dedupe logic.

## Decision

Claude Code stays passive. Permission prompts and dialogs come from the live registry file. The hook relay, named pipe and settings installer are built in milestone 4, for the first harness that needs hooks (Codex, Gemini CLI, or an OpenCode plugin). The user chose this on 2026-11-24.

## Consequences

- Claude Code needs no setup, and its settings are never touched.
- A permission prompt shows on the session's main agent: the registry is per session and does not say which agent asked.
- If a Claude Code update changes the transcript or registry format, there is no hook fallback. The hand-run smoke test over local transcripts catches format changes.
- Milestone 4 grows: the hook system plus the new adapters. It may be split.
