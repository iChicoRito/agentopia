# 0033. App updates: one anonymous GitHub check and a silent installer hand-off

- Status: accepted
- Date: 2026-12-09

## Context

Prompt 28 asked for app updates. Agentopia was local-first: it worked from the harness files and processes on this computer, and it made no network calls at all. Users could not learn that a new release existed unless they opened the GitHub releases page themselves, and a newer installer then replaced the app like any manual install.

The app already ships as an NSIS installer per user (ADR-0008), and the release workflow already uploads it as `Agentopia-Setup.exe`. The update path can reuse that one file and the installer's own silent mode. The release is public, so no token is needed.

## Decision

- **One read, when the window is first shown.** `check_for_update` makes one anonymous GET to `https://api.github.com/repos/iChicoRito/agentopia/releases/latest`, with `User-Agent: Agentopia/<version>` (GitHub refuses requests without one) and GitHub's JSON `Accept` header. There is no token. Nothing about the user, the machine, the agents or the history is sent. The UI asks once per run, when the window is first shown; a start hidden to the tray asks on its first restore. Settings → General → About has a `Check for updates` button that asks again. A failed automatic check stays silent; a failed manual check shows its message in About. GitHub's anonymous rate limit applies: 60 requests an hour per address.
- **What counts as an update.** The newest release's tag is compared with the running version. One leading `v` is dropped. A version is `x.y.z` or `x.y`; a pre-release or build suffix is not a version. A newer tag is an update only when the release has an asset named `Agentopia-Setup.exe`, matched case-insensitively. Nothing newer, or no release yet (GitHub answers 404), means "You're up to date" or no release; it is not an error.
- **The fixed file and path.** `download_update` saves that asset to `%LOCALAPPDATA%\com.agenticoffice.desktop\updates\Agentopia-Setup.exe`, writing `Agentopia-Setup.exe.part` first and renaming it when the download completes. The bytes are checked against the release's stated size, a short or wrong body is refused, and a failed download deletes the part file. An older copy is replaced. One download runs at a time. `update://progress` carries `{ downloaded, total }` at most every 250 ms and once more when the download ends, so the notice and About show the same progress. The installer is about 124 MB.
- **A silent install, then the app returns.** `apply_update` checks that the file starts like a Windows program, then runs it with `/S` (silent, no wizard) and `/R` (start the app again after installing), and exits Agentopia about a second later. In silent mode the installer closes a still-running app through the Windows Restart Manager and relaunches Agentopia when it finishes. It installs to the usual per-user folder, like running the release installer by hand. A silent install overwrites the files and does not run the uninstall section, so Codex hooks, the OpenCode plugin and Start with Windows survive.
- **No signature check.** The installer is unsigned, so SmartScreen behaves on another machine as it does for a manual install. The app does not verify a signature, because there is no signing key yet.
- **The command is `apply_update`, not `install_*`.** `src-tauri/tests/ipc_contract.rs` bans `install_`-prefixed commands so vendor installer execution cannot return to the IPC surface. App self-update is the one install execution, and its name keeps that rule honest. For the update, the backend starts no URL from the window: it runs only its own downloaded file, at the fixed path, chosen by the fixed asset name from the newest release.
- **A notice, and a durable place.** A newer version shows an in-app card at the bottom right of the content area, above the activity dock. It has `role="status"` and can be dismissed with "Later"; About is the durable place, where the same state and a `Check for updates` button live. About also names the developer, Mark Adrianne Salunga, and shows the app version (`APP_VERSION`, read from `package.json`, the value the title screen shows).

## Consequences

- Harder: the app now depends on GitHub for this one feature. A check can fail when the computer is offline or when the anonymous rate limit is spent. An automatic failure stays silent, so the user may not know why no notice appeared.
- Harder: the first check after a launch is a network round trip, so it is slower than a local lookup and can take up to 15 seconds to fail. It is silent and runs after the window shows, but a manual check waits for it.
- Harder: `apply_update` starts an installer that can close a running app. Agentopia exits about a second later; settings are saved as they change and offices save themselves (ADR-0018), so only an open reply in progress is lost, not saved work.
- Easier: a user learns about a new release and gets it without visiting GitHub, and the app stays the same per-user install.
- Easier: hooks, the OpenCode plugin and Start with Windows survive an update, because the silent install does not run the uninstall section.
- The README and the website FAQ must say that the update check is the one network call and that an update installs only when the user clicks it.
- No vendor install execution returns. The only install execution is the backend's own downloaded Agentopia setup; `open_product_download` still only opens the system browser.
