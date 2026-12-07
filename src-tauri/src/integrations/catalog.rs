//! The product catalog: desktop apps and extra CLIs that are not `Harness`es.
//!
//! A product row is installation and process presence only. It never creates an agent:
//! agents still come from an adapter, a hook, or the user's Other-tools signatures.
//!
//! The commands and download links are the approved vendor values for milestone 19, task 2
//! (verified 2026-12-07). Agentopia never runs an installer; the screen copies a command or
//! opens a static page.

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::install::{self, Download, Evidence, EvidenceKind, InstallCommand, InstallStatus, Os, Shell};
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

/// The Windows 11 22H2 build number, the vendor's floor for the Hermes desktop app.
const WINDOWS_11_22H2: u64 = 22621;

#[derive(Debug, Clone, Copy)]
pub struct ProductSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub kind: ProductKind,
    /// The existing card that owns agent evidence for this product, when there is one.
    pub harness: Option<Harness>,
    /// The executable and alias names the product is invoked as. Display only.
    pub programs: &'static [&'static str],
    /// Vendor commands shown to copy. Empty for a desktop row and for Gemini CLI.
    pub commands: &'static [InstallCommand],
    /// Official downloads by platform. Empty for a terminal row.
    pub downloads: &'static [Download],
    /// The vendor page for installing or finding it, when there is one.
    pub guide_url: Option<&'static str>,
    /// A short verified explanation for an access, community, launch-only or platform limit.
    pub note: Option<&'static str>,
    /// The Windows build the product needs, when the vendor states one.
    pub min_windows_build: Option<u64>,
}

/// Serialized product row. One per product ID.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductStatus {
    pub id: String,
    pub name: String,
    pub kind: ProductKind,
    pub status: InstallStatus,
    pub evidence: Vec<Evidence>,
    /// Every location and package registration the lookup checked.
    pub looked_in: Vec<String>,
    /// The executable and alias names the product is invoked as. Display only.
    pub programs: &'static [&'static str],
    pub commands: &'static [InstallCommand],
    pub downloads: Vec<Download>,
    pub guide_url: Option<&'static str>,
    pub note: Option<&'static str>,
    /// Installation evidence only. A running process is its own field.
    pub installed: bool,
    pub found: Vec<String>,
    pub program: Option<String>,
    /// Top-level processes of this product in the latest scan. Presence only.
    pub running: usize,
    pub harness: Option<Harness>,
}

