// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // the uninstaller runs this (never during an update); no window, no Tauri
    if std::env::args().any(|a| a == "--uninstall-cleanup") {
        agentic_office_lib::uninstall_cleanup();
        return;
    }
    agentic_office_lib::run()
}
