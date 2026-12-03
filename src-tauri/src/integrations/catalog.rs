//! The product catalog: desktop apps and extra CLIs that are not `Harness`es.
//!
//! A product row is installation and process presence only. It never creates an agent:
//! agents still come from an adapter, a hook, or the user's Other-tools signatures.

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::events::Harness;

pub const PRODUCT_IDS: [&str; 14] = [
    "antigravity",
    "antigravity_cli",
    "claude_desktop",
    "chatgpt_desktop",
    "opencode_desktop",
    "deepseek_desktop",
    "dsh",
    "dsh_tui",
    "command_code",
    "command_code_desktop",
    "pi",
    "omp",
    "hermes",
    "hermes_desktop",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ProductKind {
    Cli,
    Desktop,
    Tui,
}

#[derive(Debug, Clone, Copy)]
pub enum Install {
    Command { command: &'static str, needs_npm: bool },
    Download { url: &'static str },
}

#[derive(Debug, Clone, Copy)]
pub struct ProductSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub kind: ProductKind,
    /// The existing card that owns agent evidence for this product, when there is one.
    pub harness: Option<Harness>,
    pub install: Install,
}

/// One product's installation method. `Command` is shown copy-ready and run by the user;
/// `Download` opens the official page in the system browser.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ProductInstall {
    Command { command: String, needs: Option<String> },
    Download { url: String },
}

/// Serialized product row. One per product ID.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductStatus {
    pub id: String,
    pub name: String,
    pub kind: ProductKind,
    pub installed: bool,
    pub found: Vec<String>,
    pub program: Option<String>,
    /// Top-level processes of this product in the latest scan. Presence only.
    pub running: usize,
    pub install: Option<ProductInstall>,
    pub harness: Option<Harness>,
}

/// Detection result before status fields are joined in.
#[derive(Debug, Clone, PartialEq)]
pub struct DetectedProduct {
    pub id: &'static str,
    /// Real installation evidence: an executable, script, package registration, or installed package.
    pub installed: bool,
    /// Paths and evidence shown in the UI. A Store data folder can be here without proving install.
    pub found: Vec<String>,
    pub program: Option<String>,
}

/// Store package families known from vendor/AppX evidence. Exact only; never prefix guesses.
const CHATGPT_FAMILY: &str = "OpenAI.Codex_2p2nqsd0c76g0";
const CLAUDE_FAMILIES: [&str; 2] = ["AnthropicPBC.Claude_fnn82j28hfe8t", "Claude_pzs8sxrjxfjjc"];
const HERMES_FAMILIES: [&str; 3] = [
    "NousResearchInc.HermesAgent_sznbd6dv1j3v4",
    "NousResearch.HermesBundled_e60prshbsznhj",
    "NousResearch.Hermes_e60prshbsznhj",
];

#[cfg(windows)]
mod appx {
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;

    const ERROR_SUCCESS: i32 = 0;
    const ERROR_INSUFFICIENT_BUFFER: i32 = 122;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetPackagesByPackageFamily(
            package_family_name: *const u16,
            count: *mut u32,
            package_full_names: *mut *mut u16,
            buffer_length: *mut u32,
            buffer: *mut u16,
        ) -> i32;
    }

    /// Is a package with this exact family name registered for the current user?
    /// One bounded query; the first pass already returns the package count.
    pub fn is_registered(family: &str) -> bool {
        let name: Vec<u16> = std::ffi::OsStr::new(family).encode_wide().chain(Some(0)).collect();
        let mut count = 0u32;
        let mut buffer_length = 0u32;
        // SAFETY: a NUL-terminated family name and two out-parameters are valid; NULL asks
        // Windows for the count only. Nothing is retained after the call.
        let code = unsafe {
            GetPackagesByPackageFamily(name.as_ptr(), &mut count, ptr::null_mut(), &mut buffer_length, ptr::null_mut())
        };
        (code == ERROR_SUCCESS || code == ERROR_INSUFFICIENT_BUFFER) && count > 0
    }
}

