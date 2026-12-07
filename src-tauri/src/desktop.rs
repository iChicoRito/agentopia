//! The desktop shell around the office: the main window's show and hide, the tray icon and its tooltip.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::Serialize;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize};

use crate::events::{AgentState, AgentView};

pub const MAIN_WINDOW: &str = "main";
pub const TRAY_ID: &str = "main";
/// `{visible}`: the window was hidden to the tray or shown again. The office stops drawing while hidden.
pub const WINDOW_VISIBLE: &str = "app://visible";
/// `{compact}`: the window switched to compact mode (only the office, always on top) or back.
pub const WINDOW_COMPACT: &str = "app://compact";

#[derive(Clone, Serialize)]
struct Visible {
    visible: bool,
}

#[derive(Clone, Serialize)]
struct Compact {
    compact: bool,
}

/// Where the window was before compact mode; `Some` while compact.
#[derive(Default)]
pub struct CompactBounds(Mutex<Option<Bounds>>);

#[derive(Clone, Copy)]
pub struct Bounds {
    pos: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn is_compact(app: &AppHandle) -> bool {
    lock(&app.state::<CompactBounds>().0).is_some()
}

/// Compact: a small office window above the others. Normal: back to the old place and size.
/// The lock is never held during a window call (the tray menu calls this on the main thread).
pub fn set_compact(app: &AppHandle, compact: bool) -> tauri::Result<()> {
    let Some(w) = app.get_webview_window(MAIN_WINDOW) else { return Ok(()) };
    let bounds = &app.state::<CompactBounds>().0;
    let saved = lock(bounds).take();
    match (compact, saved) {
        (true, None) => {
            // a minimized window reports Windows' parking spot (-32000, -32000) as its place
            if w.is_minimized()? {
                w.unminimize()?;
            }
            let maximized = w.is_maximized()?;
            *lock(bounds) = Some(Bounds { pos: w.outer_position()?, size: w.inner_size()?, maximized });
            if maximized {
                w.unmaximize()?;
            }
            w.set_min_size(Some(LogicalSize::new(320.0, 220.0)))?;
            w.set_size(LogicalSize::new(480.0, 320.0))?;
            w.set_always_on_top(true)?;
        }
        (true, Some(b)) => *lock(bounds) = Some(b),
        (false, Some(b)) => {
            w.set_always_on_top(false)?;
            // the window's minimum in tauri.conf.json
            w.set_min_size(Some(LogicalSize::new(900.0, 600.0)))?;
            w.set_size(b.size)?;
            w.set_position(b.pos)?;
            if b.maximized {
                w.maximize()?;
            }
        }
        (false, None) => {}
    }
    if compact {
        show_main(app);
    }
    let _ = app.emit(WINDOW_COMPACT, Compact { compact });
    Ok(())
}

/// Brings the main window back (from the tray, a second launch, or the start).
pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN_WINDOW) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
    emit_visibility(app, true);
}

/// Hides the main window to the tray; monitoring goes on.
pub fn hide_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN_WINDOW) {
        let _ = w.hide();
    }
    emit_visibility(app, false);
}

/// Tells the UI whether the office can be seen: WebView2 keeps drawing a minimized page, so the
/// office pauses while the window is minimized as it does while hidden.
pub fn send_visible(window: &tauri::Window) {
    let visible = window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false);
    emit_visibility(window.app_handle(), visible);
}

fn emit_visibility(app: &AppHandle, visible: bool) {
    let _ = app.emit(WINDOW_VISIBLE, Visible { visible });
    #[cfg(windows)]
    if let Some(window) = app.get_webview_window(MAIN_WINDOW)
        && let Err(error) = window.with_webview(move |webview| {
            // SAFETY: Tauri runs this closure on the WebView2 controller's owning thread.
            if let Err(error) = unsafe { webview.controller().SetIsVisible(visible) } {
                tracing::warn!(%error, "cannot change WebView2 visibility");
            }
        })
    {
        tracing::warn!(%error, "cannot access WebView2 to change its visibility");
    }
}

/// True when the user is not looking at the window: hidden to the tray, minimized, or behind another app.
pub fn in_background(app: &AppHandle) -> bool {
    app.get_webview_window(MAIN_WINDOW).is_none_or(|w| {
        !w.is_visible().unwrap_or(false) || w.is_minimized().unwrap_or(false) || !is_foreground(&w)
    })
}

