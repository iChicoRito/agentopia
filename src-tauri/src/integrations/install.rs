//! The official installer command of each harness, and a visible PowerShell window that runs it.

use std::ffi::{OsStr, OsString};
use std::path::Path;

use serde::Serialize;

use crate::events::Harness;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallOption {
    /// The exact official command, shown to the user.
    pub command: String,
    /// What the command needs first, when it is not on this computer (e.g. "Node.js (npm)").
    pub needs: Option<String>,
}

/// The exact official commands, verified against the vendors' docs on 2026-11-30.
/// `npm.cmd`, never plain `npm`: PowerShell's execution policy can block the npm.ps1 shim.
const CLAUDE_CODE: &str = "irm https://claude.ai/install.ps1 | iex";
const CODEX: &str = "npm.cmd install -g @openai/codex";
const GEMINI_CLI: &str = "npm.cmd install -g @google/gemini-cli";
const OPEN_CODE: &str = "npm.cmd install -g @opencode/cli";

/// The command for `harness` and whether it runs through npm; None for Generic (no installer).
fn entry(harness: Harness) -> Option<(&'static str, bool)> {
    match harness {
        Harness::ClaudeCode => Some((CLAUDE_CODE, false)),
        Harness::Codex => Some((CODEX, true)),
        Harness::GeminiCli => Some((GEMINI_CLI, true)),
        Harness::OpenCode => Some((OPEN_CODE, true)),
        Harness::Generic => None,
    }
}

fn missing_npm(uses_npm: bool, npm_available: bool) -> bool {
    uses_npm && !npm_available
}

/// What the Integrations screen offers for a missing harness; None for Generic and an installed one.
pub fn option(harness: Harness, program_found: bool, npm_available: bool) -> Option<InstallOption> {
    if program_found {
        return None;
    }
    let (command, uses_npm) = entry(harness)?;
    let needs = missing_npm(uses_npm, npm_available).then(|| "Node.js (npm)".to_string());
    Some(InstallOption { command: command.to_string(), needs })
}

/// The command to run for `install_harness`, or why it cannot run.
pub fn command_for(harness: Harness, program_found: bool, npm_available: bool) -> Result<&'static str, String> {
    let Some((command, uses_npm)) = entry(harness) else {
        return Err("Agentopia cannot install Other tools; add its program names instead".to_string());
    };
    if program_found {
        return Err(format!("{} is already installed on this computer", harness.label()));
    }
    if missing_npm(uses_npm, npm_available) {
        return Err(format!(
            "installing {} needs Node.js (npm); install it from https://nodejs.org and try again",
            harness.label()
        ));
    }
    Ok(command)
}

/// The folder to put in front of the installer window's PATH: the one `npm.cmd` was found in, for
/// a harness whose command runs through npm; None for Claude Code and when npm was not found.
pub fn npm_dir(harness: Harness, npm: Option<&Path>) -> Option<&Path> {
    entry(harness).filter(|(_, uses_npm)| *uses_npm).and_then(|_| npm.and_then(Path::parent))
}

/// The system PowerShell by full path: Windows searches the app's working folder before System32,
/// so a planted `powershell.exe` next to it would otherwise run instead.
fn powershell_exe() -> OsString {
    std::env::var_os("SystemRoot")
        .map(|root| {
            Path::new(&root)
                .join("System32")
                .join("WindowsPowerShell")
                .join("v1.0")
                .join("powershell.exe")
                .into_os_string()
        })
        .unwrap_or_else(|| "powershell.exe".into())
}

/// Opens one visible PowerShell console running `command`; returns once the window is open.
/// `npm_dir` (when given) goes in front of the child's PATH: the app's PATH is frozen at start, so
/// an npm.cmd installed while the app runs is found by the installer window only this way.
pub fn spawn(command: &str, npm_dir: Option<&Path>) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
    let mut window = std::process::Command::new(powershell_exe());
    window.args(["-NoLogo", "-NoExit", "-Command", command]).creation_flags(CREATE_NEW_CONSOLE);
    if let Some(dir) = npm_dir {
        window.env("PATH", with_dir_first(dir, std::env::var_os("PATH").as_deref()));
    }
    window.spawn().map(drop).map_err(|e| format!("cannot open the installer window: {e}"))
}

