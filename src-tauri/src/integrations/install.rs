//! The display-only installation contract shared by named harnesses and catalog products:
//! what was detected, where Agentopia looked, the executable names, and the vendor commands
//! and download links the screen may show. Agentopia never runs any of these commands; a user
//! copies them or opens a static download page.
//!
//! The command text is the vendor documentation as verified for milestone 19, task 2
//! (2026-12-07). A dash in the approved source table means no action: that slot stays empty.

use serde::{Deserialize, Serialize};

use crate::events::Harness;

/// How sure the installation evidence is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InstallStatus {
    /// An executable, an installed package or a registered AppX package proves an install.
    Detected,
    /// Config folders or leftover data: the app may be installed, but no program proves it.
    FilesFoundOnly,
    /// Nothing found. A running process is counted separately and is not detection.
    NotDetected,
}

/// What one piece of detection evidence is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceKind {
    /// An executable or a launcher script.
    Program,
    /// A config folder: sessions or settings.
    Config,
    /// Leftover Store or package data. Shown, never installation evidence.
    Data,
    /// An installed package, for example a global npm package folder.
    Package,
    /// A registered AppX/MSIX package family.
    Appx,
}

/// One path or package registration that detection found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Evidence {
    pub path: String,
    pub kind: EvidenceKind,
}

/// The operating system a command or download is for. macOS entries are reference material:
/// Agentopia runs on Windows and cannot detect a macOS install.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Os {
    Windows,
    Macos,
}

impl Os {
    /// The name the screen shows for this platform.
    pub fn label(self) -> &'static str {
        match self {
            Os::Windows => "Windows",
            Os::Macos => "macOS",
        }
    }
}

/// The shell a command is written for, so the screen can say where to paste it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Shell {
    Powershell,
    Cmd,
    Terminal,
}

/// One vendor command, shown to copy. Never run by Agentopia.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallCommand {
    pub os: Os,
    pub shell: Shell,
    /// The literal vendor text, kept character for character.
    pub command: &'static str,
    /// What to install first, when the vendor states it (e.g. "Node.js 22+").
    pub needs: Option<&'static str>,
    /// The vendor page the text was verified against.
    pub source_url: &'static str,
}

/// One official desktop download, or a macOS reference destination.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Download {
    pub os: Os,
    pub url: &'static str,
    /// A visible platform requirement, e.g. "Windows 11 22H2+" or "Apple Silicon".
    pub requirements: Option<&'static str>,
}

/// What one named harness may show: the names detection looks for, the vendor's copyable
/// commands by platform, the page for installing or finding it, and a short verified note.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HarnessInstall {
    /// The executable and alias names the harness is invoked as. Display only.
    pub programs: &'static [&'static str],
    pub commands: &'static [InstallCommand],
    pub guide_url: Option<&'static str>,
    /// A short verified explanation for an access, community, launch-only or platform limit.
    pub note: Option<&'static str>,
}

const CLAUDE_CODE: HarnessInstall = HarnessInstall {
    programs: &["claude"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: "irm https://claude.ai/install.ps1 | iex",
            needs: None,
            source_url: "https://code.claude.com/docs/en/setup",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://claude.ai/install.sh | bash",
            needs: None,
            source_url: "https://code.claude.com/docs/en/setup",
        },
    ],
    guide_url: None,
    note: None,
};

const CODEX: HarnessInstall = HarnessInstall {
    programs: &["codex"],
    commands: &[
        InstallCommand {
            os: Os::Windows,
            shell: Shell::Powershell,
            command: r#"powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex""#,
            needs: None,
            source_url: "https://github.com/openai/codex",
        },
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
            needs: None,
            source_url: "https://github.com/openai/codex",
        },
    ],
    guide_url: None,
    note: None,
};

const OPEN_CODE: HarnessInstall = HarnessInstall {
    programs: &["opencode"],
    commands: &[
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://opencode.ai/v2/install | bash",
            needs: None,
            source_url: "https://opencode.ai/docs/",
        },
    ],
    guide_url: Some("https://opencode.ai/docs/"),
    note: Some("Windows package managers are not supported; download the standalone CLI binary."),
};

const GEMINI_CLI: HarnessInstall = HarnessInstall {
    programs: &["gemini"],
    commands: &[],
    guide_url: Some("https://github.com/google-gemini/gemini-cli#gemini-cli"),
    note: Some("Use Google's setup guidance for eligible accounts or paid API access."),
};

