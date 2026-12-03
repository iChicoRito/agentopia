//! Which coding harnesses are installed on this computer, and how Agentic Office follows each one.
//! A missing harness offers its official installer command (see `install`).

pub mod catalog;
pub mod hooks_json;
pub mod install;
pub mod installer;

use std::ffi::{OsStr, OsString};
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

/// One known harness as found on this computer.
#[derive(Debug, Clone, PartialEq)]
pub struct Detected {
    pub harness: Harness,
    /// The harness's CLI program, when found.
    pub program: Option<PathBuf>,
    /// Its config folders that exist.
    pub dirs: Vec<PathBuf>,
}

/// One row of the Integrations screen.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Integration {
    pub harness: Harness,
    /// Program and config folders found; empty when the harness is not installed.
    pub found: Vec<String>,
    /// Full path of the harness's CLI, when found.
    pub program: Option<String>,
    pub monitoring: Monitoring,
    /// Harness processes running now.
    pub running: usize,
    /// Newest stored event from this harness.
    pub last_event_ms: Option<i64>,
    /// Our hook entries, for a harness that gets hooks (Codex) and is installed here.
    pub hooks: Option<installer::HookInfo>,
    /// The harness's official installer command, when its CLI is not found; None for Generic and an installed harness.
    pub install: Option<install::InstallOption>,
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

/// The harness's CLI program name; None for Generic.
pub fn program_name(harness: Harness) -> Option<&'static str> {
    KNOWN.iter().find(|entry| entry.0 == harness).map(|entry| entry.1)
}

/// Where the harnesses' installers put their programs: built from environment variables and the home
/// folder, never a user name, and checked after PATH.
pub fn install_dirs(home: &Path, env: impl Fn(&str) -> Option<OsString>) -> Vec<PathBuf> {
    let mut dirs = vec![home.join(".local").join("bin")];
    if let Some(appdata) = env("APPDATA") {
        dirs.push(PathBuf::from(appdata).join("npm"));
    }
    dirs.push(home.join(".bun").join("bin"));
    dirs.push(home.join("scoop").join("shims"));
    if let Some(local) = env("LOCALAPPDATA") {
        dirs.push(PathBuf::from(local).join("Microsoft").join("WinGet").join("Links"));
    }
    dirs.push(home.join(".opencode").join("bin"));
    dirs
}

/// The first `<name>.exe` or `<name>.cmd` on PATH, in the order a terminal looks, then in `dirs`.
pub fn find_program(name: &str, path_var: Option<&OsStr>, dirs: &[PathBuf]) -> Option<PathBuf> {
    let on_path = path_var.into_iter().flat_map(std::env::split_paths);
    on_path
        .chain(dirs.iter().cloned())
        .flat_map(|dir| ["exe", "cmd"].map(|ext| dir.join(format!("{name}.{ext}"))))
        .find(|p| p.is_file())
}

/// npm on PATH, or in `%ProgramFiles%\nodejs`; None when neither is found.
pub fn find_npm(path_var: Option<&OsStr>) -> Option<PathBuf> {
    let nodejs: Vec<PathBuf> = std::env::var_os("ProgramFiles").map(|p| PathBuf::from(p).join("nodejs")).into_iter().collect();
    find_program("npm", path_var, &nodejs)
}

