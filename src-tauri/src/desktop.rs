//! The desktop shell around the office: the main window's show and hide, the tray icon and its tooltip.

use std::sync::{Mutex, MutexGuard};

use serde::Serialize;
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

/// The autostart plugin writes an unquoted exe path, which breaks if the path contains spaces.
/// Quote the path under the same value name so the plugin can still find and remove it.
#[cfg(windows)]
pub fn quote_autostart_entry(value_name: &str) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    let exe = std::env::current_exe()?;
    let status = std::process::Command::new("reg")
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

    #[test]
    fn hidden_flag_is_read_from_args() {
        let args = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(starts_hidden(&args(&["agentic-office.exe", "--hidden"])));
        assert!(!starts_hidden(&args(&["agentic-office.exe"])));
        assert!(!starts_hidden(&args(&["agentic-office.exe", "--hidden-not"])));
    }
}