#[cfg(not(windows))]
mod appx {
    pub fn is_registered(_family: &str) -> bool {
        false
    }
}

const ANTIGRAVITY: ProductSpec = ProductSpec {
    id: "antigravity",
    name: "Antigravity",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Generic),
    install: Install::Download { url: "https://antigravity.google/download" },
};
const ANTIGRAVITY_CLI: ProductSpec = ProductSpec {
    id: "antigravity_cli",
    name: "Antigravity CLI",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "irm https://antigravity.google/cli/install.ps1 | iex", needs_npm: false },
};
const CLAUDE_DESKTOP: ProductSpec = ProductSpec {
    id: "claude_desktop",
    name: "Claude Desktop",
    kind: ProductKind::Desktop,
    // Its Code tab is the existing Claude Code transcript, not a second stream.
    harness: Some(Harness::ClaudeCode),
    install: Install::Download { url: "https://claude.ai/download" },
};
const CHATGPT_DESKTOP: ProductSpec = ProductSpec {
    id: "chatgpt_desktop",
    name: "ChatGPT Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Codex),
    install: Install::Download { url: "https://apps.microsoft.com/detail/9plm9xgg6vks" },
};
const OPENCODE_DESKTOP: ProductSpec = ProductSpec {
    id: "opencode_desktop",
    name: "OpenCode Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::OpenCode),
    install: Install::Download { url: "https://opencode.ai/download" },
};
const DEEPSEEK_DESKTOP: ProductSpec = ProductSpec {
    id: "deepseek_desktop",
    name: "DeepSeek Harness Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Generic),
    install: Install::Download { url: "https://download.deepseek.com/desktop/dsh-latest-windows-x64.exe" },
};
const DSH: ProductSpec = ProductSpec {
    id: "dsh",
    name: "DeepSeek Harness CLI",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "npm.cmd install -g @deepseek-ai/dsh", needs_npm: true },
};
const DSH_TUI: ProductSpec = ProductSpec {
    id: "dsh_tui",
    name: "DeepSeek TUI (dsh-tui)",
    kind: ProductKind::Tui,
    harness: Some(Harness::Generic),
    install: Install::Command {
        command: "npm.cmd install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui",
        needs_npm: true,
    },
};
const COMMAND_CODE: ProductSpec = ProductSpec {
    id: "command_code",
    name: "Command Code",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "npm.cmd install -g command-code", needs_npm: true },
};
const COMMAND_CODE_DESKTOP: ProductSpec = ProductSpec {
    id: "command_code_desktop",
    name: "Command Code Desktop",
    kind: ProductKind::Desktop,
    harness: None,
    install: Install::Download { url: "https://commandcode.ai/download/windows" },
};
const PI: ProductSpec = ProductSpec {
    id: "pi",
    name: "Pi",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "irm https://pi.dev/install.ps1 | iex", needs_npm: false },
};
const OMP: ProductSpec = ProductSpec {
    id: "omp",
    name: "OMP",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "irm https://omp.sh/install.ps1 | iex", needs_npm: false },
};
const HERMES: ProductSpec = ProductSpec {
    id: "hermes",
    name: "Hermes Agent",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    install: Install::Command { command: "iex (irm https://hermes-agent.nousresearch.com/install.ps1)", needs_npm: false },
};
const HERMES_DESKTOP: ProductSpec = ProductSpec {
    id: "hermes_desktop",
    name: "Hermes Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Generic),
    install: Install::Download { url: "https://hermes-agent.nousresearch.com/" },
};

pub const PRODUCTS: [ProductSpec; 14] = [
    ANTIGRAVITY,
    ANTIGRAVITY_CLI,
    CLAUDE_DESKTOP,
    CHATGPT_DESKTOP,
    OPENCODE_DESKTOP,
    DEEPSEEK_DESKTOP,
    DSH,
    DSH_TUI,
    COMMAND_CODE,
    COMMAND_CODE_DESKTOP,
    PI,
    OMP,
    HERMES,
    HERMES_DESKTOP,
];

