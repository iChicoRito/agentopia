# 0019. Integrations installs missing harnesses with the harness's own official installer

- Status: accepted
- Date: 2026-11-30

## Context

prompt-12 wants the Integrations screen to work on any user's computer: detect which supported harnesses (Claude Code, Codex, Gemini CLI, OpenCode) are installed and which are missing, offer an install button for each missing one, and never depend on the original developer's machine. The old `Integration.verified` field was developer-specific: it marked Gemini CLI untested because it was not installed on the developer's PC.

## Decision

- **Detection also checks well-known install folders**, built from the environment variables `USERPROFILE`, `APPDATA` and `LOCALAPPDATA`, after PATH.
- **`Integration` drops `verified`** and gains `program` (the full CLI path when found) and `install` (`{ command, needs }`, only for a missing non-Generic harness).
- **Installing is one explicit user click.** It spawns `powershell.exe -NoLogo -NoExit -Command <official command>` in a new visible console window (`CREATE_NEW_CONSOLE`) and returns at once. Only built-in constants ever reach the command line.
- **The exact commands**, verified against the official docs on 2026-11-30:
  - Claude Code: `irm https://claude.ai/install.ps1 | iex`
  - Codex: `npm.cmd install -g @openai/codex`
  - Gemini CLI: `npm.cmd install -g @google/gemini-cli`
  - OpenCode: `npm.cmd install -g @opencode/cli`
- **`npm.cmd`, not plain `npm`**, avoids PowerShell blocking the npm.ps1 shim.
- **A missing npm is named before anything runs.** When an npm-based command's `npm.cmd` is missing (on PATH or in `%ProgramFiles%\nodejs`), `needs` says "Node.js (npm)" and the install refuses with the same reason; the UI links nodejs.org.
- **Other tools (Generic) has no installer.**

## Consequences

- Easier: any user can see which harnesses are missing and install one from the screen, instead of reading vendor docs and starting a terminal.
- Agentopia itself still writes only to its own data folder: the harness's own installer runs in the window the user sees, including its login and progress.
- A harness installed while the app runs is found on the next status refresh through the well-known folders, even though the process PATH is frozen at app start.
- Installer commands and package names will need this table updated when a vendor changes them.
- The old "Untested"/verified label is gone, so the UI no longer distinguishes an adapter never run against a live harness.
