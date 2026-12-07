//! Which coding harnesses are installed on this computer, and how Agentic Office follows each one.
//! A missing harness shows its vendor's copyable commands (see `install`); Agentopia never runs them.

pub mod catalog;
pub mod hooks_json;
pub mod install;
pub mod installer;

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::events::Harness;
use install::{Evidence, EvidenceKind, InstallCommand, InstallStatus};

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
    /// What each found program and config folder proves.
    pub evidence: Vec<Evidence>,
    /// Every location the program lookup checked.
    pub looked_in: Vec<String>,
}

/// One row of the Integrations screen.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Integration {
    pub harness: Harness,
    /// The row's product kind: every named harness is a CLI. Null for Other tools.
    pub kind: Option<catalog::ProductKind>,
    /// Installation evidence: detected, files found only, or not detected. Null for Other tools.
    pub status: Option<InstallStatus>,
    pub evidence: Vec<Evidence>,
    /// Every location the program lookup checked. Empty for Other tools.
    pub looked_in: Vec<String>,
    /// The executable and alias names the harness is invoked as. Empty for Other tools.
    pub programs: &'static [&'static str],
    /// Vendor commands shown to copy. Empty for Other tools.
    pub commands: &'static [InstallCommand],
    /// The vendor page for installing or finding the harness.
    pub guide_url: Option<&'static str>,
    /// A short verified explanation, when the entry needs one.
    pub note: Option<&'static str>,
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

/// The documented standalone Codex CLI command directory:
/// `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin`. The installer puts it on the user PATH, but
/// Agentopia's own PATH is frozen at start, so the lookup checks the folder itself too.
pub fn codex_standalone_dir(env: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    env("LOCALAPPDATA").map(|local| PathBuf::from(local).join("Programs").join("OpenAI").join("Codex").join("bin"))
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
    find_program_matching(name, path_var, dirs, |_| true)
}

/// The first candidate that also satisfies `keep`, so a rejected alias (a desktop executable)
/// does not hide a later real hit on PATH.
pub fn find_program_matching(
    name: &str,
    path_var: Option<&OsStr>,
    dirs: &[PathBuf],
    keep: impl Fn(&Path) -> bool,
) -> Option<PathBuf> {
    let on_path = path_var.into_iter().flat_map(std::env::split_paths);
    on_path
        .chain(dirs.iter().cloned())
        .flat_map(|dir| ["exe", "cmd"].map(move |ext| dir.join(format!("{name}.{ext}"))))
        .find(|p| p.is_file() && keep(p))
}

/// Claude Desktop ships its own `claude.exe` (a Squirrel install or a Store app alias), which is
/// a desktop product, not the Claude Code CLI; the process matcher keeps the same split.
fn is_claude_desktop_executable(path: &Path) -> bool {
    let text = path.to_string_lossy().to_ascii_lowercase().replace('\\', "/");
    text.contains("/anthropicclaude/") || text.contains("/windowsapps/")
}

/// For each known harness: its program, the config folders that exist, the evidence each gives,
/// and every location the program lookup checked. `codex_standalone` is added only to Codex's lookup.
pub fn detect(
    home: &Path,
    path_var: Option<&OsStr>,
    dirs: &[PathBuf],
    claude_dirs: &[PathBuf],
    codex_standalone: Option<&Path>,
) -> Vec<Detected> {
    KNOWN
        .iter()
        .map(|&(harness, program, config)| {
            let mut found: Vec<PathBuf> = Vec::new();
            if harness == Harness::ClaudeCode {
                found.extend(claude_dirs.iter().cloned());
            }
            let under_home = config.iter().map(|rel| rel.split('/').fold(home.to_path_buf(), |p, part| p.join(part)));
            found.extend(under_home.filter(|dir| dir.is_dir()));

            let mut search = dirs.to_vec();
            if harness == Harness::Codex && let Some(dir) = codex_standalone {
                search.push(dir.to_path_buf());
            }
            let program = find_program_matching(program, path_var, &search, |path| {
                harness != Harness::ClaudeCode || !is_claude_desktop_executable(path)
            });

            let mut evidence: Vec<Evidence> = Vec::new();
            let mut looked_in: Vec<String> = Vec::new();
            if path_var.is_some() {
                looked_in.push("PATH".to_string());
            }
            for dir in &search {
                push_looked_in(&mut looked_in, dir);
            }
            if let Some(path) = &program {
                evidence.push(Evidence { path: path.display().to_string(), kind: EvidenceKind::Program });
            }
            for dir in &found {
                evidence.push(Evidence { path: dir.display().to_string(), kind: EvidenceKind::Config });
            }
            Detected { harness, program, dirs: found, evidence, looked_in }
        })
        .collect()
}

