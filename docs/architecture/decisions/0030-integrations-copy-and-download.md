# 0030. Integrations shows copyable commands and official download links

- Status: accepted
- Date: 2026-12-07
- Supersedes: ADR-0019's installer action only; its known-folder detection still applies

## Context

[Milestone 19](../../../.claude/plan/agentic-office-plan.md#milestone-19--prompt-26-integrations-page-planned-2026-12-07) asks Integrations to distinguish terminal harnesses from desktop applications, give users current Windows and macOS installation guidance, and help them find an existing installation. [ADR-0019](0019-install-missing-harnesses.md) added well-known install folder detection and let Agentopia start the vendor's installer from the page.

## Decision

Agentopia no longer installs harnesses. For installation, it shows copyable vendor-documented commands for CLI and TUI tools and official download links for desktop applications. Users run copied commands outside Agentopia. The page removes both harness and catalog install execution commands. The existing hook and plugin setup controls keep their own IPC.

- **CLI-Based Harnesses** holds the CLI and TUI rows and the Other tools monitoring card. **Desktop Applications** holds desktop product rows.
- Installation information carries its supported platform. A command includes its shell and source. A desktop link is resolved from a known product ID and supported platform in the backend. Windows is the default. The in-app “On a Mac” disclosure is reference material and does not report macOS detection.
- Use **Detected**, **Files found only**, and **Not detected**. An executable, package or registration can confirm a detection. Config folders and leftover data are shown as files only, and running processes keep their separate count. Locator instructions explain what Agentopia checked and how to find an off-PATH or portable installation.
- ADR-0030 supersedes ADR-0019's in-app installer action. ADR-0019's known-folder detection decision still applies.

## Consequences

- Users can inspect the command, its shell and its prerequisite before deciding to run it. Agentopia writes only the selected command to the clipboard or opens the approved desktop download page.
- A custom installation may require help from the operating system's locator or the vendor's documentation. An unverified platform or absent vendor method has no install action.
- Catalog maintenance includes rechecking vendor commands, source pages, download targets and platform restrictions. The monitor's Windows evidence stays independent from the Mac reference options.