/// The install information for one named harness; None for Other tools, which has none.
pub fn harness_install(harness: Harness) -> Option<&'static HarnessInstall> {
    match harness {
        Harness::ClaudeCode => Some(&CLAUDE_CODE),
        Harness::Codex => Some(&CODEX),
        Harness::OpenCode => Some(&OPEN_CODE),
        Harness::GeminiCli => Some(&GEMINI_CLI),
        Harness::Generic => None,
    }
}

/// Detected when a program, package or AppX registration proves an install; Files found only
/// when config or data exists without one; otherwise Not detected.
pub fn status_of(evidence: &[Evidence]) -> InstallStatus {
    if evidence.is_empty() {
        return InstallStatus::NotDetected;
    }
    let proves_install = evidence
        .iter()
        .any(|e| matches!(e.kind, EvidenceKind::Program | EvidenceKind::Package | EvidenceKind::Appx));
    if proves_install { InstallStatus::Detected } else { InstallStatus::FilesFoundOnly }
}

#[cfg(test)]
mod tests {
    use super::*;

    const COMMAND: InstallCommand = InstallCommand {
        os: Os::Windows,
        shell: Shell::Powershell,
        command: "example-install --yes",
        needs: Some("Node.js 22+"),
        source_url: "https://example.com/docs",
    };
    const DOWNLOAD: Download = Download {
        os: Os::Macos,
        url: "https://example.com/download",
        requirements: Some("Apple Silicon"),
    };

    fn evidence(kind: EvidenceKind) -> Evidence {
        Evidence { path: "C:\\example".into(), kind }
    }

    #[test]
    fn named_harnesses_have_an_install_slot_and_other_tools_do_not() {
        for harness in [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli] {
            let install = harness_install(harness).expect("named harness listed");
            assert!(!install.programs.is_empty(), "{harness:?} names its program");
            for command in install.commands {
                assert!(!command.command.trim().is_empty(), "{harness:?}");
                assert!(command.source_url.starts_with("https://"), "{harness:?}");
            }
        }
        assert_eq!(harness_install(Harness::ClaudeCode).unwrap().programs, ["claude"]);
        assert!(harness_install(Harness::Generic).is_none(), "Other tools has no install action");
    }

    #[test]
    fn status_follows_the_evidence_kind() {
        assert_eq!(status_of(&[]), InstallStatus::NotDetected);
        assert_eq!(status_of(&[evidence(EvidenceKind::Config)]), InstallStatus::FilesFoundOnly);
        assert_eq!(status_of(&[evidence(EvidenceKind::Data)]), InstallStatus::FilesFoundOnly);
        assert_eq!(status_of(&[evidence(EvidenceKind::Program)]), InstallStatus::Detected);
        assert_eq!(status_of(&[evidence(EvidenceKind::Package)]), InstallStatus::Detected);
        assert_eq!(status_of(&[evidence(EvidenceKind::Appx)]), InstallStatus::Detected);
        assert_eq!(
            status_of(&[evidence(EvidenceKind::Data), evidence(EvidenceKind::Package)]),
            InstallStatus::Detected,
            "one proving piece is enough"
        );
    }

    #[test]
    fn the_wire_types_serialize_with_the_documented_shape() {
        let value = serde_json::to_value(COMMAND).unwrap();
        assert_eq!(value["os"], "windows");
        assert_eq!(value["shell"], "powershell");
        assert_eq!(value["needs"], "Node.js 22+");
        assert_eq!(value["sourceUrl"], "https://example.com/docs");

        let value = serde_json::to_value(DOWNLOAD).unwrap();
        assert_eq!(value["os"], "macos");
        assert_eq!(value["requirements"], "Apple Silicon");

        let value = serde_json::to_value(Evidence { path: "C:\\x.exe".into(), kind: EvidenceKind::Program }).unwrap();
        assert_eq!(value["path"], "C:\\x.exe");
        assert_eq!(value["kind"], "program");

        for (status, name) in [
            (InstallStatus::Detected, "detected"),
            (InstallStatus::FilesFoundOnly, "files_found_only"),
            (InstallStatus::NotDetected, "not_detected"),
        ] {
            assert_eq!(serde_json::to_value(status).unwrap(), name);
        }
        assert_eq!(serde_json::to_value(Os::Macos).unwrap(), "macos");
        assert_eq!(serde_json::to_value(Shell::Cmd).unwrap(), "cmd");
    }

    // ---- milestone 19, task 2: the approved vendor catalog ----

    const NAMED_HARNESSES: [Harness; 4] =
        [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli];

