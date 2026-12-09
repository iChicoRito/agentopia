//! IPC commands the window calls. Everything returned is in the unified format.

use std::collections::HashSet;
use std::sync::atomic::Ordering;

use serde::Serialize;
use tauri::State;

use crate::events::time::now_ms;
use crate::events::{AgentEvent, AgentState, AgentView, Harness, session_key};
use crate::history::{self, ReplayFrame};
use crate::layouts;
use crate::integrations::catalog;
use crate::integrations::install::Os;
use crate::integrations::installer::{self, HookAction, HookPreview, HookTarget};
use crate::adapters::generic::{self, SIGNATURES_SETTING};
use crate::monitor::runtime::{Control, MonitorStatus, RuntimeHandle, replace_hook_info};
use crate::settings::{self, AppSettings};
use crate::update;

/// Upper bound for one `get_recent_events` call.
const MAX_EVENTS: u32 = 1_000;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    /// Deltas with a seq at or below this are already included.
    seq: u64,
    agents: Vec<AgentView>,
    /// Codename and colour of every stored agent, so older feed rows show the names the office used.
    identities: Vec<Identity>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    key: String,
    name: String,
    color: u8,
}

#[tauri::command]
pub async fn get_snapshot(rt: State<'_, RuntimeHandle>) -> Result<Snapshot, String> {
    let identities = rt.db.agent_identities(None).unwrap_or_default().into_iter().map(|(key, name, color)| Identity { key, name, color }).collect();
    let manager = rt.manager.lock().unwrap_or_else(|e| e.into_inner());
    // read under the manager lock: the runtime bumps seq under the same lock
    Ok(Snapshot { seq: rt.seq.load(Ordering::SeqCst), agents: manager.snapshot(), identities })
}

