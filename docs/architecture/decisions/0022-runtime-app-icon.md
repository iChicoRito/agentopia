# 0022. The app icon can be changed at runtime: window and tray, from a PNG in the app data folder

- Status: accepted
- Date: 2026-11-30

## Context

The user asked for a live app icon changer driven by the logo themes: picking a theme and pressing Apply icon should change the real desktop icon at once, with a live animated preview while choosing. On Windows the taskbar button and Alt+Tab entry take their icon from the running window, so the app can change its own icon without touching files outside its data folder. The .exe file icon and Windows shortcuts are separate: changing them would mean writing to the install folder and to the desktop, Start menu or a pinned shortcut, which the project's invariants forbid (CLAUDE.md: Agentopia writes only to its own data folder).

## Decision

- **One command, both icons.** `set_app_icon(png)` decodes the PNG (tauri feature `image-png`) and sets the main window's icon (`WebviewWindow::set_icon`) and the tray's (`TrayIcon::set_icon` via `tray_by_id(TRAY_ID)`) at once. `null` restores `app.default_window_icon()` on both and deletes the saved file; the default image is passed explicitly because `TrayIcon::set_icon(None)` removes the tray icon instead of restoring it. The bundled default icon is the golden "A" (ADR-0023), so Settings calls the reset button Use default (Golden). The bytes come from the webview, so the command refuses a PNG over 2 MiB or one wider or taller than 1024 px before it is decoded or saved; the saved file is checked the same way at startup.
- **One static frame, from the logo theme.** The UI renders a 256×256 PNG of the theme's single "A" on its gradient, rounded with transparent corners, at a whole-pixel scale, with no particles (they turn to noise at 16–32 px). Windows taskbar icons do not animate; the motion lives in the live preview in Settings → Appearance.
- **The file.** The bytes are saved as `<app data>/app-icon.png` (`%APPDATA%\com.agenticoffice.desktop\app-icon.png`). At startup the backend reads and decodes it before the window is shown and applies it to the window and tray; a missing file keeps the default, and a file that cannot be read or decoded is logged and ignored, never a crash.
- **What the UI remembers.** localStorage `appearance.appIcon` holds the applied theme id, or `default`, only so the picker and the preview know what is applied; the real persistence is the saved PNG.
- **What this does not change.** The .exe file icon and Windows shortcuts (desktop, Start menu, a pinned taskbar button while the app is closed) keep the original icon. Changing them means writing outside the app data folder.

## Consequences

- Easier: switching the product icon needs no rebuild, no installer and no new file format; the logo themes and their gradients are reused.
- Harder: two icon sources can disagree — the running app shows the applied PNG while Explorer shows the .exe icon; the Settings row says so.
- Harder: Windows caches window and tray icons, so an icon change can lag briefly in some surfaces; the next start applies the saved PNG before the window appears.