fn push_looked_in(list: &mut Vec<String>, dir: &Path) {
    let text = dir.display().to_string();
    if !list.contains(&text) {
        list.push(text);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found_for(list: &[Detected], harness: Harness) -> Detected {
        list.iter().find(|d| d.harness == harness).cloned().expect("harness listed")
    }

    fn status(list: &[Detected], harness: Harness) -> InstallStatus {
        install::status_of(&found_for(list, harness).evidence)
    }

    fn env_with<'a>(local: &'a Path, appdata: &'a Path, program_files: &'a Path) -> impl Fn(&str) -> Option<OsString> + 'a {
        move |key| match key {
            "LOCALAPPDATA" => Some(local.as_os_str().to_owned()),
            "APPDATA" => Some(appdata.as_os_str().to_owned()),
            "ProgramFiles" => Some(program_files.as_os_str().to_owned()),
            _ => None,
        }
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
    fn a_desktop_alias_before_the_cli_does_not_hide_the_cli() {
        let home = tempfile::tempdir().unwrap();
        let alias = tempfile::tempdir().unwrap();
        let cli = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(alias.path().join("WindowsApps")).unwrap();
        std::fs::write(alias.path().join("WindowsApps").join("claude.exe"), "").unwrap();
        std::fs::write(cli.path().join("claude.cmd"), "").unwrap();

        let path = std::env::join_paths([alias.path().join("WindowsApps"), cli.path().to_path_buf()]).unwrap();
        let list = detect(home.path(), Some(path.as_os_str()), &[], &[], None);
        let program = found_for(&list, Harness::ClaudeCode).program.expect("the CLI is found past the desktop alias");
        assert!(program.ends_with("claude.cmd"), "got {}", program.display());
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
        let list = detect(home.path(), None, &dirs, &[], None);
        assert_eq!(found_for(&list, Harness::ClaudeCode).program, Some(claude));
        assert_eq!(found_for(&list, Harness::Codex).program, Some(codex));
        assert_eq!(status(&list, Harness::Codex), InstallStatus::Detected);
        assert!(found_for(&list, Harness::Codex).looked_in.iter().any(|p| p.ends_with("npm")));
    }

    #[test]
    fn the_codex_standalone_directory_is_checked_off_path_and_only_for_codex() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let bin = local.path().join("Programs").join("OpenAI").join("Codex").join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::write(bin.join("codex.exe"), "").unwrap();
        let env = env_with(local.path(), appdata.path(), pf.path());
        let dirs = install_dirs(home.path(), &env);
        let standalone = codex_standalone_dir(&env).expect("LOCALAPPDATA set");
        assert_eq!(standalone, bin, "the documented command directory");

        let list = detect(home.path(), None, &dirs, &[], Some(standalone.as_path()));
        let codex = found_for(&list, Harness::Codex);
        assert_eq!(codex.program, Some(bin.join("codex.exe")), "found without PATH");
        assert_eq!(status(&list, Harness::Codex), InstallStatus::Detected);
        assert!(codex.looked_in.iter().any(|p| Path::new(p) == standalone.as_path()));
        assert!(
            !found_for(&list, Harness::ClaudeCode).looked_in.iter().any(|p| Path::new(p) == standalone.as_path()),
            "the Codex folder is not part of another harness's lookup"
        );
    }

    #[test]
    fn a_packaged_claude_desktop_executable_is_not_the_claude_code_cli() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();

        // Claude Desktop's Store alias sits in WindowsApps, which is normally on PATH.
        let alias = local.path().join("Microsoft").join("WindowsApps").join("claude.exe");
        std::fs::create_dir_all(alias.parent().unwrap()).unwrap();
        std::fs::write(&alias, "").unwrap();
        let path = std::env::join_paths([alias.parent().unwrap()]).unwrap();
        let list = detect(home.path(), Some(path.as_os_str()), &[], &[], None);
        let claude = found_for(&list, Harness::ClaudeCode);
        assert_eq!(claude.program, None, "the desktop app alias is not the CLI");
        assert_eq!(status(&list, Harness::ClaudeCode), InstallStatus::NotDetected);
        assert!(claude.looked_in.iter().any(|p| p == "PATH"), "the lookup still says where it looked");

        // The Squirrel install folder is desktop evidence too.
        let squirrel = local.path().join("AnthropicClaude").join("app-1.0").join("claude.exe");
        std::fs::create_dir_all(squirrel.parent().unwrap()).unwrap();
        std::fs::write(&squirrel, "").unwrap();
        let list = detect(home.path(), None, &[squirrel.parent().unwrap().to_path_buf()], &[], None);
        assert_eq!(found_for(&list, Harness::ClaudeCode).program, None);

        // The CLI in its own install folder is still found.
        let cli = home.path().join(".local").join("bin").join("claude.exe");
        std::fs::create_dir_all(cli.parent().unwrap()).unwrap();
        std::fs::write(&cli, "").unwrap();
        let list = detect(home.path(), None, &[home.path().join(".local").join("bin")], &[], None);
        assert_eq!(found_for(&list, Harness::ClaudeCode).program, Some(cli));
        assert_eq!(status(&list, Harness::ClaudeCode), InstallStatus::Detected);
    }

    #[test]
    fn config_folders_are_files_found_only_evidence() {
        let home = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(home.path().join(".codex")).unwrap();
        let list = detect(home.path(), None, &[], &[], None);
        let codex = found_for(&list, Harness::Codex);
        assert_eq!(status(&list, Harness::Codex), InstallStatus::FilesFoundOnly);
        assert_eq!(codex.evidence, vec![Evidence { path: home.path().join(".codex").display().to_string(), kind: EvidenceKind::Config }]);
        assert_eq!(codex.dirs, [home.path().join(".codex")]);
    }

    #[test]
    fn detects_config_folders_per_harness() {
        let home = tempfile::tempdir().unwrap();
        for dir in [".codex", ".local/share/opencode", ".gemini/tmp"] {
            std::fs::create_dir_all(home.path().join(dir)).unwrap();
        }
        let claude_dirs = vec![home.path().join(".claude")];
        let list = detect(home.path(), None, &[], &claude_dirs, None);
        let order: Vec<Harness> = list.iter().map(|d| d.harness).collect();
        assert_eq!(order, [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli]);
        assert_eq!(found_for(&list, Harness::ClaudeCode).dirs, claude_dirs);
        assert_eq!(found_for(&list, Harness::Codex).dirs, [home.path().join(".codex")]);
        assert_eq!(found_for(&list, Harness::OpenCode).dirs, [home.path().join(".local").join("share").join("opencode")]);
        assert_eq!(found_for(&list, Harness::GeminiCli).dirs, [home.path().join(".gemini").join("tmp")]);
        assert!(list.iter().all(|d| d.program.is_none()), "no CLI folders in a fresh home");
        for harness in [Harness::Codex, Harness::OpenCode, Harness::GeminiCli] {
            assert_eq!(status(&list, harness), InstallStatus::FilesFoundOnly, "{harness:?}");
        }
    }

    #[test]
    fn missing_harness_has_nothing_found() {
        let home = tempfile::tempdir().unwrap();
        // Google Antigravity also keeps data in ~/.gemini; that is not Gemini CLI
        std::fs::create_dir_all(home.path().join(".gemini").join("antigravity")).unwrap();
        let list = detect(home.path(), None, &[], &[], None);
        assert_eq!(list.len(), 4);
        assert!(list.iter().all(|d| d.dirs.is_empty() && d.program.is_none()));
        assert!(list.iter().all(|d| d.evidence.is_empty()));
    }
}