#[tauri::command]
pub async fn get_recent_events(rt: State<'_, RuntimeHandle>, limit: u32) -> Result<Vec<AgentEvent>, String> {
    rt.db.recent_events(limit.min(MAX_EVENTS)).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_monitor_status(rt: State<'_, RuntimeHandle>) -> Result<MonitorStatus, String> {
    Ok(rt.status.lock().unwrap_or_else(|e| e.into_inner()).clone())
}

/// The exact change an install or remove of our hooks would make. Changes nothing.
#[tauri::command]
pub async fn preview_hooks(rt: State<'_, RuntimeHandle>, harness: Harness, action: HookAction) -> Result<HookPreview, String> {
    installer::preview(&hook_target(&rt, harness)?, action).map_err(|e| format!("{e:#}"))
}

/// Applies the change the user saw: `token` comes from that preview, and the file must not have changed since.
#[tauri::command]
pub async fn apply_hooks(rt: State<'_, RuntimeHandle>, harness: Harness, action: HookAction, token: String) -> Result<(), String> {
    let target = hook_target(&rt, harness)?;
    installer::apply(&target, action, &token, &rt.hook_paths, now_ms()).map_err(|e| format!("{e:#}"))?;
    replace_hook_info(&rt.status, harness, |last| installer::hook_info(&target, &rt.hook_paths.relay_dst, last));
    Ok(())
}

/// The platform a download request resolves to: Windows unless the caller explicitly asks for macOS.
pub(crate) fn download_platform(platform: Option<Os>) -> Os {
    platform.unwrap_or(Os::Windows)
}

/// The static download URL for a catalog product and platform, or why there is none.
/// The window supplies a product ID and a fixed platform only; the URL is a catalog constant.
fn product_download(product: &str, platform: Option<Os>, build: Option<u64>) -> Result<String, String> {
    let spec = catalog::spec(product).ok_or_else(|| format!("unknown product: {product}"))?;
    catalog::download_url(spec, download_platform(platform), build).map(str::to_string)
}

/// Opens a desktop product's static official download page in the system browser. Windows is
/// the default platform; the caller may ask for the macOS reference destination instead.
/// The URL is a catalog constant; the window cannot pass its own and nothing is executed.
#[tauri::command]
pub async fn open_product_download(product: String, platform: Option<Os>) -> Result<(), String> {
    let url = product_download(&product, platform, catalog::windows_build())?;
    std::process::Command::new(explorer_exe()).arg(url).spawn().map(drop).map_err(|e| e.to_string())
}

/// The Settings screen's program-name text: a long paste is refused before parsing.
const MAX_SIGNATURES_TEXT: usize = 16 * 1024;

fn check_signatures_text(text: &str) -> Result<(), String> {
    if text.len() > MAX_SIGNATURES_TEXT {
        return Err(format!("the program list is too long ({} bytes; the limit is 16 KiB)", text.len()));
    }
    Ok(())
}

/// Saves the user's program names for presence-only agents (comma or line separated) and applies
/// them at once. Returns the names kept after checking.
#[tauri::command]
pub async fn set_generic_signatures(rt: State<'_, RuntimeHandle>, text: String) -> Result<Vec<String>, String> {
    check_signatures_text(&text)?;
    let names = generic::parse_signatures(&text);
    let json = serde_json::to_string(&names).map_err(|e| e.to_string())?;
    rt.db.set_setting(SIGNATURES_SETTING, &json).map_err(|e| e.to_string())?;
    rt.control.send(Control::SetSignatures(names.clone())).map_err(|_| "Agentopia is not watching right now".to_string())?;
    Ok(names)
}

/// Turns following one harness on or off. Saved, so it survives a restart. Off ends its live
/// agents and ignores its sessions until it is turned on again.
#[tauri::command]
pub async fn set_integration_enabled(rt: State<'_, RuntimeHandle>, harness: Harness, enabled: bool) -> Result<(), String> {
    crate::monitor::runtime::save_enabled(&rt.db, harness, enabled).map_err(|e| format!("{e:#}"))?;
    rt.control.send(Control::SetEnabled(harness, enabled)).map_err(|_| "Agentopia is not watching right now".to_string())?;
    // the window reloads the status right after: show the change before the monitor applies it
    crate::monitor::runtime::replace_enabled(&rt.status, harness, enabled);
    Ok(())
}

fn layouts_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    app.path().app_data_dir().map(|d| d.join("layouts")).map_err(|e| e.to_string())
}

/// The custom office layouts (file names in the layouts folder, without `.tmj`).
#[tauri::command]
pub async fn list_layouts(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    Ok(layouts::list(&layouts_dir(&app)?))
}

/// One layout's Tiled JSON; the window checks it before drawing.
#[tauri::command]
pub async fn read_layout(app: tauri::AppHandle, name: String) -> Result<String, String> {
    layouts::read(&layouts_dir(&app)?, &name).map_err(|e| format!("{e:#}"))
}

/// The system Explorer by full path: Windows searches the app's working folder before System32, so
/// a planted `explorer.exe` next to it would otherwise run instead.
fn explorer_exe() -> std::ffi::OsString {
    std::env::var_os("SystemRoot")
        .map(|root| std::path::PathBuf::from(root).join("explorer.exe").into_os_string())
        .unwrap_or_else(|| "explorer.exe".into())
}

/// Creates the layouts folder with starter copies of the Default and Built-in maps and their tileset (never over
/// existing files) and opens it in Explorer.
#[tauri::command]
pub async fn open_layouts_folder(app: tauri::AppHandle) -> Result<(), String> {
    let dir = layouts_dir(&app)?;
    layouts::write_starter(&dir).map_err(|e| format!("{e:#}"))?;
    std::process::Command::new(explorer_exe()).arg(&dir).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

fn offices_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    app.path().app_data_dir().map(|d| d.join("offices")).map_err(|e| e.to_string())
}

/// The user's saved offices (file names in the offices folder, without `.tmj`).
#[tauri::command]
pub async fn list_offices(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    Ok(layouts::list_offices(&offices_dir(&app)?))
}