/// Whether the window is the one in front. Not `is_focused()`: wry moves the keyboard focus into
/// WebView2's own child window, so the main window reads as unfocused while the user works in it.
#[cfg(windows)]
fn is_foreground(w: &tauri::WebviewWindow) -> bool {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetForegroundWindow() -> *mut std::ffi::c_void;
    }
    // SAFETY: takes no arguments and only returns a window handle (or null)
    w.hwnd().is_ok_and(|h| unsafe { GetForegroundWindow() } == h.0)
}

#[cfg(not(windows))]
fn is_foreground(w: &tauri::WebviewWindow) -> bool {
    w.is_focused().unwrap_or(false)
}

/// The tray icon: a left click shows the window; the menu shows it or quits the app.
pub fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show Agentopia", true, None::<&str>)?;
    let compact = MenuItem::with_id(app, "compact", "Compact window", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &compact, &PredefinedMenuItem::separator(app)?, &quit])?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(tooltip(&[]))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            "compact" => {
                if let Err(e) = set_compact(app, !is_compact(app)) {
                    tracing::warn!(error = %e, "cannot switch compact mode");
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Autostart passes it: the app starts in the tray.
pub const HIDDEN_FLAG: &str = "--hidden";

/// True when the app was started with `--hidden` (autostart passes it): it starts in the tray.
pub fn starts_hidden(args: &[String]) -> bool {
    args.iter().any(|a| a == HIDDEN_FLAG)
}

/// The command Windows runs at sign-in: the exe path quoted, then `--hidden`.
pub fn autostart_command(exe: &std::path::Path) -> String {
    format!("\"{}\" {HIDDEN_FLAG}", exe.display())
}

/// The system `reg.exe` by full path: Windows searches the app's working folder before System32,
/// so a planted `reg.exe` next to it would otherwise run instead.
#[cfg(windows)]
fn reg_exe() -> std::ffi::OsString {
    std::env::var_os("SystemRoot")
        .map(|root| Path::new(&root).join("System32").join("reg.exe").into_os_string())
        .unwrap_or_else(|| "reg.exe".into())
}

/// The autostart plugin writes an unquoted exe path, which breaks if the path contains spaces.
/// Quote the path under the same value name so the plugin can still find and remove it.
#[cfg(windows)]
pub fn quote_autostart_entry(value_name: &str) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    let exe = std::env::current_exe()?;
    let status = std::process::Command::new(reg_exe())
        .args(["add", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run", "/v", value_name, "/t", "REG_SZ"])
        .args(["/d", &autostart_command(&exe), "/f"])
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW: no console flash
        .status()?;
    if status.success() { Ok(()) } else { Err(std::io::Error::other(format!("reg add exited with {status}"))) }
}

/// The tray tooltip: how many agents are working and how many wait for your approval.
pub fn tooltip(views: &[AgentView]) -> String {
    let live: Vec<&AgentView> = views.iter().filter(|v| v.state != AgentState::Disconnected).collect();
    let asking = live.iter().filter(|v| v.state == AgentState::PermissionRequired).count();
    let agents = match live.len() {
        0 => "No agents working".to_string(),
        1 => "1 agent working".to_string(),
        n => format!("{n} agents working"),
    };
    let prompts = match asking {
        0 => String::new(),
        1 => ", 1 needs your approval".to_string(),
        n => format!(", {n} need your approval"),
    };
    format!("Agentopia\n{agents}{prompts}")
}

/// The custom app icon, in Agentopia's own data folder so the next start can apply it.
const APP_ICON_FILE: &str = "app-icon.png";
/// The icon bytes come from the webview: cap the PNG at 2 MiB and its sides at 1024 px before
/// decoding or saving, so a huge payload cannot use the app's memory or data folder.
const APP_ICON_MAX_BYTES: usize = 2 * 1024 * 1024;
const APP_ICON_MAX_SIDE: u32 = 1024;

fn check_icon_bytes(len: usize) -> Result<(), String> {
    if len > APP_ICON_MAX_BYTES {
        return Err(format!("the icon PNG is too large ({len} bytes; the limit is 2 MiB)"));
    }
    Ok(())
}

fn check_icon_side(width: u32, height: u32) -> Result<(), String> {
    if width > APP_ICON_MAX_SIDE || height > APP_ICON_MAX_SIDE {
        return Err(format!("the icon is {width}x{height}; at most {APP_ICON_MAX_SIDE}x{APP_ICON_MAX_SIDE} is allowed"));
    }
    Ok(())
}

/// A PNG sent by the UI or saved by an earlier run, decoded after both limits are checked.
fn decode_icon(png: &[u8]) -> Result<Image<'static>, String> {
    check_icon_bytes(png.len())?;
    let icon = Image::from_bytes(png).map_err(|e| format!("not a PNG image: {e}"))?;
    check_icon_side(icon.width(), icon.height())?;
    Ok(icon)
}

fn icon_file(dir: &Path) -> PathBuf {
    dir.join(APP_ICON_FILE)
}

fn save_icon_file(dir: &Path, png: &[u8]) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::write(icon_file(dir), png)
}

fn remove_icon_file(dir: &Path) -> std::io::Result<()> {
    match std::fs::remove_file(icon_file(dir)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

fn read_icon_file(dir: &Path) -> std::io::Result<Option<Vec<u8>>> {
    match std::fs::read(icon_file(dir)) {
        Ok(png) => Ok(Some(png)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

#[cfg(windows)]
fn sync_taskbar_icon(hwnd: isize) {
    const WM_GETICON: u32 = 0x007f;
    const WM_SETICON: u32 = 0x0080;
    const ICON_SMALL: usize = 0;
    const ICON_BIG: usize = 1;
    #[link(name = "user32")]
    unsafe extern "system" {
        fn SendMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
    }
    // SAFETY: runs on the window thread. Tauri owns the small icon, which we borrow until
    // the next update replaces both slots. Do not destroy the shared handle.
    unsafe {
        let icon = SendMessageW(hwnd, WM_GETICON, ICON_SMALL, 0);
        SendMessageW(hwnd, WM_SETICON, ICON_BIG, icon);
    }
}

/// The window and the tray icon, at once.
fn apply_icon(app: &AppHandle, icon: &Image<'_>) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        window.set_icon(icon.clone())?;
        // Tauri sets the small icon. Windows also looks at the large icon for the taskbar.
        #[cfg(windows)]
        {
            let hwnd = window.hwnd()?.0 as isize;
            window.run_on_main_thread(move || sync_taskbar_icon(hwnd))?;
        }
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_icon(Some(icon.clone()))?;
    }
    Ok(())
}

/// Sets the running app's icon from PNG bytes and saves them as `app-icon.png`; `None` restores
/// the default icon and deletes the saved file.
pub fn set_app_icon(app: &AppHandle, png: Option<Vec<u8>>) -> Result<(), String> {
    let icon = match &png {
        Some(bytes) => decode_icon(bytes)?,
        None => app.default_window_icon().cloned().ok_or("the app has no default icon")?,
    };
    apply_icon(app, &icon).map_err(|e| e.to_string())?;
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    match png {
        Some(bytes) => save_icon_file(&dir, &bytes).map_err(|e| format!("cannot save the icon: {e}")),
        None => remove_icon_file(&dir).map_err(|e| format!("cannot remove the saved icon: {e}")),
    }
}

/// Applies the icon saved by an earlier run, before the window is shown. A missing file is fine;
/// one that cannot be read or decoded is logged and ignored.
pub fn apply_saved_icon(app: &AppHandle) {
    let Some(dir) = app.path().app_data_dir().ok() else { return };
    let png = match read_icon_file(&dir) {
        Ok(Some(png)) => png,
        Ok(None) => return,
        Err(e) => {
            tracing::warn!(error = %e, "cannot read the saved app icon");
            return;
        }
    };
    match decode_icon(&png) {
        Ok(icon) => {
            if let Err(e) = apply_icon(app, &icon) {
                tracing::warn!(error = %e, "cannot apply the saved app icon");
            }
        }
        Err(e) => tracing::warn!(error = %e, "cannot use the saved app icon; using the default"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{AgentState, Evidence, Harness};

    fn view(key: &str, state: AgentState) -> AgentView {
        AgentView {
            key: key.into(),
            harness: Harness::ClaudeCode,
            session_id: "s1".into(),
            agent_id: key.into(),
            parent_key: None,
            depth: 0,
            name: key.into(),
            title: None,
            agent_type: None,
            model: None,
            workspace: None,
            state,
            evidence: Evidence::Observed,
            tool_name: None,
            target: None,
            color: 0,
            started_at_ms: 1,
            updated_at_ms: 1,
        }
    }

    #[test]
    fn tooltip_counts_live_agents_and_prompts() {
        assert_eq!(tooltip(&[]), "Agentopia\nNo agents working");
        assert_eq!(tooltip(&[view("a", AgentState::Coding)]), "Agentopia\n1 agent working");
        let views = [
            view("a", AgentState::Coding),
            view("b", AgentState::PermissionRequired),
            view("c", AgentState::Idle),
            view("d", AgentState::Disconnected),
        ];
        assert_eq!(tooltip(&views), "Agentopia\n3 agents working, 1 needs your approval");
        let two = [view("a", AgentState::PermissionRequired), view("b", AgentState::PermissionRequired)];
        assert_eq!(tooltip(&two), "Agentopia\n2 agents working, 2 need your approval");
    }

    #[test]
    fn autostart_command_quotes_the_path() {
        let exe = std::path::Path::new(r"C:\Users\u\AppData\Local\Agentic Office\agentic-office.exe");
        assert_eq!(autostart_command(exe), r#""C:\Users\u\AppData\Local\Agentic Office\agentic-office.exe" --hidden"#);
    }

    #[cfg(windows)]
    #[test]
    fn the_autostart_quote_uses_the_system_reg() {
        let exe = reg_exe().to_string_lossy().to_lowercase();
        assert!(exe.ends_with("reg.exe"), "{exe}");
        if std::env::var_os("SystemRoot").is_some() {
            assert!(exe.ends_with(r"system32\reg.exe"), "a full System32 path, not a name the working folder could shadow: {exe}");
        }
    }

    #[test]
    fn hidden_flag_is_read_from_args() {
        let args = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(starts_hidden(&args(&["agentic-office.exe", "--hidden"])));
        assert!(!starts_hidden(&args(&["agentic-office.exe"])));
        assert!(!starts_hidden(&args(&["agentic-office.exe", "--hidden-not"])));
    }

    #[test]
    fn saves_replaces_and_removes_the_icon_file() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(read_icon_file(dir.path()).unwrap(), None);
        save_icon_file(dir.path(), b"first").unwrap();
        assert_eq!(read_icon_file(dir.path()).unwrap().as_deref(), Some(&b"first"[..]));
        save_icon_file(dir.path(), b"second").unwrap();
        assert_eq!(read_icon_file(dir.path()).unwrap().as_deref(), Some(&b"second"[..]));
        remove_icon_file(dir.path()).unwrap();
        assert_eq!(read_icon_file(dir.path()).unwrap(), None);
        remove_icon_file(dir.path()).expect("removing a missing file is fine");
    }

    #[test]
    fn decodes_a_png_and_refuses_bad_bytes() {
        let png = include_bytes!("../icons/32x32.png");
        let icon = decode_icon(png).expect("a real PNG");
        assert!(icon.width() > 0 && icon.height() > 0);
        assert!(decode_icon(b"not a png at all").is_err());
    }

    #[test]
    fn refuses_an_icon_over_2_mib_before_decoding() {
        assert!(check_icon_bytes(APP_ICON_MAX_BYTES).is_ok());
        let error = check_icon_bytes(APP_ICON_MAX_BYTES + 1).unwrap_err();
        assert!(error.contains("2 MiB"), "{error}");
        let huge = vec![0u8; APP_ICON_MAX_BYTES + 1];
        assert!(decode_icon(&huge).unwrap_err().contains("too large"));
    }

    #[test]
    fn refuses_an_icon_side_over_1024_px() {
        assert!(check_icon_side(256, 256).is_ok());
        assert!(check_icon_side(APP_ICON_MAX_SIDE, APP_ICON_MAX_SIDE).is_ok());
        let error = check_icon_side(APP_ICON_MAX_SIDE + 1, 256).unwrap_err();
        assert!(error.contains("1024x1024"), "{error}");
        assert!(check_icon_side(256, APP_ICON_MAX_SIDE + 1).is_err());
    }
}