pub fn spec(id: &str) -> Option<&'static ProductSpec> {
    PRODUCTS.iter().find(|p| p.id == id)
}

pub fn install_for(spec: &ProductSpec, npm_available: bool) -> ProductInstall {
    match spec.install {
        Install::Command { command, needs_npm } => ProductInstall::Command {
            command: command.to_string(),
            needs: (needs_npm && !npm_available).then(|| "Node.js (npm)".to_string()),
        },
        Install::Download { url } => ProductInstall::Download { url: url.to_string() },
    }
}

/// What each product has on this computer. `installed` is real evidence; `found` may also show
/// a stale Store data folder, which is never installation and never an agent.
pub fn detect(home: &Path, path_var: Option<&OsStr>, dirs: &[PathBuf], env: impl Fn(&str) -> Option<OsString>) -> Vec<DetectedProduct> {
    detect_with(home, path_var, dirs, env, appx::is_registered)
}

/// Same detection with the AppX registration lookup injected, so tests never depend on packages
/// installed on the test machine.
pub fn detect_with(
    home: &Path,
    path_var: Option<&OsStr>,
    dirs: &[PathBuf],
    env: impl Fn(&str) -> Option<OsString>,
    registered: impl Fn(&str) -> bool,
) -> Vec<DetectedProduct> {
    debug_assert_eq!(PRODUCT_IDS.len(), PRODUCTS.len());
    PRODUCTS.iter().map(|p| detect_one(p, home, path_var, dirs, &env, &registered)).collect()
}

