# 0006. Hooks reach the app through a tiny relay and a named pipe; hook entries are only appended

- Status: accepted
- Date: 2026-11-24

## Context

Codex needs hooks (ADR-0004 said the hook system comes with the first harness that needs it):

- Codex's rollout files never record permission prompts.
- In Codex's code mode, the commands and edits inside a code cell appear in the rollout only when they finish.

A harness runs a hook command on every hook event. That command must never slow the harness down or break it, whether Agentic Office runs or not. The hooks file is the user's own file: Orca and rtk keep entries there too. Codex 0.172 trusts each hook by its position in the file (`<file>:<event>:<group>:<handler>`), and a new hook stays untrusted until the user approves it in Codex.

## Decision

- **Relay.** A small std-only exe, `agentic-office-hook.exe`, is a second binary of the `src-tauri` package (not a workspace), so `tauri build` bundles it.
  - A hook runs `agentic-office-hook <harness>` with the hook's JSON on stdin.
  - The relay writes one message (protocol v1, `src-tauri/src/hook_protocol.rs`) to `\\.\pipe\agentic-office-v1`.
  - It always exits 0 and never prints. A 500 ms watchdog ends it. It exits at once when no app is running.
- **Stable relay path.** Installed hooks run a copy of the relay at `%LOCALAPPDATA%\com.agenticoffice.desktop\bin\`. The hook command therefore never changes across app updates, and neither does Codex's trust in it.
- **Pipe server.** It runs on its own thread, rejects remote clients, and checks every message (version, known harness, size, 2 s read time). One app instance owns the pipe.
- **Capture mode** (`AGENTIC_OFFICE_HOOK_CAPTURE=1`) logs payload shapes, never values. Real field names were recorded from it before any hook parser was written.
- **Install, repair, remove.** Each one runs only from the Integrations screen, after the user sees the exact diff. Our entries are only appended (at the end of each event's list) and are found by the relay's file name. A file whose bytes would change when it is rewritten unedited (formatted by hand) is never edited. Each change keeps a backup and is written atomically. The token from the preview must still match the file, or nothing is written.
- **What Agentic Office never writes:** Codex's `config.toml` and trust store. The user trusts the new hooks in Codex's own review screen.
- **Codex events:** SessionStart, PreToolUse, PermissionRequest, PostToolUse, SubagentStart and SubagentStop run async; SessionEnd runs synchronously, because Codex always runs it that way. Prompt and reply hooks are not used, so no prompt or reply text passes through the relay.
- **Claude Code** stays hookless (ADR-0004).

## Consequences

- With the app closed, a hook costs one short process start and nothing else.
- Orca's and rtk's entries keep their bytes and their positions, so Codex keeps trusting them.
- A hooked Codex session gets live tool starts and permission prompts. Hooks and rollouts use the same tool ids (seen live), so each tool event is stored once; tools only the rollout reports still show, and a failure only the rollout knows is kept.
- The user approves twice: the diff in Agentic Office, then the trust prompt in Codex.
- Removing our entries shifts any entry that another tool appended after them, and Codex then asks to trust that entry again.
- In a dev build, the relay is built once with `cargo build --bins`.
- Uninstalling the app must remove our hooks (M5 deploy).
