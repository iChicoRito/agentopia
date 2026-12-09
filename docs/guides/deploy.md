# Deploy

Build, install and uninstall Agentopia on Windows. There is no code signing yet, so Windows SmartScreen may warn on first run.

## Build

1. Quit any running Agentopia before building or installing.
2. Run `npm run tauri build`. It builds the UI (`npm run build`), then the release app and the hook relay with full optimization (several minutes), then the installer. The first run downloads Tauri's NSIS tools to `%LOCALAPPDATA%\tauri`.
3. The installer is `src-tauri/target/release/bundle/nsis/Agentopia_<version>_x64-setup.exe`. The plain release exe is `src-tauri/target/release/agentopia.exe`.

The installer is NSIS only (no MSI) and installs for the current user, without administrator rights, to `%LOCALAPPDATA%\Agentopia\`, with a Start menu entry and an uninstall entry. It installs `agentopia.exe` and `agentopia-hook.exe` (the relay). Hooks continue to run the relay copy at their existing path in the app's local data folder.

Content Security Policy: set in `src-tauri/tauri.conf.json` (milestone 3). The release build embeds the UI, so the CSP applies there. Check after every change to the CSP or to how the office loads assets: the release exe must show the office with its textures, live agents and a moving activity feed. Development mode runs without a CSP (Tauri's script nonces would block Vite's inline preamble).

The CSP also allows `media-src 'self' data:` because Vite inlines small sound files as `data:` URIs. After changing UI sounds or the CSP, check the release exe plays them.

In the installed app, change **Settings → Appearance → Logo theme**. Check the running window and tray icons. Windows can display the shortcut's icon for a pinned taskbar group. The setup file, the app executable in File Explorer and the Start menu shortcut use the bundled icon.

## Publish a release

Bump the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`, then push a `v<version>` tag. A newer tag is what installed apps see: their update check compares the tag with the version they run. The `Build Windows installer` workflow builds the installer, names it `Agentopia-Setup.exe` and creates the GitHub release; keep that asset name, because the in-app update uses it and the website's fallback links to it. An update installs silently, without a wizard, and starts Agentopia again when it finishes (ADR-0033). The website reads the latest release itself, so it needs no deploy. Steps and the manual fallback: [Website](website.md#publish-a-release).

## Replace an Agentic Office installation

Windows gives Agentopia a new installed-app entry. Uninstall Agentic Office first and leave "Delete the application data" unchecked. Then install Agentopia. It uses the same data folders and opens your existing history, layouts, and settings. If you used live hooks or Start with Windows, enable them again after installing.

## What the app keeps outside its install folder

- Its data: `%APPDATA%\com.agenticoffice.desktop\` (database, layouts, hook backups) and `%LOCALAPPDATA%\com.agenticoffice.desktop\` (logs, the relay copy that hooks run, WebView2 data).
- Only if the user set them up: our entries in `~/.codex/hooks.json` and the OpenCode plugin `~/.config/opencode/plugins/agentic-office.js`.
- Only if turned on in Settings: the value `Agentopia` under `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (and Windows' flag of the same name under `…\Explorer\StartupApproved\Run`).

## Uninstall

Windows Settings → Apps, or the uninstaller in the install folder. Before it removes files, the uninstaller runs `agentopia.exe --uninstall-cleanup` (installer hook: `src-tauri/windows/hooks.nsh`):

- It removes our Codex hooks and our OpenCode plugin exactly as Integrations → Remove does: only our entries go, every other byte of `hooks.json` stays, and a backup is kept in `hook-backups`. A file at our plugin path that we did not write is left alone. If Codex's file cannot be read or safely edited, it stays in place and the app logs a cleanup warning.
- It deletes the start-with-Windows values.
- An upgrade or same-version reinstall keeps the hooks, plugin and start-with-Windows settings. Setup can pass `/UPDATE` or run the old uninstaller in place. On a normal uninstall, cancelling the running-app prompt also keeps these entries.

The app's data folders stay unless the user ticks "Delete the application data" in the uninstaller.

Test the uninstall without touching real harness files (`docs/guides/testing.md`, "Sandbox uninstall").