fn detect_one(
    spec: &ProductSpec,
    home: &Path,
    path_var: Option<&OsStr>,
    dirs: &[PathBuf],
    env: &impl Fn(&str) -> Option<OsString>,
    registered: &impl Fn(&str) -> bool,
) -> DetectedProduct {
    let local = env("LOCALAPPDATA").map(PathBuf::from);
    let appdata = env("APPDATA").map(PathBuf::from);
    let program_files = env("ProgramFiles").map(PathBuf::from);
    let mut installed = false;
    let mut found = Vec::new();
    let mut program = None;

    match spec.id {
        "antigravity" => {
            if let Some(local) = &local {
                for name in ["Antigravity.exe", "Antigravity IDE.exe"] {
                    file(&mut found, &mut program, local.join("Programs").join("antigravity").join(name));
                }
            }
        }
        "antigravity_cli" => {
            program = find_program("agy", path_var, dirs).or_else(|| {
                local.as_ref().and_then(|l| existing_file(l.join("agy").join("bin").join("agy.exe")))
            });
            push_program(&mut found, program.as_ref());
        }
        "claude_desktop" => {
            if let Some(local) = &local {
                claude_desktop_paths(local, program_files.as_deref(), &mut found, &mut program);
            }
            // Actual current-user AppX registration; AppData leftovers are not used.
            for family in CLAUDE_FAMILIES {
                if registered(family) {
                    installed = true;
                    push_text(&mut found, format!("AppX:{family}"));
                    break;
                }
            }
        }
        "chatgpt_desktop" => {
            if let Some(pf) = &program_files
                && let Some(exe) = windows_apps_exe(pf, "OpenAI.Codex_", "app/ChatGPT.exe")
            {
                file(&mut found, &mut program, exe);
            }
            if registered(CHATGPT_FAMILY) {
                installed = true;
                push_text(&mut found, format!("AppX:{CHATGPT_FAMILY}"));
            }
            if let Some(local) = &local {
                // Store data can exist for a removed app. It is shown, never install evidence.
                let package = local.join("Packages").join(CHATGPT_FAMILY);
                if package.is_dir() {
                    push_path(&mut found, package);
                }
            }
        }
        "opencode_desktop" => {
            if let Some(local) = &local {
                // electron-builder one-click default; not observed installed on this machine.
                let candidates = [
                    local.join("Programs").join("OpenCode").join("OpenCode.exe"),
                    local.join("Programs").join("opencode").join("OpenCode.exe"),
                ];
                first_existing(&candidates, &mut found, &mut program);
            }
        }
        "deepseek_desktop" => {
            if let Some(local) = &local {
                // electron-builder default from the official Desktop packaging config; not observed installed.
                file(
                    &mut found,
                    &mut program,
                    local.join("Programs").join("DeepSeek Harness").join("DeepSeek Harness.exe"),
                );
            }
        }
        "dsh" => {
            program = find_program("dsh", path_var, dirs);
            push_program(&mut found, program.as_ref());
            if let Some(appdata) = &appdata {
                installed |= package_dir(&mut found, appdata.join("npm").join("node_modules").join("@deepseek-ai").join("dsh"));
            }
        }
        "dsh_tui" => {
            program = find_program("dsh-tui", path_var, dirs).or_else(|| find_program("dst", path_var, dirs));
            push_program(&mut found, program.as_ref());
            if let Some(appdata) = &appdata {
                installed |= package_dir(
                    &mut found,
                    appdata.join("npm").join("node_modules").join("@deepseek-harness-tui").join("dsh-tui"),
                );
            }
        }
        "command_code" => {
            program = find_program("cmdc", path_var, dirs)
                .or_else(|| find_program("command-code", path_var, dirs))
                .or_else(|| find_program("commandcode", path_var, dirs));
            push_program(&mut found, program.as_ref());
            if let Some(appdata) = &appdata {
                installed |= package_dir(&mut found, appdata.join("npm").join("node_modules").join("command-code"));
            }
        }
        "command_code_desktop" => {
            let mut candidates = vec![
                local.as_ref().map(|l| l.join("Programs").join("Command Code").join("Command Code.exe")),
                local.as_ref().map(|l| l.join("Programs").join("command-code").join("Command Code.exe")),
            ];
            if let Some(pf) = &program_files {
                candidates.push(Some(pf.join("Command Code").join("Command Code.exe")));
            }
            if let Some(path) = candidates.into_iter().flatten().find(|p| p.is_file()) {
                push_program(&mut found, Some(&path));
                program = Some(path);
            }
        }
        "pi" => {
            program = find_program("pi", path_var, dirs);
            push_program(&mut found, program.as_ref());
            let launcher = home.join(".pi").join("agent").join("bin").join("pi-launcher.js");
            if launcher.is_file() {
                push_path(&mut found, launcher);
                installed = true;
            }
        }
        "omp" => {
            program = find_program("omp", path_var, dirs);
            push_program(&mut found, program.as_ref());
            if let Some(local) = &local {
                let exe = local.join("omp").join("omp.exe");
                if exe.is_file() {
                    push_program(&mut found, Some(&exe));
                    program.get_or_insert(exe);
                }
            }
        }
        "hermes" => {
            program = find_program("hermes", path_var, dirs);
            push_program(&mut found, program.as_ref());
            if let Some(local) = &local {
                let exe = local.join("hermes").join("bin").join("hermes.exe");
                if exe.is_file() {
                    push_program(&mut found, Some(&exe));
                    program.get_or_insert(exe);
                }
            }
        }
        "hermes_desktop" => {
            for family in HERMES_FAMILIES {
                if let Some(local) = &local {
                    let package = local.join("Packages").join(family);
                    if package.is_dir() {
                        // AppData package data only; it does not prove the MSIX is registered.
                        push_path(&mut found, package);
                    }
                }
                if registered(family) {
                    installed = true;
                    push_text(&mut found, format!("AppX:{family}"));
                }
            }
            if let Some(local) = &local {
                // The packaged MSIX and the native per-user install are separate evidence.
                for exe in [
                    local.join("Programs").join("Hermes").join("Hermes Agent.exe"),
                    local.join("Programs").join("Hermes").join("Hermes.exe"),
                    local.join("hermes").join("Hermes Agent.exe"),
                    local.join("hermes").join("Hermes.exe"),
                ] {
                    if exe.is_file() {
                        push_program(&mut found, Some(&exe));
                        program.get_or_insert(exe);
                        break;
                    }
                }
            }
        }
        _ => {}
    }

    DetectedProduct {
        id: spec.id,
        installed: installed || program.is_some(),
        found,
        program: program.map(|p| p.display().to_string()),
    }
}