/// One saved office's Tiled JSON; the window checks it before drawing.
#[tauri::command]
pub async fn read_office(app: tauri::AppHandle, name: String) -> Result<String, String> {
    layouts::read_office(&offices_dir(&app)?, &name).map_err(|e| format!("{e:#}"))
}

/// Saves one office under `name`, replacing a file of that name; returns the name.
#[tauri::command]
pub async fn save_office(app: tauri::AppHandle, name: String, text: String) -> Result<String, String> {
    layouts::write(&offices_dir(&app)?, &name, &text).map_err(|e| format!("{e:#}"))?;
    Ok(name)
}

/// Deletes one saved office's file.
#[tauri::command]
pub async fn delete_office(app: tauri::AppHandle, name: String) -> Result<(), String> {
    layouts::delete(&offices_dir(&app)?, &name).map_err(|e| format!("{e:#}"))
}

/// Renames one saved office's file; refused when another office has the new name.
#[tauri::command]
pub async fn rename_office(app: tauri::AppHandle, from: String, to: String) -> Result<(), String> {
    layouts::rename(&offices_dir(&app)?, &from, &to).map_err(|e| format!("{e:#}"))
}

/// The user's color for one agent (0–15); it lasts for the agent's session.
#[tauri::command]
pub async fn set_agent_color(rt: State<'_, RuntimeHandle>, key: String, color: u8) -> Result<(), String> {
    use crate::agents::colors::PALETTE_SIZE;
    if color >= PALETTE_SIZE {
        return Err(format!("color must be 0–{}", PALETTE_SIZE - 1));
    }
    rt.control.send(Control::SetColor(key, color)).map_err(|_| "Agentopia is not watching right now".to_string())
}

/// History lists at most this many sessions (newest first).
const MAX_SESSIONS: u32 = 300;
/// A replay covers at most this many events of a session (the first ones).
const MAX_REPLAY_EVENTS: usize = 10_000;

/// A past or live session for the History screen.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSummary {
    key: String,
    harness: Harness,
    session_id: String,
    /// The lead agent's codename, if it is still stored.
    name: Option<String>,
    /// The harness's own name for the session (chat title).
    title: Option<String>,
    workspace: Option<String>,
    model: Option<String>,
    started_at_ms: i64,
    last_event_at_ms: i64,
    ended_at_ms: Option<i64>,
    /// An agent of the session is live now.
    live: bool,
    events: u32,
    agents: u32,
}

#[tauri::command]
pub async fn list_sessions(rt: State<'_, RuntimeHandle>, workspace: Option<String>) -> Result<Vec<SessionSummary>, String> {
    let live: HashSet<String> = {
        let manager = rt.manager.lock().unwrap_or_else(|e| e.into_inner());
        manager.snapshot().into_iter().filter(|v| v.state != AgentState::Disconnected).map(|v| session_key(v.harness, &v.session_id)).collect()
    };
    let rows = rt.db.list_sessions(MAX_SESSIONS, workspace.as_deref()).map_err(|e| e.to_string())?;
    Ok(rows
        .into_iter()
        .map(|s| SessionSummary {
            live: live.contains(&s.row.key),
            key: s.row.key,
            harness: s.row.harness,
            session_id: s.row.session_id,
            name: s.name,
            title: s.row.title,
            workspace: s.row.workspace,
            model: s.row.model,
            started_at_ms: s.row.started_at_ms,
            last_event_at_ms: s.row.last_event_at_ms,
            ended_at_ms: s.row.ended_at_ms,
            events: s.events,
            agents: s.agents,
        })
        .collect())
}

#[derive(Serialize)]
pub struct ReplayData {
    frames: Vec<ReplayFrame>,
    /// The session has more events than one replay covers.
    truncated: bool,
}