/// For each known harness: its program and the config folders that exist.
pub fn detect(home: &Path, path_var: Option<&OsStr>, dirs: &[PathBuf], claude_dirs: &[PathBuf]) -> Vec<Detected> {
    KNOWN
        .iter()
        .map(|&(harness, program, config)| {
            let mut found: Vec<PathBuf> = Vec::new();
            if harness == Harness::ClaudeCode {
                found.extend(claude_dirs.iter().cloned());
            }
            let under_home = config.iter().map(|rel| rel.split('/').fold(home.to_path_buf(), |p, part| p.join(part)));
            found.extend(under_home.filter(|dir| dir.is_dir()));
            Detected { harness, program: find_program(program, path_var, dirs), dirs: found }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found_for(list: &[Detected], harness: Harness) -> Detected {
        list.iter().find(|d| d.harness == harness).cloned().expect("harness listed")
    }

    #[test]
    fn finds_program_on_path() {
        let bin = tempfile::tempdir().unwrap();
        let empty = tempfile::tempdir().unwrap();
        std::fs::write(bin.path().join("codex.cmd"), "").unwrap();
        let path = std::env::join_paths([empty.path(), bin.path()]).unwrap();
        assert_eq!(find_program("codex", Some(path.as_os_str()), &[]), Some(bin.path().join("codex.cmd")));
        assert_eq!(find_program("gemini", Some(path.as_os_str()), &[]), None);
        assert_eq!(find_program("codex", None, &[]), None);
    }

    #[test]
    fn finds_program_in_a_well_known_install_folder() {
        let home = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(home.path().join(".local").join("bin")).unwrap();
        std::fs::create_dir_all(appdata.path().join("npm")).unwrap();
        let claude = home.path().join(".local").join("bin").join("claude.exe");
        let codex = appdata.path().join("npm").join("codex.cmd");
        std::fs::write(&claude, "").unwrap();
        std::fs::write(&codex, "").unwrap();
        let dirs = install_dirs(home.path(), |k| (k == "APPDATA").then(|| appdata.path().as_os_str().to_owned()));
        assert_eq!(find_program("claude", None, &dirs), Some(claude.clone()));
        assert_eq!(find_program("codex", None, &dirs), Some(codex.clone()));
        let list = detect(home.path(), None, &dirs, &[]);
        assert_eq!(found_for(&list, Harness::ClaudeCode).program, Some(claude));
        assert_eq!(found_for(&list, Harness::Codex).program, Some(codex));
    }

    #[test]
    fn detects_config_folders_per_harness() {
        let home = tempfile::tempdir().unwrap();
        for dir in [".codex", ".local/share/opencode", ".gemini/tmp"] {
            std::fs::create_dir_all(home.path().join(dir)).unwrap();
        }
        let claude_dirs = vec![home.path().join(".claude")];
        let list = detect(home.path(), None, &[], &claude_dirs);
        let order: Vec<Harness> = list.iter().map(|d| d.harness).collect();
        assert_eq!(order, [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli]);
        assert_eq!(found_for(&list, Harness::ClaudeCode).dirs, claude_dirs);
        assert_eq!(found_for(&list, Harness::Codex).dirs, [home.path().join(".codex")]);
        assert_eq!(found_for(&list, Harness::OpenCode).dirs, [home.path().join(".local").join("share").join("opencode")]);
        assert_eq!(found_for(&list, Harness::GeminiCli).dirs, [home.path().join(".gemini").join("tmp")]);
        assert!(list.iter().all(|d| d.program.is_none()), "no CLI folders in a fresh home");
    }

    #[test]
    fn missing_harness_has_nothing_found() {
        let home = tempfile::tempdir().unwrap();
        // Google Antigravity also keeps data in ~/.gemini; that is not Gemini CLI
        std::fs::create_dir_all(home.path().join(".gemini").join("antigravity")).unwrap();
        let list = detect(home.path(), None, &[], &[]);
        assert_eq!(list.len(), 4);
        assert!(list.iter().all(|d| d.dirs.is_empty() && d.program.is_none()));
    }

    #[test]
    fn program_name_for_every_harness() {
        assert_eq!(program_name(Harness::ClaudeCode), Some("claude"));
        assert_eq!(program_name(Harness::Codex), Some("codex"));
        assert_eq!(program_name(Harness::OpenCode), Some("opencode"));
        assert_eq!(program_name(Harness::GeminiCli), Some("gemini"));
        assert_eq!(program_name(Harness::Generic), None);
    }
}