fn find_program(name: &str, path_var: Option<&OsStr>, dirs: &[PathBuf]) -> Option<PathBuf> {
    super::find_program(name, path_var, dirs)
}

fn existing_file(path: PathBuf) -> Option<PathBuf> {
    path.is_file().then_some(path)
}

fn file(found: &mut Vec<String>, program: &mut Option<PathBuf>, path: PathBuf) {
    if path.is_file() {
        program.get_or_insert_with(|| path.clone());
        push_path(found, path);
    }
}

fn first_existing(paths: &[PathBuf], found: &mut Vec<String>, program: &mut Option<PathBuf>) {
    if let Some(path) = paths.iter().find(|p| p.is_file()) {
        program.get_or_insert_with(|| path.clone());
        push_path(found, path.clone());
    }
}

fn push_program(found: &mut Vec<String>, program: Option<&PathBuf>) {
    if let Some(path) = program {
        push_path(found, path.clone());
    }
}

fn push_path(found: &mut Vec<String>, path: PathBuf) {
    push_text(found, path.display().to_string());
}

fn push_text(found: &mut Vec<String>, text: String) {
    if !found.contains(&text) {
        found.push(text);
    }
}

/// Shows a real installed npm package folder and reports it as installation evidence.
fn package_dir(found: &mut Vec<String>, dir: PathBuf) -> bool {
    if dir.is_dir() {
        push_path(found, dir);
        true
    } else {
        false
    }
}

/// A child directory whose name starts with `prefix`. Files are never package evidence.
fn find_child_with_prefix(dir: &Path, prefix: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().find_map(|entry| {
        let path = entry.path();
        let matches = path
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|name| name.starts_with(prefix));
        (matches && entry.file_type().is_ok_and(|t| t.is_dir())).then_some(path)
    })
}

/// A real executable in a WindowsApps package folder; ACL failures are simply "not found".
fn windows_apps_exe(program_files: &Path, prefix: &str, relative: &str) -> Option<PathBuf> {
    let package = find_child_with_prefix(&program_files.join("WindowsApps"), prefix)?;
    let exe = package.join(relative);
    exe.is_file().then_some(exe)
}