/// A replay of one session: its stored events run through a fresh state machine.
#[tauri::command]
pub async fn get_replay(rt: State<'_, RuntimeHandle>, session_key: String) -> Result<ReplayData, String> {
    let events = rt.db.session_events(&session_key, MAX_REPLAY_EVENTS as u32 + 1).map_err(|e| e.to_string())?;
    let truncated = events.len() > MAX_REPLAY_EVENTS;
    // The replay shows the same codenames and colours as the live office and History did.
    let identities = rt.db.agent_identities(Some(&session_key)).map_err(|e| e.to_string())?;
    Ok(ReplayData { frames: history::timeline(&events[..events.len().min(MAX_REPLAY_EVENTS)], identities), truncated })
}

/// The Settings screen's values; `autostart` is Windows' own registration.
#[tauri::command]
pub async fn get_settings(app: tauri::AppHandle, rt: State<'_, RuntimeHandle>) -> Result<AppSettings, String> {
    use tauri_plugin_autostart::ManagerExt;
    let mut s = settings::load(&rt.db);
    s.autostart = app.autolaunch().is_enabled().unwrap_or(false);
    Ok(s)
}

/// Validates the Settings screen, then switches Start with Windows before saving the other values.
/// Returns what is now in effect.
#[tauri::command]
pub async fn save_settings(app: tauri::AppHandle, rt: State<'_, RuntimeHandle>, settings: AppSettings) -> Result<AppSettings, String> {
    use tauri_plugin_autostart::ManagerExt;
    settings::save(&rt.db, &settings, || {
        let auto = app.autolaunch();
        if settings.autostart != auto.is_enabled().unwrap_or(false) {
            let switched = if settings.autostart { auto.enable() } else { auto.disable() };
            switched.map_err(|e| anyhow::anyhow!("cannot change start with Windows: {e}"))?;
            #[cfg(windows)]
            if settings.autostart
                && let Err(e) = crate::desktop::quote_autostart_entry(&app.package_info().name)
            {
                tracing::warn!(error = %e, "cannot quote the autostart entry");
            }
        }
        Ok(())
    }).map_err(|e| format!("{e:#}"))?;
    rt.control.send(Control::Settings(settings)).map_err(|_| "Agentopia is not watching right now".to_string())?;
    get_settings(app, rt).await
}

/// Asks GitHub for the newest release and compares its tag with this app's version. Read-only.
#[tauri::command]
pub async fn check_for_update(app: tauri::AppHandle) -> Result<update::UpdateCheck, String> {
    update::check(&app).await
}

/// Downloads the newest release's Windows installer into Agentopia's local data folder.
#[tauri::command]
pub async fn download_update(app: tauri::AppHandle) -> Result<(), String> {
    update::download(&app).await
}

/// Runs the downloaded installer silently and quits Agentopia so it can be replaced.
#[tauri::command]
pub async fn apply_update(app: tauri::AppHandle) -> Result<(), String> {
    update::apply(&app)
}

/// Switches the main window between compact (small, always on top, only the office) and normal.
#[tauri::command]
pub async fn set_compact(app: tauri::AppHandle, compact: bool) -> Result<(), String> {
    crate::desktop::set_compact(&app, compact).map_err(|e| e.to_string())
}

/// The largest side of a custom app icon (the decoder in `desktop` checks it too, but only after
/// decoding; this check reads the PNG header first).
const MAX_ICON_SIDE: u32 = 1024;

/// A PNG's declared size, from its IHDR chunk (width and height at bytes 16..24, big-endian).
/// None for bytes that are not a PNG header; the decoder reports those.
fn png_size(bytes: &[u8]) -> Option<(u32, u32)> {
    let header = bytes.get(..24)?;
    if !header.starts_with(b"\x89PNG\r\n\x1a\n") || &header[12..16] != b"IHDR" {
        return None;
    }
    Some((u32::from_be_bytes(header[16..20].try_into().ok()?), u32::from_be_bytes(header[20..24].try_into().ok()?)))
}