    const GEMINI_GUIDE: &str = "https://github.com/google-gemini/gemini-cli#gemini-cli";
    const OPENCODE_GUIDE: &str = "https://opencode.ai/docs/";

    fn harness_row(harness: Harness) -> &'static HarnessInstall {
        harness_install(harness).unwrap_or_else(|| panic!("{harness:?} has no install row"))
    }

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

    fn assert_no_command(commands: &[InstallCommand], os: Os) {
        assert!(
            commands.iter().all(|c| c.os != os),
            "unexpected {os:?} command: {:?}",
            commands.iter().find(|c| c.os == os).map(|c| c.command)
        );
    }

    #[test]
    fn harness_commands_match_the_verified_vendor_text() {
        let claude = harness_row(Harness::ClaudeCode);
        assert_eq!(claude.commands.len(), 2, "Claude Code has one command per supported OS");
        assert_command(
            claude.commands,
            Os::Windows,
            Shell::Powershell,
            "irm https://claude.ai/install.ps1 | iex",
            None,
            "https://code.claude.com/docs/en/setup",
        );
        assert_command(
            claude.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://claude.ai/install.sh | bash",
            None,
            "https://code.claude.com/docs/en/setup",
        );

        let codex = harness_row(Harness::Codex);
        assert_eq!(codex.commands.len(), 2, "Codex has one command per supported OS");
        assert_command(
            codex.commands,
            Os::Windows,
            Shell::Powershell,
            r#"powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex""#,
            None,
            "https://github.com/openai/codex",
        );
        assert_command(
            codex.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
            None,
            "https://github.com/openai/codex",
        );

        let opencode = harness_row(Harness::OpenCode);
        assert_eq!(opencode.commands.len(), 1, "OpenCode has a macOS command only");
        assert_command(
            opencode.commands,
            Os::Macos,
            Shell::Terminal,
            "curl -fsSL https://opencode.ai/v2/install | bash",
            None,
            "https://opencode.ai/docs/",
        );
        assert_no_command(opencode.commands, Os::Windows);

        let gemini = harness_row(Harness::GeminiCli);
        assert_eq!(gemini.commands.len(), 0, "Gemini CLI offers no public Copy action");
    }

    #[test]
    fn harness_action_gaps_keep_their_approved_guide_urls_and_notes() {
        let opencode = harness_row(Harness::OpenCode);
        assert_no_command(opencode.commands, Os::Windows);
        assert_eq!(opencode.guide_url, Some(OPENCODE_GUIDE));
        assert_eq!(
            opencode.note,
            Some("Windows package managers are not supported; download the standalone CLI binary."),
            "OpenCode Windows is the documented package-manager limit, not a copied command"
        );

        let gemini = harness_row(Harness::GeminiCli);
        assert!(gemini.commands.is_empty(), "Gemini CLI has no public Copy action");
        assert_eq!(gemini.guide_url, Some(GEMINI_GUIDE));
        assert_eq!(
            gemini.note,
            Some("Use Google's setup guidance for eligible accounts or paid API access."),
            "Gemini CLI links Google's eligibility guidance instead of a public command"
        );
    }

    #[test]
    fn every_harness_command_carries_a_nonempty_https_source() {
        for harness in NAMED_HARNESSES {
            for command in harness_row(harness).commands {
                assert!(!command.source_url.is_empty(), "{harness:?} has an empty source");
                assert!(
                    command.source_url.starts_with("https://"),
                    "{harness:?} source is not https: {}",
                    command.source_url
                );
            }
        }
        assert_eq!(
            harness_row(Harness::GeminiCli).guide_url,
            Some(GEMINI_GUIDE),
            "the Gemini guide link is the approved repository status/eligibility section"
        );
    }

    // ---- IPC wire contract shared with src/ipc/backend.ts ----

    use crate::integrations::catalog::{self, ProductKind, ProductStatus};
    use crate::integrations::installer::{HookInfo, HookState};
    use crate::integrations::{Integration, Monitoring};
    use crate::monitor::runtime::MonitorStatus;

    const SAMPLE_NOW_MS: i64 = 1_767_225_600_000;
    const SAMPLE_NO_PROGRAMS: [&str; 0] = [];
    const SAMPLE_NO_COMMANDS: [InstallCommand; 0] = [];
    const SAMPLE_CLI_PROGRAMS: [&str; 1] = ["example-cli"];
    const SAMPLE_DESKTOP_PROGRAMS: [&str; 1] = ["Example Desktop.exe"];
    const SAMPLE_CLI_COMMANDS: [InstallCommand; 2] = [
        COMMAND,
        InstallCommand {
            os: Os::Macos,
            shell: Shell::Terminal,
            command: "curl -fsSL https://example.com/install.sh | sh",
            needs: None,
            source_url: "https://example.com/docs",
        },
    ];
    const SAMPLE_DOWNLOAD_WINDOWS: Download = Download {
        os: Os::Windows,
        url: "https://example.com/download",
        requirements: Some("Windows 10+"),
    };
    const SAMPLE_DOWNLOAD_MACOS: Download = Download {
        os: Os::Macos,
        url: "https://example.com/download-mac",
        requirements: Some("Apple Silicon"),
    };

    /// The named Gemini row: its guide URL and note are both Some, and it has no Copy action.
    fn sample_gemini_row() -> Integration {
        let gemini = harness_install(Harness::GeminiCli).expect("Gemini has an install row");
        Integration {
            harness: Harness::GeminiCli,
            kind: Some(ProductKind::Cli),
            status: Some(InstallStatus::NotDetected),
            evidence: Vec::new(),
            looked_in: vec!["PATH".to_string(), r"C:\Users\Ada\AppData\Roaming\npm".to_string()],
            programs: gemini.programs,
            commands: gemini.commands,
            guide_url: gemini.guide_url,
            note: gemini.note,
            found: Vec::new(),
            program: None,
            monitoring: Monitoring::Passive,
            running: 0,
            last_event_ms: None,
            hooks: None,
            enabled: true,
        }
    }

    /// A detected Codex row: program and config evidence, both commands, and a hooks block.
    fn sample_codex_row() -> Integration {
        let codex = harness_install(Harness::Codex).expect("Codex has an install row");
        Integration {
            harness: Harness::Codex,
            kind: Some(ProductKind::Cli),
            status: Some(InstallStatus::Detected),
            evidence: vec![
                Evidence { path: r"C:\Users\Ada\AppData\Roaming\npm\codex.cmd".to_string(), kind: EvidenceKind::Program },
                Evidence { path: r"C:\Users\Ada\.codex".to_string(), kind: EvidenceKind::Config },
            ],
            looked_in: vec!["PATH".to_string(), r"C:\Users\Ada\AppData\Roaming\npm".to_string()],
            programs: codex.programs,
            commands: codex.commands,
            guide_url: codex.guide_url,
            note: codex.note,
            found: vec![
                r"C:\Users\Ada\AppData\Roaming\npm\codex.cmd".to_string(),
                r"C:\Users\Ada\.codex".to_string(),
            ],
            program: Some(r"C:\Users\Ada\AppData\Roaming\npm\codex.cmd".to_string()),
            monitoring: Monitoring::Passive,
            running: 1,
            last_event_ms: Some(SAMPLE_NOW_MS - 4_000),
            hooks: Some(HookInfo {
                file: r"C:\Users\Ada\.codex\hooks.json".to_string(),
                state: HookState::Installed,
                missing: vec!["session_start".to_string()],
                relay_present: true,
                last_hook_ms: Some(SAMPLE_NOW_MS - 2_000),
            }),
            enabled: true,
        }
    }

    /// Other tools has no product kind and no installation verdict.
    fn sample_other_tools_row() -> Integration {
        Integration {
            harness: Harness::Generic,
            kind: None,
            status: None,
            evidence: Vec::new(),
            looked_in: Vec::new(),
            programs: &SAMPLE_NO_PROGRAMS,
            commands: &SAMPLE_NO_COMMANDS,
            guide_url: None,
            note: None,
            found: vec!["my-agent".to_string()],
            program: None,
            monitoring: Monitoring::Passive,
            running: 1,
            last_event_ms: Some(SAMPLE_NOW_MS - 60_000),
            hooks: None,
            enabled: true,
        }
    }

    fn sample_cli_product() -> ProductStatus {
        ProductStatus {
            id: "example_cli".to_string(),
            name: "Example CLI".to_string(),
            kind: ProductKind::Cli,
            status: InstallStatus::NotDetected,
            evidence: Vec::new(),
            looked_in: vec!["PATH".to_string(), r"C:\Users\Ada\AppData\Roaming\npm".to_string()],
            programs: &SAMPLE_CLI_PROGRAMS,
            commands: &SAMPLE_CLI_COMMANDS,
            downloads: Vec::new(),
            guide_url: Some("https://example.com/cli-guide"),
            note: Some("Example CLI note."),
            installed: false,
            found: Vec::new(),
            program: None,
            running: 0,
            harness: Some(Harness::Generic),
        }
    }

    fn sample_desktop_product() -> ProductStatus {
        ProductStatus {
            id: "example_desktop".to_string(),
            name: "Example Desktop".to_string(),
            kind: ProductKind::Desktop,
            status: InstallStatus::FilesFoundOnly,
            evidence: vec![Evidence {
                path: r"C:\Users\Ada\AppData\Local\Packages\Example".to_string(),
                kind: EvidenceKind::Data,
            }],
            looked_in: vec![
                r"C:\Users\Ada\AppData\Local\Programs\Example".to_string(),
                r"C:\Users\Ada\AppData\Local\Packages\Example".to_string(),
            ],
            programs: &SAMPLE_DESKTOP_PROGRAMS,
            commands: &SAMPLE_NO_COMMANDS,
            downloads: vec![SAMPLE_DOWNLOAD_WINDOWS, SAMPLE_DOWNLOAD_MACOS],
            guide_url: Some("https://example.com/desktop-guide"),
            note: None,
            installed: false,
            found: vec![r"C:\Users\Ada\AppData\Local\Packages\Example".to_string()],
            program: None,
            running: 0,
            harness: None,
        }
    }

    /// A representative MonitorStatus whose serialization is committed as
    /// `src/ipc/monitor-status.sample.json`, the cross-language contract sample.
    fn representative_monitor_status() -> MonitorStatus {
        MonitorStatus {
            config_dirs: vec![
                r"C:\Users\Ada\.claude".to_string(),
                r"C:\Users\Ada\AppData\Roaming\orca\claude-profiles\lab\home".to_string(),
            ],
            watched_roots: vec![r"C:\Users\Ada\.claude\projects".to_string()],
            live_processes: 2,
            integrations: vec![sample_gemini_row(), sample_codex_row(), sample_other_tools_row()],
            products: vec![sample_cli_product(), sample_desktop_product()],
            errors: vec!["the activity pipe is busy".to_string()],
            started_at_ms: SAMPLE_NOW_MS,
        }
    }

    #[test]
    fn the_monitor_status_sample_matches_the_rust_wire_shape() {
        let actual = serde_json::to_value(representative_monitor_status()).expect("serialize MonitorStatus");
        let sample: serde_json::Value =
            serde_json::from_str(include_str!("../../../src/ipc/monitor-status.sample.json")).expect("parse the committed sample");
        assert_eq!(actual, sample, "regenerate src/ipc/monitor-status.sample.json after changing the Rust wire shape");
    }

    #[test]
    fn evidence_kinds_keep_their_wire_names() {
        for (kind, name) in [
            (EvidenceKind::Program, "program"),
            (EvidenceKind::Config, "config"),
            (EvidenceKind::Data, "data"),
            (EvidenceKind::Package, "package"),
            (EvidenceKind::Appx, "appx"),
        ] {
            assert_eq!(
                serde_json::to_value(kind).expect("serialize an evidence kind"),
                serde_json::Value::String(name.to_string()),
                "{kind:?} must keep the name the TypeScript type requires"
            );
        }
    }

    #[test]
    fn guide_url_and_note_serialize_when_both_are_present() {
        let row = sample_gemini_row();
        assert!(row.guide_url.is_some(), "the fixture must carry a guide URL");
        assert!(row.note.is_some(), "the fixture must carry a note");
        let value = serde_json::to_value(&row).expect("serialize an Integration row");
        assert_eq!(value["guideUrl"], GEMINI_GUIDE);
        assert_eq!(value["note"], "Use Google's setup guidance for eligible accounts or paid API access.");
    }

    #[test]
    fn the_windows_download_for_a_real_product_is_the_windows_page_not_the_mac_page() {
        let spec = catalog::spec("chatgpt_desktop").expect("a real desktop product row");
        let build = Some(26_100);
        let windows = catalog::download_url(spec, Os::Windows, build).expect("the Windows download");
        let macos = catalog::download_url(spec, Os::Macos, build).expect("the macOS reference download");
        assert_eq!(windows, "https://apps.microsoft.com/detail/9plm9xgg6vks", "Windows must resolve to the Store page");
        assert_ne!(windows, macos, "the Windows platform must not return the macOS reference URL");
        assert_eq!(
            catalog::downloads_for(spec, build).first().map(|download| download.os),
            Some(Os::Windows),
            "Windows is listed first, the platform the default command uses"
        );
    }
}