/// Claude Desktop's current Squirrel install, its versioned app folder, and its app alias.
/// The MSIX package folder is optional: WindowsApps is ACL-restricted on some machines.
fn claude_desktop_paths(local: &Path, program_files: Option<&Path>, found: &mut Vec<String>, program: &mut Option<PathBuf>) {
    let root = local.join("AnthropicClaude");
    for name in ["claude.exe", "Claude.exe"] {
        file(found, program, root.join(name));
    }
    if let Ok(entries) = std::fs::read_dir(&root) {
        for entry in entries.flatten() {
            let path = entry.path();
            let versioned = path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("app-"));
            if versioned {
                for name in ["claude.exe", "Claude.exe"] {
                    file(found, program, path.join(name));
                }
            }
        }
    }
    for name in ["claude-desktop.exe", "Claude.exe"] {
        file(found, program, local.join("Microsoft").join("WindowsApps").join(name));
    }
    if let Some(pf) = program_files {
        let windows_apps = pf.join("WindowsApps");
        for prefix in ["Claude_", "AnthropicPBC.Claude_"] {
            if let Some(package) = find_child_with_prefix(&windows_apps, prefix) {
                for name in ["claude.exe", "Claude.exe"] {
                    file(found, program, package.join("app").join(name));
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env<'a>(local: &'a Path, appdata: &'a Path, program_files: &'a Path) -> impl Fn(&str) -> Option<OsString> + 'a {
        move |key| match key {
            "LOCALAPPDATA" => Some(local.as_os_str().to_owned()),
            "APPDATA" => Some(appdata.as_os_str().to_owned()),
            "ProgramFiles" => Some(program_files.as_os_str().to_owned()),
            _ => None,
        }
    }

    #[test]
    fn every_product_id_is_unique_and_listed_once() {
        let ids: Vec<&str> = PRODUCTS.iter().map(|p| p.id).collect();
        assert_eq!(ids, PRODUCT_IDS);
        let mut sorted = ids.clone();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(sorted.len(), ids.len());
    }

    #[test]
    fn every_product_has_one_install_method() {
        for p in PRODUCTS {
            match p.install {
                Install::Command { command, .. } => assert!(!command.trim().is_empty(), "{}", p.id),
                Install::Download { url } => assert!(url.starts_with("https://"), "{}", p.id),
            }
        }
    }

    #[test]
    fn install_options_keep_the_old_public_split() {
        let command = spec("dsh").unwrap();
        assert_eq!(
            install_for(command, false),
            ProductInstall::Command {
                command: "npm.cmd install -g @deepseek-ai/dsh".into(),
                needs: Some("Node.js (npm)".into())
            }
        );
        assert_eq!(
            install_for(command, true),
            ProductInstall::Command { command: "npm.cmd install -g @deepseek-ai/dsh".into(), needs: None }
        );
        let download = spec("antigravity").unwrap();
        assert_eq!(
            install_for(download, true),
            ProductInstall::Download { url: "https://antigravity.google/download".into() }
        );
        assert!(spec("not-a-product").is_none());
    }

    #[test]
    fn detects_verified_windows_paths_without_config_only_folders() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let write = |p: PathBuf| {
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(&p, "").unwrap();
        };
        write(local.path().join("Programs/antigravity/Antigravity.exe"));
        write(local.path().join("agy/bin/agy.exe"));
        write(local.path().join("Programs/OpenCode/OpenCode.exe"));
        write(local.path().join("Programs/Command Code/Command Code.exe"));
        write(local.path().join("omp/omp.exe"));
        write(local.path().join("hermes/bin/hermes.exe"));
        write(local.path().join("Programs/Hermes/Hermes Agent.exe"));
        write(home.path().join(".pi/agent/bin/pi-launcher.js"));
        std::fs::create_dir_all(local.path().join("Packages/OpenAI.Codex_2p2nqsd0c76g0")).unwrap();
        // Config-only trees must not count as installed.
        std::fs::create_dir_all(home.path().join(".dsh")).unwrap();
        std::fs::create_dir_all(home.path().join(".claude")).unwrap();
        std::fs::create_dir_all(appdata.path().join("Claude")).unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        let installed = |id: &str| found.iter().find(|p| p.id == id).unwrap().installed;

        for id in [
            "antigravity",
            "antigravity_cli",
            "opencode_desktop",
            "command_code_desktop",
            "omp",
            "hermes",
            "hermes_desktop",
            "pi",
        ] {
            assert!(installed(id), "{id}");
        }
        for id in ["dsh", "claude_desktop", "chatgpt_desktop"] {
            assert!(!installed(id), "{id} needs real install evidence");
        }
    }

    #[test]
    fn stale_store_data_is_not_install_evidence() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(local.path().join("Packages/OpenAI.Codex_2p2nqsd0c76g0")).unwrap();
        std::fs::create_dir_all(local.path().join("Packages").join(HERMES_FAMILIES[0])).unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        let chatgpt = found.iter().find(|p| p.id == "chatgpt_desktop").unwrap();
        assert!(!chatgpt.installed, "leftover Store data is not installation");
        assert!(chatgpt.found.iter().any(|p| p.contains("OpenAI.Codex_2p2nqsd0c76g0")));
        let hermes = found.iter().find(|p| p.id == "hermes_desktop").unwrap();
        assert!(!hermes.installed, "leftover Hermes data is not installation");
        assert!(hermes.found.iter().any(|p| p.contains(HERMES_FAMILIES[0])));
    }

    #[test]
    fn confirmed_appx_registration_is_install_evidence() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |family| family == CHATGPT_FAMILY);
        let chatgpt = found.iter().find(|p| p.id == "chatgpt_desktop").unwrap();
        assert!(chatgpt.installed);
        assert!(chatgpt.found.iter().any(|p| p == &format!("AppX:{CHATGPT_FAMILY}")));

        let found = detect_with(home.path(), None, &[], &e, |family| family == CLAUDE_FAMILIES[0]);
        let claude = found.iter().find(|p| p.id == "claude_desktop").unwrap();
        assert!(claude.installed);
        assert!(claude.found.iter().any(|p| p == &format!("AppX:{}", CLAUDE_FAMILIES[0])));

        let found = detect_with(home.path(), None, &[], &e, |family| family == HERMES_FAMILIES[0]);
        let hermes = found.iter().find(|p| p.id == "hermes_desktop").unwrap();
        assert!(hermes.installed);
        assert!(hermes.found.iter().any(|p| p == &format!("AppX:{}", HERMES_FAMILIES[0])));
    }

    #[cfg(windows)]
    #[test]
    fn appx_lookup_for_an_unknown_family_is_false() {
        assert!(!appx::is_registered("Agentopia.NoSuchPackage_0000000000000"));
    }

    #[test]
    fn package_prefix_must_be_a_directory() {
        let local = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(local.path().join("Packages")).unwrap();
        std::fs::write(local.path().join("Packages/Hermes_file"), "").unwrap();
        assert!(find_child_with_prefix(&local.path().join("Packages"), "Hermes_").is_none());

        std::fs::create_dir_all(local.path().join("Packages/Hermes_dir")).unwrap();
        assert!(find_child_with_prefix(&local.path().join("Packages"), "Hermes_").is_some());
    }

    #[test]
    fn product_rows_serialize_with_the_documented_shape() {
        let status = ProductStatus {
            id: "dsh".into(),
            name: "DeepSeek Harness CLI".into(),
            kind: ProductKind::Cli,
            installed: false,
            found: vec![],
            program: None,
            running: 1,
            install: Some(ProductInstall::Command { command: "npm.cmd install -g @deepseek-ai/dsh".into(), needs: None }),
            harness: Some(Harness::Generic),
        };
        let value = serde_json::to_value(status).unwrap();
        assert_eq!(value["id"], "dsh");
        assert_eq!(value["kind"], "cli");
        assert_eq!(value["running"], 1);
        assert_eq!(value["harness"], "generic");
        assert_eq!(value["install"]["kind"], "command");
        assert_eq!(value["install"]["command"], "npm.cmd install -g @deepseek-ai/dsh");
    }

    #[test]
    fn claude_desktop_needs_an_executable_not_appdata_config() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(appdata.path().join("Claude")).unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let none = detect_with(home.path(), None, &[], &e, |_| false);
        assert!(none.iter().find(|p| p.id == "claude_desktop").unwrap().found.is_empty());

        let exe = local.path().join("AnthropicClaude/app-1.0/claude.exe");
        std::fs::create_dir_all(exe.parent().unwrap()).unwrap();
        std::fs::write(&exe, "").unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        let program = found.iter().find(|p| p.id == "claude_desktop").unwrap().program.as_ref().unwrap();
        assert_eq!(Path::new(program), exe);

        let msix = pf.path().join("WindowsApps/AnthropicPBC.Claude_1.0/app/Claude.exe");
        std::fs::create_dir_all(msix.parent().unwrap()).unwrap();
        std::fs::write(&msix, "").unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        assert!(found
            .iter()
            .find(|p| p.id == "claude_desktop")
            .unwrap()
            .found
            .iter()
            .any(|p| Path::new(p) == msix));
    }
}
