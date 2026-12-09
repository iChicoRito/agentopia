mod adapters;
mod agents;
mod commands;
mod desktop;
mod events;
mod history;
mod hook_protocol;
mod integrations;
mod layouts;
mod logging;
mod monitor;
mod notify;
mod settings;
mod storage;
mod update;

use tauri::Manager;

/// Held in app state so the log writer flushes until the app exits.
struct LogGuard(#[allow(dead_code)] tracing_appender::non_blocking::WorkerGuard);

/// Run by the uninstaller (`agentopia.exe --uninstall-cleanup`, never during an update):
/// removes our Codex hooks and our OpenCode plugin, logging to the app log. Never fails the uninstall.
pub fn uninstall_cleanup() {
    use integrations::installer;
    let env = |k: &str| std::env::var_os(k);
    let _guard = env("LOCALAPPDATA").and_then(|l| logging::init(&std::path::PathBuf::from(l).join(installer::IDENTIFIER).join("logs")).ok());
    let exe_dir = std::env::current_exe().ok().and_then(|e| e.parent().map(std::path::Path::to_path_buf)).unwrap_or_default();
    let Some(paths) = installer::cleanup_paths(env, &exe_dir) else {
        tracing::warn!("uninstall cleanup: the user folders are not set; nothing removed");
        return;
    };
    for (harness, result) in installer::remove_all(&paths, events::time::now_ms()) {
        match result {
            Ok(true) => tracing::info!(harness = harness.as_str(), "uninstall cleanup: our hooks removed"),
            Ok(false) => tracing::info!(harness = harness.as_str(), "uninstall cleanup: none of ours installed"),
            Err(e) => tracing::warn!(harness = harness.as_str(), error = %format!("{e:#}"), "uninstall cleanup failed"),
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // first: a second launch hands over to the running app (and its one database and pipe), then exits
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if !desktop::starts_hidden(&argv) {
                desktop::show_main(app);
            }
        }))
        // used from Rust only (save_settings); off until the user turns it on; --hidden starts in the tray
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec![desktop::HIDDEN_FLAG])))
        // used from Rust only: the monitor thread shows notices from the backend state machine
        .plugin(tauri_plugin_notification::init())
        .on_window_event(|window, event| {
            if window.label() != desktop::MAIN_WINDOW {
                return;
            }
            match event {
                // the window's X hides it to the tray; Quit is in the tray menu
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    desktop::hide_main(window.app_handle());
                }
                // minimize and restore come as resizes
                tauri::WindowEvent::Resized(_) => desktop::send_visible(window),
                _ => {}
            }
        })
        .setup(|app| {
            let log_dir = app.path().app_log_dir()?;
            let guard = logging::init(&log_dir)?;
            app.manage(LogGuard(guard));
            tracing::info!(version = env!("CARGO_PKG_VERSION"), "Agentopia started");

            let db = storage::Db::open(&app.path().app_data_dir()?.join("agentic-office.db"))?;
            let runtime = monitor::runtime::start(app.handle().clone(), db)?;
            app.manage(runtime);
            app.manage(desktop::CompactBounds::default());
            desktop::build_tray(app)?;
            // the icon the user applied last time, before the window can be seen
            desktop::apply_saved_icon(app.handle());
            // the window is created hidden; autostart passes --hidden to start in the tray
            if desktop::starts_hidden(&std::env::args().collect::<Vec<_>>()) {
                desktop::hide_main(app.handle());
            } else {
                desktop::show_main(app.handle());
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::get_recent_events,
            commands::get_monitor_status,
            commands::preview_hooks,
            commands::apply_hooks,
            commands::open_product_download,
            commands::set_generic_signatures,
            commands::set_integration_enabled,
            commands::set_compact,
            commands::set_app_icon,
            commands::get_settings,
            commands::save_settings,
            commands::check_for_update,
            commands::download_update,
            commands::apply_update,
            commands::list_sessions,
            commands::get_replay,
            commands::set_agent_color,
            commands::list_layouts,
            commands::read_layout,
            commands::open_layouts_folder,
            commands::list_offices,
            commands::read_office,
            commands::save_office,
            commands::delete_office,
            commands::rename_office,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
