# 0008. The desktop shell lives in the backend; the installer is NSIS per user and cleans up on uninstall

- Status: accepted
- Date: 2026-11-25

## Context

Milestone 5 makes Agentic Office a desktop app people leave running: a tray, one instance, start with Windows, notifications, a compact window, and an installer. Monitoring already runs on its own backend thread (ADR-0003). Hooks and the OpenCode plugin (ADR-0006, ADR-0007) live outside the app's folders, so an uninstall must not leave them behind, and an update must not remove them. The project allows three new crates for this: `tauri-plugin-single-instance`, `tauri-plugin-autostart`, `tauri-plugin-notification`.

## Decision

- **Plugins from Rust only.** No `@tauri-apps/plugin-*` npm package and no plugin permission in `capabilities/`. Notifications come from the backend state machine (they work while the window is hidden); autostart is switched by the `save_settings` command.
- **Tray and window.** The window's X hides it to the tray (no setting); Quit is in the tray menu. The window is created hidden and shown at start unless the app started with `--hidden` (autostart passes it). Hiding, showing, minimizing and restoring emit `app://visible`, and the office stops drawing while hidden or minimized. A second launch hands over to the running app (single instance: one database, one hook pipe) and exits.
- **Notifications** only while the window is in the background, for permission prompts, failed tools and finished turns of main agents (each can be turned off), with separate 10 s limits (permission prompts per agent, failures and completions each app-wide), never for history (catch-up or restored agents). The text holds the agent's name, harness and tool name, never a command, path or prompt, and says "inferred" for an inferred state.
- **Compact mode** resizes the main window (480×320, always on top, only the office); it is not remembered across restarts.
- **Autostart entry quoted.** The plugin writes the `Run` command with the exe path unquoted; the app rewrites the same value with the path quoted (the per-user install folder has a space).
- **Installer: NSIS only, per user.** `NSIS_HOOK_PREUNINSTALL` runs `agentic-office.exe --uninstall-cleanup` and deletes the start-with-Windows values, after the running-app check succeeds. It skips cleanup in update mode. When setup runs the old uninstaller in place (`$EXEDIR == $INSTDIR`), the hook sets `$UpdateMode` to 1 so NSIS also preserves autostart and shortcuts. The cleanup removes our Codex hooks and OpenCode plugin through the same preview, apply and backup path as Integrations → Remove. It finds the user's folders from `USERPROFILE`, `APPDATA` and `LOCALAPPDATA`, which also lets the real uninstaller be tested against a temp tree.
- **App icon** drawn by the art tool from the mascot glyph at whole-pixel scales (ADR-0005). **Superseded in part by [0023](0023-default-app-icon-golden-a.md): the bundled icon is now the golden "A" of the default logo theme.**

## Consequences

- Closing the window never stops monitoring; a user who wants to quit uses the tray menu.
- The dev app and the installed app share the identifier, so only one runs at a time and both use the same data folders.
- Development builds show notifications under PowerShell's name (the plugin uses the app's own id only outside `target\`).
- No MSI package. Uninstalling removes our harness entries; the app's data stays unless the user ticks "Delete the application data".