/// `dir` first, then the current PATH.
fn with_dir_first(dir: &Path, path_var: Option<&OsStr>) -> OsString {
    let paths = std::iter::once(dir.to_path_buf()).chain(path_var.into_iter().flat_map(std::env::split_paths));
    std::env::join_paths(paths).unwrap_or_else(|_| dir.as_os_str().to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_supported_harness_has_its_official_command() {
        assert_eq!(command_for(Harness::ClaudeCode, false, true), Ok("irm https://claude.ai/install.ps1 | iex"));
        assert_eq!(command_for(Harness::Codex, false, true), Ok("npm.cmd install -g @openai/codex"));
        assert_eq!(command_for(Harness::GeminiCli, false, true), Ok("npm.cmd install -g @google/gemini-cli"));
        assert_eq!(command_for(Harness::OpenCode, false, true), Ok("npm.cmd install -g @opencode/cli"));
        assert!(command_for(Harness::Generic, false, true).is_err(), "Other tools has no installer");
    }

    #[test]
    fn an_installed_harness_is_refused() {
        assert!(command_for(Harness::Codex, true, true).is_err());
    }

    #[test]
    fn npm_based_commands_need_npm() {
        for harness in [Harness::Codex, Harness::GeminiCli, Harness::OpenCode] {
            let err = command_for(harness, false, false).unwrap_err();
            assert!(err.contains("Node.js"), "{harness:?}: {err}");
        }
        assert_eq!(command_for(Harness::ClaudeCode, false, false), Ok(CLAUDE_CODE), "Claude Code does not need npm");
    }

    #[test]
    fn the_installer_window_finds_a_new_npm_first() {
        let npm = Path::new(r"C:\Program Files\nodejs\npm.cmd");
        let node = Path::new(r"C:\Program Files\nodejs");
        let rest = std::env::join_paths([Path::new(r"C:\Windows")]).unwrap();
        assert_eq!(
            with_dir_first(node, Some(rest.as_os_str())),
            std::env::join_paths([node, Path::new(r"C:\Windows")]).unwrap()
        );
        assert_eq!(with_dir_first(node, None), node.as_os_str().to_owned());
        assert_eq!(npm_dir(Harness::ClaudeCode, Some(npm)), None, "Claude Code does not run through npm");
        assert_eq!(npm_dir(Harness::Codex, Some(npm)), Some(node));
        assert_eq!(npm_dir(Harness::Codex, None), None);
    }

    #[test]
    fn the_installer_window_runs_the_system_powershell() {
        let exe = powershell_exe().to_string_lossy().to_lowercase();
        assert!(exe.ends_with("powershell.exe"), "{exe}");
        if std::env::var_os("SystemRoot").is_some() {
            assert!(
                exe.ends_with(r"system32\windowspowershell\v1.0\powershell.exe"),
                "a full System32 path, not a name the working folder could shadow: {exe}"
            );
        }
    }

    #[test]
    fn option_only_for_a_missing_harness() {
        assert_eq!(option(Harness::Codex, true, true), None, "installed: no install button");
        assert_eq!(option(Harness::Generic, false, true), None, "Other tools: no installer");
        let no_npm = option(Harness::GeminiCli, false, false).unwrap();
        assert_eq!(no_npm.command, GEMINI_CLI);
        assert_eq!(no_npm.needs.as_deref(), Some("Node.js (npm)"));
        let ready = option(Harness::GeminiCli, false, true).unwrap();
        assert_eq!(ready.needs, None);
        let claude = option(Harness::ClaudeCode, false, false).unwrap();
        assert_eq!((claude.command.as_str(), claude.needs), (CLAUDE_CODE, None), "Claude Code does not need npm");
    }
}