/// Detection result before status fields are joined in.
#[derive(Debug, Clone, PartialEq)]
pub struct DetectedProduct {
    pub id: &'static str,
    /// Installation evidence: an executable, package or AppX registration, files only, or nothing.
    pub status: InstallStatus,
    pub evidence: Vec<Evidence>,
    /// Every location and package registration the lookup checked.
    pub looked_in: Vec<String>,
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
    programs: &["Antigravity.exe", "Antigravity IDE.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://antigravity.google/download/",
            requirements: None,
        },
        Download {
            os: Os::Macos,
            url: "https://antigravity.google/download/",
            requirements: None,
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const ANTIGRAVITY_CLI: ProductSpec = ProductSpec {
    id: "antigravity_cli",
    name: "Antigravity CLI",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    programs: &["agy"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: "irm https://antigravity.google/cli/install.ps1 | iex",
            needs: None,
            source_url: "https://antigravity.google/docs/getting-started/",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
            needs: None,
            source_url: "https://antigravity.google/docs/getting-started/",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const CLAUDE_DESKTOP: ProductSpec = ProductSpec {
    id: "claude_desktop",
    name: "Claude Desktop",
    kind: ProductKind::Desktop,
    // Its Code tab is the existing Claude Code transcript, not a second stream.
    harness: Some(Harness::ClaudeCode),
    programs: &["claude.exe", "Claude.exe", "claude-desktop.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://claude.com/download",
            requirements: None,
        },
        Download {
            os: Os::Macos,
            url: "https://claude.com/download",
            requirements: None,
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const CHATGPT_DESKTOP: ProductSpec = ProductSpec {
    id: "chatgpt_desktop",
    name: "ChatGPT Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Codex),
    programs: &["ChatGPT.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://apps.microsoft.com/detail/9plm9xgg6vks",
            requirements: None,
        },
        Download {
            os: Os::Macos,
            url: "https://chatgpt.com/download/",
            requirements: None,
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const OPENCODE_DESKTOP: ProductSpec = ProductSpec {
    id: "opencode_desktop",
    name: "OpenCode Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::OpenCode),
    programs: &["OpenCode.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://opencode.ai/product",
            requirements: None,
        },
        Download {
            os: Os::Macos,
            url: "https://opencode.ai/product",
            requirements: None,
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const DEEPSEEK_DESKTOP: ProductSpec = ProductSpec {
    id: "deepseek_desktop",
    name: "DeepSeek Harness Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Generic),
    programs: &["DeepSeek Harness.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://deepseek.com/harness/",
            requirements: Some("Windows x64"),
        },
        Download {
            os: Os::Macos,
            url: "https://deepseek.com/harness/",
            requirements: Some("Apple Silicon"),
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const DSH: ProductSpec = ProductSpec {
    id: "dsh",
    name: "DeepSeek Harness CLI",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    programs: &["dsh"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Cmd,
            command: "npx @deepseek-ai/dsh web",
            needs: Some("Node.js"),
            source_url: "https://github.com/deepseek-ai/deepseek-harness",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "npx @deepseek-ai/dsh web",
            needs: Some("Node.js"),
            source_url: "https://github.com/deepseek-ai/deepseek-harness",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: Some("Run with Node.js. This starts the Web UI and may leave no permanent dsh command on PATH."),
    min_windows_build: None,
};
const DSH_TUI: ProductSpec = ProductSpec {
    id: "dsh_tui",
    name: "DeepSeek TUI (dsh-tui)",
    kind: ProductKind::Tui,
    harness: Some(Harness::Generic),
    programs: &["dsh-tui", "dst"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Cmd,
            command: "npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui",
            needs: Some("Node.js 24.9+ and pnpm 10+"),
            source_url: "https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/getting-started.en.md",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui",
            needs: Some("Node.js 24.9+ and pnpm 10+"),
            source_url: "https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/getting-started.en.md",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: Some("Community-maintained DeepSeek Harness plugin."),
    min_windows_build: None,
};
const COMMAND_CODE: ProductSpec = ProductSpec {
    id: "command_code",
    name: "Command Code",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    // The vendor documents `cmdc` on native Windows and `command-code` everywhere else.
    programs: &["cmdc", "command-code"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Cmd,
            command: "npm i -g command-code@latest",
            needs: Some("Node.js 22+"),
            source_url: "https://commandcode.ai/docs/quickstart",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "npm i -g command-code@latest",
            needs: Some("Node.js 22+"),
            source_url: "https://commandcode.ai/docs/quickstart",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const COMMAND_CODE_DESKTOP: ProductSpec = ProductSpec {
    id: "command_code_desktop",
    name: "Command Code Desktop",
    kind: ProductKind::Desktop,
    harness: None,
    programs: &["Command Code.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://commandcode.ai/docs/desktop",
            requirements: None,
        },
        Download {
            os: Os::Macos,
            url: "https://commandcode.ai/docs/desktop",
            requirements: None,
        },
    ],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const PI: ProductSpec = ProductSpec {
    id: "pi",
    name: "Pi",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    programs: &["pi"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: r#"powershell -c "irm https://pi.dev/install.ps1 | iex""#,
            needs: None,
            source_url: "https://pi.dev",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://pi.dev/install.sh | sh",
            needs: None,
            source_url: "https://pi.dev",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const OMP: ProductSpec = ProductSpec {
    id: "omp",
    name: "OMP",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    programs: &["omp"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: "irm https://omp.sh/install.ps1 | iex",
            needs: None,
            source_url: "https://omp.sh/docs/install",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://omp.sh/install | sh",
            needs: None,
            source_url: "https://omp.sh/docs/install",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const HERMES: ProductSpec = ProductSpec {
    id: "hermes",
    name: "Hermes Agent",
    kind: ProductKind::Cli,
    harness: Some(Harness::Generic),
    programs: &["hermes"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: "iex (irm https://hermes-agent.nousresearch.com/install.ps1)",
            needs: None,
            source_url: "https://hermes-agent.nousresearch.com/docs/getting-started/installation",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash",
            needs: None,
            source_url: "https://hermes-agent.nousresearch.com/docs/getting-started/installation",
        },
    ],
    downloads: &[],
    guide_url: None,
    note: None,
    min_windows_build: None,
};
const HERMES_DESKTOP: ProductSpec = ProductSpec {
    id: "hermes_desktop",
    name: "Hermes Desktop",
    kind: ProductKind::Desktop,
    harness: Some(Harness::Generic),
    programs: &["Hermes Agent.exe", "Hermes.exe"],
    commands: &[],
    downloads: &[
        Download {
            os: Os::Windows,
            url: "https://apps.microsoft.com/detail/9PMXK8CZC7KR",
            requirements: Some("Windows 11 22H2+"),
        },
        Download {
            os: Os::Macos,
            url: "https://hermes-agent.nousresearch.com/#downloads",
            requirements: Some("macOS 13+, Apple Silicon"),
        },
    ],
    guide_url: Some("https://hermes-agent.nousresearch.com/docs/getting-started/platform-support"),
    note: None,
    min_windows_build: Some(WINDOWS_11_22H2),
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

/// The Windows build Agentopia runs on. sysinfo reads the documented `CurrentBuildNumber`
/// value; None when it is missing or not a number.
pub fn windows_build() -> Option<u64> {
    parse_windows_build(&sysinfo::System::kernel_version().ok()?)
}

fn parse_windows_build(text: &str) -> Option<u64> {
    text.trim().parse().ok()
}

/// The static download for one product and platform, or why there is none.
/// The screen rows and the browser action use this same guard.
fn download_entry(spec: &ProductSpec, os: Os, build: Option<u64>) -> Result<&'static Download, String> {
    if spec.kind != ProductKind::Desktop {
        return Err(format!("{} is a terminal tool, so it has no download page", spec.name));
    }
    if os == Os::Windows
        && let Some(min) = spec.min_windows_build
        && build.is_none_or(|value| value < min)
    {
        return Err(match build {
            Some(value) => format!("{} needs Windows 11 22H2 (build {min}) or newer; this computer reports build {value}", spec.name),
            None => format!("{} needs Windows 11 22H2 (build {min}) or newer; this computer's build could not be confirmed", spec.name),
        });
    }
    spec.downloads
        .iter()
        .find(|d| d.os == os)
        .ok_or_else(|| format!("no {} download is listed for {}", os.label(), spec.name))
}

/// The downloads a desktop row may show, Windows first. The Windows entry is omitted when the
/// vendor's build floor is not met or cannot be confirmed; the macOS entry is reference material.
pub fn downloads_for(spec: &ProductSpec, build: Option<u64>) -> Vec<Download> {
    [Os::Windows, Os::Macos].into_iter().filter_map(|os| download_entry(spec, os, build).ok().copied()).collect()
}

/// The URL the browser action opens, checked exactly like the row above.
pub fn download_url(spec: &ProductSpec, os: Os, build: Option<u64>) -> Result<&'static str, String> {
    download_entry(spec, os, build).map(|d| d.url)
}

/// What detection gathered for one product: the evidence proving (or failing to prove) an
/// installation, the locations it checked, and the `found` text list the screen already shows.
#[derive(Debug, Default)]
struct Found {
    program: Option<PathBuf>,
    found: Vec<String>,
    evidence: Vec<Evidence>,
    looked_in: Vec<String>,
}

/// The readable name for a Store package family, without the publisher hash. The raw
/// `AppX:family` string stays only in evidence, where detection needs it.
fn appx_label(family: &str) -> String {
    let base = family.rsplit_once('_').map(|(name, _)| name).unwrap_or(family);
    format!("Microsoft Store package ({base})")
}

impl Found {
    /// A search location, recorded once even when two checks share it.
    fn looked_in(&mut self, path: impl Into<String>) {
        let path = path.into();
        if !self.looked_in.contains(&path) {
            self.looked_in.push(path);
        }
    }

    fn looked_in_path(&mut self, path: &Path) {
        self.looked_in(path.display().to_string());
    }

    fn found_path(&mut self, path: &Path) {
        let text = path.display().to_string();
        if !self.found.contains(&text) {
            self.found.push(text);
        }
    }

    fn push_program_evidence(&mut self, path: &Path) {
        self.evidence.push(Evidence { path: path.display().to_string(), kind: EvidenceKind::Program });
    }

    /// An executable that proves an installation and may be the launch program.
    fn file(&mut self, path: PathBuf) {
        self.looked_in_path(&path);
        if path.is_file() {
            self.found_path(&path);
            self.program.get_or_insert_with(|| path.clone());
            self.push_program_evidence(&path);
        }
    }

    /// A file that is installation evidence but not the launch program: a launcher script.
    fn launcher(&mut self, path: PathBuf) {
        self.looked_in_path(&path);
        if path.is_file() {
            self.found_path(&path);
            self.push_program_evidence(&path);
        }
    }

    /// A program path a lookup already confirmed.
    fn program(&mut self, path: PathBuf) {
        self.found_path(&path);
        self.program.get_or_insert_with(|| path.clone());
        self.push_program_evidence(&path);
    }

    /// The first existing candidate of an ordered list, recorded only as far as the search got.
    fn first_existing(&mut self, paths: &[PathBuf]) {
        for path in paths {
            self.looked_in_path(path);
            if path.is_file() {
                self.found_path(path);
                self.program.get_or_insert_with(|| path.clone());
                self.push_program_evidence(path);
                break;
            }
        }
    }

    /// An installed package folder. An empty folder is not an installation.
    fn package(&mut self, dir: PathBuf) {
        self.looked_in_path(&dir);
        let has_entry = dir.is_dir()
            && dir.read_dir().map(|mut entries| entries.next().is_some()).unwrap_or(false);
        if has_entry {
            self.found_path(&dir);
            self.evidence.push(Evidence { path: dir.display().to_string(), kind: EvidenceKind::Package });
        }
    }

    /// A Store data folder: shown, never installation evidence.
    fn data(&mut self, dir: PathBuf) {
        self.looked_in_path(&dir);
        if dir.is_dir() {
            self.found_path(&dir);
            self.evidence.push(Evidence { path: dir.display().to_string(), kind: EvidenceKind::Data });
        }
    }

    /// A registered AppX/MSIX package family, shown by its readable name.
    fn appx(&mut self, family: &str, registered: bool) {
        let label = appx_label(family);
        self.looked_in(label.clone());
        if registered {
            if !self.found.contains(&label) {
                self.found.push(label.clone());
            }
            self.evidence.push(Evidence { path: format!("AppX:{family}"), kind: EvidenceKind::Appx });
        }
    }

    fn finish(self, id: &'static str) -> DetectedProduct {
        let status = install::status_of(&self.evidence);
        DetectedProduct {
            id,
            status,
            evidence: self.evidence,
            looked_in: self.looked_in,
            found: self.found,
            program: self.program.map(|p| p.display().to_string()),
        }
    }
}

/// What each product has on this computer. `status` is the installation verdict; `found` may
/// also show a stale Store data folder, which is never installation and never an agent.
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

/// Detection-only Command Code names. The vendor documents `cmdc` and `command-code`; this alias
/// is kept so an existing install is still found, and is never shown in the programs list.
const COMMAND_CODE_DETECTION_ONLY: &[&str] = &["commandcode"];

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
    let mut found = Found::default();

    match spec.id {
        "antigravity" => {
            if let Some(local) = &local {
                for name in ["Antigravity.exe", "Antigravity IDE.exe"] {
                    found.file(local.join("Programs").join("antigravity").join(name));
                }
            }
        }
        "antigravity_cli" => {
            let fallback = local.as_ref().map(|l| l.join("agy").join("bin").join("agy.exe"));
            if let Some(path) = &fallback {
                found.looked_in_path(path);
            }
            let hit = find_product_program("agy", path_var, dirs, &mut found)
                .or_else(|| fallback.filter(|path| path.is_file()));
            if let Some(path) = hit {
                found.program(path);
            }
        }
        "claude_desktop" => {
            if let Some(local) = &local {
                claude_desktop_paths(local, program_files.as_deref(), &mut found);
            }
            // Actual current-user AppX registration; AppData leftovers are not used.
            for family in CLAUDE_FAMILIES {
                found.appx(family, registered(family));
            }
        }
        "chatgpt_desktop" => {
            if let Some(pf) = &program_files {
                found.looked_in(format!("{}\\OpenAI.Codex_*\\app\\ChatGPT.exe", pf.join("WindowsApps").display()));
                if let Some(exe) = windows_apps_exe(pf, "OpenAI.Codex_", "app/ChatGPT.exe") {
                    found.program(exe);
                }
            }
            found.appx(CHATGPT_FAMILY, registered(CHATGPT_FAMILY));
            if let Some(local) = &local {
                // Store data can exist for a removed app. It is shown, never install evidence.
                found.data(local.join("Packages").join(CHATGPT_FAMILY));
            }
        }
        "opencode_desktop" => {
            if let Some(local) = &local {
                // electron-builder one-click default; not observed installed on this machine.
                let candidates = [
                    local.join("Programs").join("OpenCode").join("OpenCode.exe"),
                    local.join("Programs").join("opencode").join("OpenCode.exe"),
                ];
                found.first_existing(&candidates);
            }
        }
        "deepseek_desktop" => {
            if let Some(local) = &local {
                // electron-builder default from the official Desktop packaging config; not observed installed.
                found.file(local.join("Programs").join("DeepSeek Harness").join("DeepSeek Harness.exe"));
            }
        }
        "dsh" => {
            let hit = find_product_program("dsh", path_var, dirs, &mut found);
            if let Some(path) = hit {
                found.program(path);
            }
            if let Some(appdata) = &appdata {
                found.package(appdata.join("npm").join("node_modules").join("@deepseek-ai").join("dsh"));
            }
        }
        "dsh_tui" => {
            let hit = find_product_program("dsh-tui", path_var, dirs, &mut found)
                .or_else(|| find_product_program("dst", path_var, dirs, &mut found));
            if let Some(path) = hit {
                found.program(path);
            }
            if let Some(appdata) = &appdata {
                found.package(appdata.join("npm").join("node_modules").join("@deepseek-harness-tui").join("dsh-tui"));
            }
        }
        "command_code" => {
            let hit = find_product_program("cmdc", path_var, dirs, &mut found)
                .or_else(|| find_product_program("command-code", path_var, dirs, &mut found))
                .or_else(|| {
                    COMMAND_CODE_DETECTION_ONLY
                        .iter()
                        .find_map(|alias| find_product_program(alias, path_var, dirs, &mut found))
                });
            if let Some(path) = hit {
                found.program(path);
            }
            if let Some(appdata) = &appdata {
                found.package(appdata.join("npm").join("node_modules").join("command-code"));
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
            let candidates: Vec<PathBuf> = candidates.into_iter().flatten().collect();
            found.first_existing(&candidates);
        }
        "pi" => {
            let hit = find_product_program("pi", path_var, dirs, &mut found);
            if let Some(path) = hit {
                found.program(path);
            }
            let launcher = home.join(".pi").join("agent").join("bin").join("pi-launcher.js");
            found.launcher(launcher);
        }
        "omp" => {
            let hit = find_product_program("omp", path_var, dirs, &mut found);
            if let Some(path) = hit {
                found.program(path);
            }
            if let Some(local) = &local {
                found.file(local.join("omp").join("omp.exe"));
            }
        }
        "hermes" => {
            let hit = find_product_program("hermes", path_var, dirs, &mut found);
            if let Some(path) = hit {
                found.program(path);
            }
            if let Some(local) = &local {
                found.file(local.join("hermes").join("bin").join("hermes.exe"));
            }
        }
        "hermes_desktop" => {
            for family in HERMES_FAMILIES {
                if let Some(local) = &local {
                    // AppData package data only; it does not prove the MSIX is registered.
                    found.data(local.join("Packages").join(family));
                }
                found.appx(family, registered(family));
            }
            if let Some(local) = &local {
                // The packaged MSIX and the native per-user install are separate evidence.
                let candidates = [
                    local.join("Programs").join("Hermes").join("Hermes Agent.exe"),
                    local.join("Programs").join("Hermes").join("Hermes.exe"),
                    local.join("hermes").join("Hermes Agent.exe"),
                    local.join("hermes").join("Hermes.exe"),
                ];
                found.first_existing(&candidates);
            }
        }
        _ => {}
    }

    found.finish(spec.id)
}

/// The product program on PATH and in the known install folders. Every applicable location is
/// recorded in `looked_in` before the lookup runs.
fn find_product_program(name: &str, path_var: Option<&OsStr>, dirs: &[PathBuf], found: &mut Found) -> Option<PathBuf> {
    if path_var.is_some() {
        found.looked_in("PATH");
    }
    for dir in dirs {
        found.looked_in_path(dir);
    }
    super::find_program(name, path_var, dirs)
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
fn claude_desktop_paths(local: &Path, program_files: Option<&Path>, found: &mut Found) {
    let root = local.join("AnthropicClaude");
    found.looked_in(format!("{}\\app-*\\claude.exe", root.display()));
    for name in ["claude.exe", "Claude.exe"] {
        found.file(root.join(name));
    }
    if let Ok(entries) = std::fs::read_dir(&root) {
        for entry in entries.flatten() {
            let path = entry.path();
            let versioned = path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("app-"));
            if versioned {
                for name in ["claude.exe", "Claude.exe"] {
                    found.file(path.join(name));
                }
            }
        }
    }
    for name in ["claude-desktop.exe", "Claude.exe"] {
        found.file(local.join("Microsoft").join("WindowsApps").join(name));
    }
    if let Some(pf) = program_files {
        let windows_apps = pf.join("WindowsApps");
        for prefix in ["Claude_", "AnthropicPBC.Claude_"] {
            found.looked_in(format!("{}\\{prefix}*\\app\\claude.exe", windows_apps.display()));
            if let Some(package) = find_child_with_prefix(&windows_apps, prefix) {
                for name in ["claude.exe", "Claude.exe"] {
                    found.file(package.join("app").join(name));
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

    fn status(list: &[DetectedProduct], id: &str) -> InstallStatus {
        list.iter().find(|p| p.id == id).unwrap().status
    }

    fn product<'a>(list: &'a [DetectedProduct], id: &str) -> &'a DetectedProduct {
        list.iter().find(|p| p.id == id).unwrap()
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
    fn every_product_declares_only_the_actions_its_kind_allows() {
        for p in PRODUCTS {
            assert!(!p.programs.is_empty(), "{}: every row names the program it is invoked as", p.id);
            for download in p.downloads {
                assert!(download.url.starts_with("https://"), "{}", p.id);
            }
            for c in p.commands {
                assert!(!c.command.trim().is_empty(), "{}", p.id);
                assert!(c.source_url.starts_with("https://"), "{}", p.id);
                match c.os {
                    Os::Windows => assert!(matches!(c.shell, Shell::Powershell | Shell::Cmd), "{}", p.id),
                    Os::Macos => assert_eq!(c.shell, Shell::Terminal, "{}", p.id),
                }
            }
            if p.kind == ProductKind::Desktop {
                assert!(p.commands.is_empty(), "{}: a desktop row never shows a terminal command", p.id);
            } else {
                assert!(p.downloads.is_empty(), "{}: a CLI/TUI row never shows a download", p.id);
            }
            if let Some(url) = p.guide_url {
                assert!(url.starts_with("https://"), "{}", p.id);
            }
        }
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
            assert_eq!(status(&found, id), InstallStatus::Detected, "{id}");
        }
        for id in ["dsh", "claude_desktop"] {
            assert_eq!(status(&found, id), InstallStatus::NotDetected, "{id} needs real install evidence");
        }
        // Leftover Store data is shown but never proves an install.
        let chatgpt = product(&found, "chatgpt_desktop");
        assert_eq!(chatgpt.status, InstallStatus::FilesFoundOnly, "Store data alone is not an install");
        assert!(chatgpt.evidence.iter().any(|e| e.kind == EvidenceKind::Data));
        assert!(chatgpt.found.iter().any(|p| p.contains("OpenAI.Codex_2p2nqsd0c76g0")));
    }

    #[test]
    fn evidence_kinds_are_tagged_at_their_detection_sites() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let write = |p: PathBuf| {
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(&p, "").unwrap();
        };
        write(local.path().join("Programs/OpenCode/OpenCode.exe"));
        std::fs::create_dir_all(appdata.path().join("npm/node_modules/@deepseek-ai/dsh")).unwrap();
        std::fs::write(appdata.path().join("npm/node_modules/@deepseek-ai/dsh/package.json"), "{}").unwrap();
        std::fs::create_dir_all(local.path().join("Packages/OpenAI.Codex_2p2nqsd0c76g0")).unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let path = std::env::join_paths([home.path()]).unwrap();
        let found = detect_with(home.path(), Some(path.as_os_str()), &[], &e, |family| family == CHATGPT_FAMILY);

        let kinds = |id: &str| -> Vec<EvidenceKind> { product(&found, id).evidence.iter().map(|e| e.kind).collect() };
        assert_eq!(kinds("opencode_desktop"), [EvidenceKind::Program], "an executable proves an install");
        assert_eq!(kinds("dsh"), [EvidenceKind::Package], "an installed npm package proves an install");
        assert!(kinds("chatgpt_desktop").contains(&EvidenceKind::Appx), "a registered package proves an install");
        assert!(kinds("chatgpt_desktop").contains(&EvidenceKind::Data), "Store data is kept as data");
        assert_eq!(status(&found, "chatgpt_desktop"), InstallStatus::Detected);
        assert!(kinds("dsh_tui").is_empty());

        // Every row names what it checked, so the screen can explain where to look.
        assert!(product(&found, "opencode_desktop").looked_in.iter().any(|p| p.ends_with("OpenCode.exe")));
        assert!(product(&found, "dsh").looked_in.iter().any(|p| p == "PATH"));
        assert!(product(&found, "claude_desktop").looked_in.iter().any(|p| p == "Microsoft Store package (AnthropicPBC.Claude)"));
    }

    #[test]
    fn an_empty_package_folder_is_not_an_install() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(appdata.path().join("npm/node_modules/@deepseek-ai/dsh")).unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let path = std::env::join_paths([home.path()]).unwrap();
        let found = detect_with(home.path(), Some(path.as_os_str()), &[], &e, |_| false);

        assert_eq!(status(&found, "dsh"), InstallStatus::NotDetected, "an empty npm folder is not an install");
        assert!(product(&found, "dsh").evidence.is_empty());
    }

    #[test]
    fn stale_store_data_is_files_found_only() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(local.path().join("Packages/OpenAI.Codex_2p2nqsd0c76g0")).unwrap();
        std::fs::create_dir_all(local.path().join("Packages").join(HERMES_FAMILIES[0])).unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        assert_eq!(status(&found, "chatgpt_desktop"), InstallStatus::FilesFoundOnly);
        let chatgpt = product(&found, "chatgpt_desktop");
        assert!(chatgpt.evidence.iter().all(|e| e.kind == EvidenceKind::Data));
        assert!(chatgpt.found.iter().any(|p| p.contains("OpenAI.Codex_2p2nqsd0c76g0")));
        assert_eq!(status(&found, "hermes_desktop"), InstallStatus::FilesFoundOnly);
        assert!(product(&found, "hermes_desktop").found.iter().any(|p| p.contains(HERMES_FAMILIES[0])));
    }

    #[test]
    fn confirmed_appx_registration_is_install_evidence() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let e = env(local.path(), appdata.path(), pf.path());

        let found = detect_with(home.path(), None, &[], &e, |family| family == CHATGPT_FAMILY);
        let chatgpt = product(&found, "chatgpt_desktop");
        assert_eq!(chatgpt.status, InstallStatus::Detected);
        assert!(chatgpt.evidence.iter().any(|e| e.kind == EvidenceKind::Appx && e.path == format!("AppX:{CHATGPT_FAMILY}")));
        assert!(chatgpt.found.iter().any(|p| p == "Microsoft Store package (OpenAI.Codex)"));
        assert!(
            chatgpt.looked_in.iter().any(|p| p == "Microsoft Store package (OpenAI.Codex)"),
            "the locator list reads the package by name"
        );
        assert!(
            !chatgpt.looked_in.iter().any(|p| p.starts_with("AppX:")),
            "the raw family name and hash never reach the screen"
        );

        let found = detect_with(home.path(), None, &[], &e, |family| family == CLAUDE_FAMILIES[0]);
        let claude = product(&found, "claude_desktop");
        assert_eq!(claude.status, InstallStatus::Detected);
        assert!(claude.found.iter().any(|p| p == "Microsoft Store package (AnthropicPBC.Claude)"));

        let found = detect_with(home.path(), None, &[], &e, |family| family == HERMES_FAMILIES[0]);
        let hermes = product(&found, "hermes_desktop");
        assert_eq!(hermes.status, InstallStatus::Detected);
        assert!(hermes.found.iter().any(|p| p == "Microsoft Store package (NousResearchInc.HermesAgent)"));
    }

    #[test]
    fn store_package_labels_drop_the_publisher_hash() {
        assert_eq!(appx_label("OpenAI.Codex_2p2nqsd0c76g0"), "Microsoft Store package (OpenAI.Codex)");
        assert_eq!(appx_label("Claude_pzs8sxrjxfjjc"), "Microsoft Store package (Claude)");
        assert_eq!(appx_label("NousResearch.HermesBundled_e60prshbsznhj"), "Microsoft Store package (NousResearch.HermesBundled)");
        assert_eq!(appx_label("NoHash"), "Microsoft Store package (NoHash)");
    }

    #[test]
    fn command_code_shows_only_the_vendor_documented_names() {
        let row = spec("command_code").expect("Command Code row");
        assert_eq!(row.programs, ["cmdc", "command-code"]);
        assert!(!row.programs.contains(&"commandcode"), "the undocumented alias is never displayed");
    }

    #[test]
    fn command_code_still_detects_the_undocumented_alias() {
        let home = tempfile::tempdir().unwrap();
        let local = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let pf = tempfile::tempdir().unwrap();
        let bin = tempfile::tempdir().unwrap();
        std::fs::write(bin.path().join("commandcode.exe"), "").unwrap();

        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[bin.path().to_path_buf()], &e, |_| false);
        assert_eq!(status(&found, "command_code"), InstallStatus::Detected);
        assert!(
            product(&found, "command_code").program.as_deref().is_some_and(|p| p.ends_with("commandcode.exe")),
            "the detection-only alias still finds an existing install"
        );
        assert!(!spec("command_code").unwrap().programs.contains(&"commandcode"), "detection-only names stay off the screen");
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
            status: InstallStatus::FilesFoundOnly,
            evidence: vec![Evidence { path: "C:\\Users\\u\\.dsh".into(), kind: EvidenceKind::Config }],
            looked_in: vec!["PATH".into()],
            programs: &["dsh"],
            commands: &[],
            downloads: vec![],
            guide_url: None,
            note: None,
            installed: false,
            found: vec!["C:\\Users\\u\\.dsh".into()],
            program: None,
            running: 1,
            harness: Some(Harness::Generic),
        };
        let value = serde_json::to_value(status).unwrap();
        assert_eq!(value["id"], "dsh");
        assert_eq!(value["kind"], "cli");
        assert_eq!(value["status"], "files_found_only");
        assert_eq!(value["evidence"][0]["path"], "C:\\Users\\u\\.dsh");
        assert_eq!(value["evidence"][0]["kind"], "config");
        assert_eq!(value["lookedIn"][0], "PATH");
        assert_eq!(value["programs"], serde_json::json!(["dsh"]), "the invoked names are display-only");
        assert_eq!(value["commands"], serde_json::json!([]));
        assert_eq!(value["downloads"], serde_json::json!([]));
        assert_eq!(value["guideUrl"], serde_json::Value::Null);
        assert_eq!(value["note"], serde_json::Value::Null);
        assert_eq!(value["running"], 1);
        assert_eq!(value["installed"], false, "the legacy boolean stays in the wire and follows the status");
        assert_eq!(value["harness"], "generic");
    }

    const WINDOWS_DOWNLOAD: Download =
        Download { os: Os::Windows, url: "https://example.com/windows", requirements: Some("Windows 11 22H2+") };
    const MACOS_DOWNLOAD: Download =
        Download { os: Os::Macos, url: "https://example.com/macos", requirements: Some("Apple Silicon") };
    const BOTH_PLATFORMS: &[Download] = &[WINDOWS_DOWNLOAD, MACOS_DOWNLOAD];
    const WINDOWS_ONLY: &[Download] = &[WINDOWS_DOWNLOAD];

    fn downloadable(id: &'static str, downloads: &'static [Download]) -> ProductSpec {
        ProductSpec {
            id,
            name: "Example Desktop",
            kind: ProductKind::Desktop,
            harness: None,
            programs: &[],
            commands: &[],
            downloads,
            guide_url: None,
            note: None,
            min_windows_build: Some(WINDOWS_11_22H2),
        }
    }

    fn terminal(id: &'static str, kind: ProductKind) -> ProductSpec {
        ProductSpec { id, name: "Example CLI", kind, ..downloadable(id, &[]) }
    }

    #[test]
    fn the_download_guard_picks_by_id_and_platform_and_keeps_the_hermes_floor() {
        let spec = downloadable("hermes_desktop", BOTH_PLATFORMS);

        assert_eq!(download_url(&spec, Os::Windows, Some(22631)), Ok("https://example.com/windows"));
        assert_eq!(download_url(&spec, Os::Macos, Some(22631)), Ok("https://example.com/macos"));
        assert!(download_url(&spec, Os::Windows, Some(19045)).is_err(), "an older build gets no Windows action");
        assert!(download_url(&spec, Os::Windows, None).is_err(), "an unknown build gets no Windows action");
        assert!(download_url(&spec, Os::Macos, None).is_ok(), "the Mac reference is not gated by the Windows build");

        assert_eq!(downloads_for(&spec, Some(22631)).len(), 2);
        assert_eq!(downloads_for(&spec, Some(19045)).len(), 1, "only the Mac reference remains");

        let windows_only = downloadable("claude_desktop", WINDOWS_ONLY);
        assert!(download_url(&windows_only, Os::Macos, None).is_err(), "an absent platform entry has no action");

        let cli = terminal("example_cli", ProductKind::Cli);
        assert!(download_url(&cli, Os::Windows, None).is_err(), "a CLI row has no download");
        let tui = terminal("example_tui", ProductKind::Tui);
        assert!(download_url(&tui, Os::Windows, None).is_err(), "a TUI row has no download");
    }

    #[test]
    fn the_windows_build_is_read_as_a_number() {
        assert_eq!(parse_windows_build("22631"), Some(22631));
        assert_eq!(parse_windows_build(" 22621 "), Some(22621));
        assert_eq!(parse_windows_build(""), None);
        assert_eq!(parse_windows_build("10.0.22631"), None);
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
        assert_eq!(status(&none, "claude_desktop"), InstallStatus::NotDetected);
        assert!(product(&none, "claude_desktop").found.is_empty());

        let exe = local.path().join("AnthropicClaude/app-1.0/claude.exe");
        std::fs::create_dir_all(exe.parent().unwrap()).unwrap();
        std::fs::write(&exe, "").unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        let claude = product(&found, "claude_desktop");
        assert_eq!(claude.program.as_deref().map(Path::new), Some(exe.as_path()));
        assert_eq!(claude.status, InstallStatus::Detected);
        assert!(claude.evidence.iter().any(|e| e.kind == EvidenceKind::Program && Path::new(&e.path) == exe));

        let msix = pf.path().join("WindowsApps/AnthropicPBC.Claude_1.0/app/Claude.exe");
        std::fs::create_dir_all(msix.parent().unwrap()).unwrap();
        std::fs::write(&msix, "").unwrap();
        let e = env(local.path(), appdata.path(), pf.path());
        let found = detect_with(home.path(), None, &[], &e, |_| false);
        assert!(found.iter().find(|p| p.id == "claude_desktop").unwrap().found.iter().any(|p| Path::new(p) == msix));
    }

    // ---- milestone 19, task 2: the approved vendor catalog ----

    const NAMED_HARNESSES: [Harness; 4] =
        [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli];

    const EXPECTED_PRODUCT_IDS: [&str; 14] = [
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

    fn assert_command(
        commands: &[InstallCommand],
        os: Os,
        shell: Shell,
        text: &'static str,
        needs: Option<&'static str>,
        source: &'static str,
    ) {
        let found: Vec<&InstallCommand> = commands.iter().filter(|c| c.os == os).collect();
        assert_eq!(found.len(), 1, "exactly one {os:?} command");
        let command = found[0];
        assert_eq!(command.shell, shell, "{os:?} shell");
        assert_eq!(command.command, text, "{os:?} command");
        assert_eq!(command.needs, needs, "{os:?} needs");
        assert_eq!(command.source_url, source, "{os:?} source");
    }

    fn assert_downloads(
        product: &ProductSpec,
        build: Option<u64>,
        expected: &[(Os, &'static str, Option<&'static str>)],
    ) {
        let actual = downloads_for(product, build);
        assert_eq!(actual.len(), expected.len(), "{} download count at {build:?}", product.id);
        for (download, (os, url, requirements)) in actual.iter().zip(expected) {
            assert_eq!(download.os, *os, "{} download order", product.id);
            assert_eq!(download.url, *url, "{} {os:?} url", product.id);
            assert_eq!(download.requirements, *requirements, "{} {os:?} requirements", product.id);
        }
    }

    #[test]
    fn every_stable_integration_and_product_id_resolves_to_exactly_one_row() {
        assert_eq!(PRODUCT_IDS, EXPECTED_PRODUCT_IDS, "the stable product ID list changed");
        assert_eq!(PRODUCTS.len(), EXPECTED_PRODUCT_IDS.len(), "one row per product ID");
        assert_eq!(
            PRODUCTS.iter().map(|p| p.id).collect::<Vec<_>>(),
            EXPECTED_PRODUCT_IDS.to_vec(),
            "catalog order changed"
        );

        for id in EXPECTED_PRODUCT_IDS {
            assert!(spec(id).is_some(), "missing product row: {id}");
            assert_eq!(PRODUCTS.iter().filter(|p| p.id == id).count(), 1, "duplicate product row: {id}");
        }
        for product in PRODUCTS {
            assert!(EXPECTED_PRODUCT_IDS.contains(&product.id), "extra product row: {}", product.id);
        }

        for harness in NAMED_HARNESSES {
            assert!(
                crate::integrations::install::harness_install(harness).is_some(),
                "missing named harness row: {harness:?}"
            );
        }
        assert!(
            crate::integrations::install::harness_install(Harness::Generic).is_none(),
            "Other tools is not an install row"
        );
        assert_eq!(NAMED_HARNESSES.len() + PRODUCTS.len(), 18, "18 stable rows");

        let desktop = PRODUCTS.iter().filter(|p| p.kind == ProductKind::Desktop).count();
        let cli_tui = PRODUCTS.iter().filter(|p| p.kind != ProductKind::Desktop).count() + NAMED_HARNESSES.len();
        assert_eq!((cli_tui, desktop), (11, 7), "11 CLI/TUI rows and 7 desktop rows");
        assert!(spec("not-a-product").is_none(), "an unknown product ID must not resolve");
    }

    #[test]
    fn product_commands_match_the_verified_vendor_text() {
        let antigravity = spec("antigravity_cli").expect("Antigravity CLI row");
        assert_eq!(antigravity.commands.len(), 2);
        assert_command(
            antigravity.commands,
            Os::Windows,
            Shell::Powershell,
            "irm https://antigravity.google/cli/install.ps1 | iex",
            None,
            "https://antigravity.google/docs/getting-started/",
        );
        assert_command(
            antigravity.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://antigravity.google/cli/install.sh | bash",
            None,
            "https://antigravity.google/docs/getting-started/",
        );

        let dsh = spec("dsh").expect("DeepSeek Harness CLI row");
        assert_eq!(dsh.commands.len(), 2);
        assert_command(
            dsh.commands,
            Os::Windows,
            Shell::Cmd,
            "npx @deepseek-ai/dsh web",
            Some("Node.js"),
            "https://github.com/deepseek-ai/deepseek-harness",
        );
        assert_command(
            dsh.commands,
            Os::Macos,
            Shell::Terminal,
            "npx @deepseek-ai/dsh web",
            Some("Node.js"),
            "https://github.com/deepseek-ai/deepseek-harness",
        );
        assert_eq!(
            dsh.note,
            Some("Run with Node.js. This starts the Web UI and may leave no permanent dsh command on PATH."),
            "the approved launch-only note"
        );

        let dsh_tui = spec("dsh_tui").expect("DeepSeek TUI row");
        assert_eq!(dsh_tui.commands.len(), 2, "the macOS row is now present");
        assert_command(
            dsh_tui.commands,
            Os::Windows,
            Shell::Cmd,
            "npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui",
            Some("Node.js 24.9+ and pnpm 10+"),
            "https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/getting-started.en.md",
        );
        assert_command(
            dsh_tui.commands,
            Os::Macos,
            Shell::Terminal,
            "npm install -g @deepseek-ai/dsh @deepseek-harness-tui/dsh-tui",
            Some("Node.js 24.9+ and pnpm 10+"),
            "https://github.com/ccch1mneyyy/dsh-TUI/blob/main/docs/getting-started.en.md",
        );
        assert_eq!(dsh_tui.note, Some("Community-maintained DeepSeek Harness plugin."), "the approved community note");

        let command_code = spec("command_code").expect("Command Code row");
        assert_eq!(command_code.commands.len(), 2);
        assert_command(
            command_code.commands,
            Os::Windows,
            Shell::Cmd,
            "npm i -g command-code@latest",
            Some("Node.js 22+"),
            "https://commandcode.ai/docs/quickstart",
        );
        assert_command(
            command_code.commands,
            Os::Macos,
            Shell::Terminal,
            "npm i -g command-code@latest",
            Some("Node.js 22+"),
            "https://commandcode.ai/docs/quickstart",
        );

        let pi = spec("pi").expect("Pi row");
        assert_eq!(pi.commands.len(), 2);
        assert_command(
            pi.commands,
            Os::Windows,
            Shell::Powershell,
            r#"powershell -c "irm https://pi.dev/install.ps1 | iex""#,
            None,
            "https://pi.dev",
        );
        assert_command(
            pi.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://pi.dev/install.sh | sh",
            None,
            "https://pi.dev",
        );

        let omp = spec("omp").expect("OMP row");
        assert_eq!(omp.commands.len(), 2);
        assert_command(
            omp.commands,
            Os::Windows,
            Shell::Powershell,
            "irm https://omp.sh/install.ps1 | iex",
            None,
            "https://omp.sh/docs/install",
        );
        assert_command(
            omp.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://omp.sh/install | sh",
            None,
            "https://omp.sh/docs/install",
        );

        let hermes = spec("hermes").expect("Hermes Agent row");
        assert_eq!(hermes.commands.len(), 2);
        assert_command(
            hermes.commands,
            Os::Windows,
            Shell::Powershell,
            "iex (irm https://hermes-agent.nousresearch.com/install.ps1)",
            None,
            "https://hermes-agent.nousresearch.com/docs/getting-started/installation",
        );
        assert_command(
            hermes.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash",
            None,
            "https://hermes-agent.nousresearch.com/docs/getting-started/installation",
        );

        let shipped: usize = PRODUCTS.iter().map(|p| p.commands.len()).sum();
        assert_eq!(shipped, 14, "14 product commands (2 each for 7 CLI/TUI rows)");
        for product in PRODUCTS {
            if product.kind == ProductKind::Desktop {
                assert!(product.commands.is_empty(), "{}: a desktop row has no command", product.id);
            }
        }
    }

    #[test]
    fn dsh_tui_has_both_platform_commands_now() {
        let row = spec("dsh_tui").expect("dsh_tui is a stable row");
        assert_eq!(row.commands.len(), 2, "Windows and macOS commands are both present");
        assert!(row.commands.iter().any(|c| c.os == Os::Windows), "Windows command present");
        assert!(row.commands.iter().any(|c| c.os == Os::Macos), "macOS command present");
    }

    #[test]
    fn deepseek_desktop_ships_no_intel_download() {
        let deepseek = spec("deepseek_desktop").expect("DeepSeek Harness Desktop row");
        let mac = deepseek.downloads.iter().find(|d| d.os == Os::Macos).expect("DeepSeek macOS download");
        assert_eq!(mac.requirements, Some("Apple Silicon"), "macOS is Apple Silicon only");
        assert!(!mac.url.to_ascii_lowercase().contains("intel"), "an Intel macOS URL must not ship: {}", mac.url);
        assert!(
            deepseek.downloads.iter().all(|d| !d.url.to_ascii_lowercase().contains("intel")),
            "no download entry may name Intel"
        );
    }

    #[test]
    fn desktop_downloads_match_the_verified_vendor_urls() {
        const HERMES_WIN: &str = "https://apps.microsoft.com/detail/9PMXK8CZC7KR";
        const HERMES_MAC: &str = "https://hermes-agent.nousresearch.com/#downloads";
        const HERMES_MAC_REQ: &str = "macOS 13+, Apple Silicon";
        const HERMES_GUIDE: &str = "https://hermes-agent.nousresearch.com/docs/getting-started/platform-support";

        assert_downloads(
            spec("antigravity").expect("Antigravity row"),
            Some(22631),
            &[
                (Os::Windows, "https://antigravity.google/download/", None),
                (Os::Macos, "https://antigravity.google/download/", None),
            ],
        );
        assert_downloads(
            spec("claude_desktop").expect("Claude Desktop row"),
            Some(22631),
            &[
                (Os::Windows, "https://claude.com/download", None),
                (Os::Macos, "https://claude.com/download", None),
            ],
        );
        assert_downloads(
            spec("chatgpt_desktop").expect("ChatGPT Desktop row"),
            Some(22631),
            &[
                (Os::Windows, "https://apps.microsoft.com/detail/9plm9xgg6vks", None),
                (Os::Macos, "https://chatgpt.com/download/", None),
            ],
        );
        assert_downloads(
            spec("opencode_desktop").expect("OpenCode Desktop row"),
            Some(22631),
            &[
                (Os::Windows, "https://opencode.ai/product", None),
                (Os::Macos, "https://opencode.ai/product", None),
            ],
        );
        assert_downloads(
            spec("deepseek_desktop").expect("DeepSeek Harness Desktop row"),
            Some(22631),
            &[
                (Os::Windows, "https://deepseek.com/harness/", Some("Windows x64")),
                (Os::Macos, "https://deepseek.com/harness/", Some("Apple Silicon")),
            ],
        );
        assert_downloads(
            spec("command_code_desktop").expect("Command Code Desktop row"),
            Some(22631),
            &[
                (Os::Windows, "https://commandcode.ai/docs/desktop", None),
                (Os::Macos, "https://commandcode.ai/docs/desktop", None),
            ],
        );

        let hermes = spec("hermes_desktop").expect("Hermes Desktop row");
        assert_eq!(hermes.min_windows_build, Some(22621), "Hermes Windows 11 22H2 floor");
        assert_eq!(hermes.guide_url, Some(HERMES_GUIDE), "the approved Hermes platform-support guide");
        assert_downloads(
            hermes,
            Some(22621),
            &[
                (Os::Windows, HERMES_WIN, Some("Windows 11 22H2+")),
                (Os::Macos, HERMES_MAC, Some(HERMES_MAC_REQ)),
            ],
        );
        assert_downloads(hermes, Some(22620), &[(Os::Macos, HERMES_MAC, Some(HERMES_MAC_REQ))]);
        assert_downloads(hermes, None, &[(Os::Macos, HERMES_MAC, Some(HERMES_MAC_REQ))]);
        assert!(download_url(hermes, Os::Windows, Some(22620)).is_err(), "old Windows build has no action");
        assert!(download_url(hermes, Os::Windows, None).is_err(), "unknown Windows build has no action");
        assert_eq!(download_url(hermes, Os::Windows, Some(22621)).unwrap(), HERMES_WIN);

        for product in PRODUCTS {
            if product.kind == ProductKind::Desktop {
                assert_eq!(
                    downloads_for(&product, Some(22631)).len(),
                    2,
                    "{}: Windows and macOS downloads",
                    product.id
                );
            } else {
                assert!(product.downloads.is_empty(), "{}: a CLI/TUI row has no download", product.id);
                assert!(
                    downloads_for(&product, Some(22631)).is_empty(),
                    "{}: no download action for a CLI/TUI row",
                    product.id
                );
            }
        }
    }

    #[test]
    fn every_command_and_download_has_a_nonempty_https_source() {
        for product in PRODUCTS {
            for command in product.commands {
                assert!(!command.source_url.is_empty(), "{}: empty command source", product.id);
                assert!(
                    command.source_url.starts_with("https://"),
                    "{}: command source is not https: {}",
                    product.id,
                    command.source_url
                );
            }
            for download in product.downloads {
                assert!(!download.url.is_empty(), "{}: empty download URL", product.id);
                assert!(
                    download.url.starts_with("https://"),
                    "{}: download URL is not https: {}",
                    product.id,
                    download.url
                );
            }
            if let Some(guide) = product.guide_url {
                assert!(guide.starts_with("https://"), "{}: guide URL is not https: {guide}", product.id);
            }
        }
    }
}
