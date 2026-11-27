//! Which coding harnesses are installed on this computer, and how Agentic Office follows each one.

pub mod hooks_json;
pub mod installer;

use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::events::Harness;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Monitoring {
    /// Followed through its own files and processes, with no setup.
    Passive,
    /// Found here, but Agentic Office cannot follow it yet.
    NotSupported,
}

/// One row of the Integrations screen.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Integration {
    pub harness: Harness,
    /// Program and config folders found; empty when the harness is not installed.
    pub found: Vec<String>,
    pub monitoring: Monitoring,
    /// Harness processes running now.
    pub running: usize,
    /// Newest stored event from this harness.
    pub last_event_ms: Option<i64>,
    /// Our hook entries, for a harness that gets hooks (Codex) and is installed here.
    pub hooks: Option<installer::HookInfo>,
    /// False for an adapter built only from the harness's docs: Gemini CLI is not installed here.
    pub verified: bool,
    /// The user has not turned this harness off.
    pub enabled: bool,
}

/// Program name and config folders (relative to the home folder) of each harness.
/// Claude's config folders come from its adapter, which also knows Orca profiles.
/// Gemini CLI: `~/.gemini/tmp` (its session data), not `~/.gemini`, which Google Antigravity also uses.
const KNOWN: [(Harness, &str, &[&str]); 4] = [
    (Harness::ClaudeCode, "claude", &[]),
    (Harness::Codex, "codex", &[".codex"]),
    (Harness::OpenCode, "opencode", &[".local/share/opencode", ".config/opencode"]),
    (Harness::GeminiCli, "gemini", &[".gemini/tmp"]),
];

/// For each known harness: its program on PATH, then the config folders that exist.
pub fn detect(home: &Path, path_var: Option<&OsStr>, claude_dirs: &[PathBuf]) -> Vec<(Harness, Vec<PathBuf>)> {
    KNOWN
        .iter()
        .map(|&(harness, program, dirs)| {
            let mut found: Vec<PathBuf> = find_program(program, path_var).into_iter().collect();
            if harness == Harness::ClaudeCode {
                found.extend(claude_dirs.iter().cloned());
            }
            let under_home = dirs.iter().map(|rel| rel.split('/').fold(home.to_path_buf(), |p, part| p.join(part)));
            found.extend(under_home.filter(|dir| dir.is_dir()));
            (harness, found)
        })
        .collect()
}

/// The first `<name>.exe` or `<name>.cmd` on PATH, in the order a terminal looks.
pub fn find_program(name: &str, path_var: Option<&OsStr>) -> Option<PathBuf> {
    std::env::split_paths(path_var?)
        .flat_map(|dir| ["exe", "cmd"].map(|ext| dir.join(format!("{name}.{ext}"))))
        .find(|p| p.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found_for(list: &[(Harness, Vec<PathBuf>)], harness: Harness) -> Vec<PathBuf> {
        list.iter().find(|(h, _)| *h == harness).map(|(_, found)| found.clone()).expect("harness listed")
    }

    #[test]
    fn finds_program_on_path() {
        let bin = tempfile::tempdir().unwrap();
        let empty = tempfile::tempdir().unwrap();
        std::fs::write(bin.path().join("codex.cmd"), "").unwrap();
        let path = std::env::join_paths([empty.path(), bin.path()]).unwrap();
        assert_eq!(find_program("codex", Some(path.as_os_str())), Some(bin.path().join("codex.cmd")));
        assert_eq!(find_program("gemini", Some(path.as_os_str())), None);
        assert_eq!(find_program("codex", None), None);
    }

    #[test]
    fn detects_config_folders_per_harness() {
        let home = tempfile::tempdir().unwrap();
        for dir in [".codex", ".local/share/opencode", ".gemini/tmp"] {
            std::fs::create_dir_all(home.path().join(dir)).unwrap();
        }
        let claude_dirs = vec![home.path().join(".claude")];
        let list = detect(home.path(), None, &claude_dirs);
        let order: Vec<Harness> = list.iter().map(|(h, _)| *h).collect();
        assert_eq!(order, [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli]);
        assert_eq!(found_for(&list, Harness::ClaudeCode), claude_dirs);
        assert_eq!(found_for(&list, Harness::Codex), [home.path().join(".codex")]);
        assert_eq!(found_for(&list, Harness::OpenCode), [home.path().join(".local").join("share").join("opencode")]);
        assert_eq!(found_for(&list, Harness::GeminiCli), [home.path().join(".gemini").join("tmp")]);
    }

    #[test]
    fn missing_harness_has_nothing_found() {
        let home = tempfile::tempdir().unwrap();
        // Google Antigravity also keeps data in ~/.gemini; that is not Gemini CLI
        std::fs::create_dir_all(home.path().join(".gemini").join("antigravity")).unwrap();
        let list = detect(home.path(), None, &[]);
        assert_eq!(list.len(), 4);
        assert!(list.iter().all(|(_, found)| found.is_empty()));
    }
}
