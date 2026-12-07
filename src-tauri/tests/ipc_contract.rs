//! Registration drift: every command the window invokes must be in the Tauri handler list.
//!
//! Both sides are read as text, so a renamed or dropped command fails here without starting the
//! app or a Tauri runtime.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use regex::Regex;

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("the repository root next to src-tauri")
        .to_path_buf()
}

fn read(relative: &str) -> String {
    let path = repo_root().join(relative);
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("cannot read {}: {error}", path.display()))
}

/// `invoke("command")` and `invoke<Return>("command")` in the TypeScript IPC module.
fn invoked_commands(source: &str) -> BTreeSet<String> {
    let pattern = Regex::new(r#"invoke(?:\s*<[^()]*>)?\s*\(\s*"([^"]+)""#).expect("a valid command pattern");
    pattern.captures_iter(source).map(|capture| capture[1].to_string()).collect()
}

/// The `commands::name` entries inside `invoke_handler(tauri::generate_handler![...])`.
fn registered_commands(source: &str) -> BTreeSet<String> {
    let start = source.find("generate_handler![").expect("src/lib.rs has an invoke_handler list");
    let list = &source[start..];
    let end = list.find("])").expect("the invoke_handler list ends");
    let pattern = Regex::new(r"commands::([A-Za-z0-9_]+)").expect("a valid command pattern");
    pattern.captures_iter(&list[..end]).map(|capture| capture[1].to_string()).collect()
}

#[test]
fn every_command_the_window_invokes_is_registered() {
    let invoked = invoked_commands(&read("src/ipc/backend.ts"));
    let registered = registered_commands(&read("src-tauri/src/lib.rs"));

    // Guards against a scanner that silently found nothing after the call syntax changed.
    assert!(invoked.len() >= 20, "found only {} invoke() commands in src/ipc/backend.ts", invoked.len());
    assert!(
        registered.len() >= 20,
        "found only {} registered commands in src-tauri/src/lib.rs",
        registered.len()
    );
    assert!(invoked.contains("get_monitor_status"), "the invoke scanner missed a known command");
    assert!(registered.contains("get_monitor_status"), "the handler scanner missed a known command");

    let missing: Vec<&str> = invoked
        .iter()
        .filter(|name| !registered.contains(name.as_str()))
        .map(String::as_str)
        .collect();
    assert!(
        missing.is_empty(),
        "src/ipc/backend.ts invokes commands that src-tauri/src/lib.rs does not register: {missing:?}"
    );
}

#[test]
fn no_invoked_command_starts_with_install() {
    let invoked = invoked_commands(&read("src/ipc/backend.ts"));
    let install: Vec<&str> = invoked.iter().filter(|name| name.starts_with("install_")).map(String::as_str).collect();
    assert!(install.is_empty(), "install execution is back in the IPC surface: {install:?}");
}