/// Refuses a PNG whose declared sides are too large before anything allocates the decoded image:
/// a 2 MiB file can otherwise expand into gigabytes of pixels.
fn check_icon_size(bytes: &[u8]) -> Result<(), String> {
    if let Some((width, height)) = png_size(bytes)
        && (width > MAX_ICON_SIDE || height > MAX_ICON_SIDE)
    {
        return Err(format!("the icon is {width}x{height}; at most {MAX_ICON_SIDE}x{MAX_ICON_SIDE} is allowed"));
    }
    Ok(())
}

/// Sets the running app's window and tray icon from PNG bytes, or restores the default with `None`.
/// The choice is saved in Agentopia's data folder and applied again at the next start.
#[tauri::command]
pub async fn set_app_icon(app: tauri::AppHandle, png: Option<Vec<u8>>) -> Result<(), String> {
    if let Some(bytes) = &png {
        check_icon_size(bytes)?;
    }
    crate::desktop::set_app_icon(&app, png)
}

fn hook_target(rt: &RuntimeHandle, harness: Harness) -> Result<HookTarget, String> {
    installer::target_for(harness, &rt.hook_paths).ok_or_else(|| format!("Agentopia has no live updates for {}", harness.label()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_download_request_without_a_platform_means_windows() {
        assert_eq!(download_platform(None), Os::Windows, "no platform must resolve to Windows");
        assert_eq!(download_platform(Some(Os::Macos)), Os::Macos, "an explicit macOS request is honoured");
    }

    #[test]
    fn long_signature_text_is_refused_before_parsing() {
        assert!(check_signatures_text("aider, goose").is_ok());
        assert!(check_signatures_text(&"a".repeat(MAX_SIGNATURES_TEXT)).is_ok(), "the limit itself is allowed");
        let err = check_signatures_text(&"a".repeat(MAX_SIGNATURES_TEXT + 1)).unwrap_err();
        assert!(err.contains("16 KiB"), "{err}");
    }

    #[test]
    fn a_png_with_huge_declared_sides_is_refused_before_decoding() {
        let png = include_bytes!("../icons/32x32.png");
        let (w, h) = png_size(png).expect("the bundled icon is a PNG");
        assert!(w > 0 && h > 0);
        assert!(check_icon_size(png).is_ok());
        let mut bomb = png.to_vec();
        bomb[16..20].copy_from_slice(&50_000u32.to_be_bytes());
        bomb[20..24].copy_from_slice(&50_000u32.to_be_bytes());
        let err = check_icon_size(&bomb).unwrap_err();
        assert!(err.contains("1024x1024"), "{err}");
        assert!(check_icon_size(b"not a png").is_ok(), "the decoder reports non-PNG bytes");
    }

    #[test]
    fn a_download_request_is_checked_against_the_static_catalog() {
        assert!(product_download("not-a-product", None, None).unwrap_err().contains("unknown product"));
        assert!(product_download("dsh", None, None).unwrap_err().contains("terminal tool"), "a CLI row never launches a browser");
        assert!(product_download("dsh_tui", Some(Os::Macos), None).unwrap_err().contains("terminal tool"), "a TUI row never launches a browser");
        // The Hermes Windows action follows the vendor's Windows 11 22H2 floor: an older build
        // and an unknown build both get no action, and nothing is launched.
        assert!(product_download("hermes_desktop", None, Some(19_045)).unwrap_err().contains("22H2"));
        assert!(product_download("hermes_desktop", None, None).unwrap_err().contains("22H2"));
    }

    #[test]
    fn the_system_explorer_is_used_by_full_path_when_known() {
        let exe = explorer_exe().to_string_lossy().to_lowercase();
        assert!(exe.ends_with("explorer.exe"), "{exe}");
        if std::env::var_os("SystemRoot").is_some() {
            assert!(exe.contains(":\\"), "a full path, not a name the working folder could shadow: {exe}");
        }
    }
}
