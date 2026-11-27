//! Which running processes are coding harnesses. Process info is for discovery and liveness only;
//! it never says what an agent is doing.

use std::path::Path;

use crate::events::Harness;

/// Cheap first filter on the process name before reading command lines.
pub fn is_candidate_name(name: &str) -> bool {
    let stem = exe_stem(name);
    matches!(stem.as_str(), "claude" | "node" | "bun" | "opencode" | "gemini" | "codex") || stem.starts_with("codex-")
}

pub fn match_signature(name: &str, exe: Option<&Path>, cmd: &[String]) -> Option<Harness> {
    // Electron helper processes (renderer, gpu, utility) of desktop apps
    if cmd.iter().any(|a| a.starts_with("--type=")) {
        return None;
    }
    let exe = exe.map(|p| p.to_string_lossy().to_ascii_lowercase().replace('\\', "/")).unwrap_or_default();
    let args = cmd.join(" ").to_ascii_lowercase().replace('\\', "/");
    match exe_stem(name).as_str() {
        // Claude Desktop ships its own claude.exe; it is not the Claude Code CLI
        "claude" if !exe.contains("/anthropicclaude/") && !exe.contains("/windowsapps/") => Some(Harness::ClaudeCode),
        "node" | "bun" => NODE_PACKAGES.iter().find(|(pkg, _)| args.contains(pkg)).map(|(_, h)| *h),
        "opencode" => Some(Harness::OpenCode),
        "gemini" => Some(Harness::GeminiCli),
        s if s == "codex" || s.starts_with("codex-") => Some(Harness::Codex),
        _ => None,
    }
}

/// npm packages that run a harness under node/bun.
const NODE_PACKAGES: &[(&str, Harness)] = &[
    ("@anthropic-ai/claude-code", Harness::ClaudeCode),
    ("@openai/codex", Harness::Codex),
    ("opencode-ai", Harness::OpenCode),
    ("@google/gemini-cli", Harness::GeminiCli),
];

fn exe_stem(name: &str) -> String {
    let lower = name.to_ascii_lowercase();
    lower.strip_suffix(".exe").unwrap_or(&lower).to_string()
}

/// The user's signature (a program name) a process matches, for the generic adapter.
pub fn match_generic(name: &str, signatures: &[String]) -> Option<String> {
    let stem = exe_stem(name);
    signatures.iter().find(|s| **s == stem).cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_user_signature_matches_the_program_name() {
        let sigs = vec!["deepseek".to_string(), "cmd-code".to_string()];
        assert_eq!(match_generic("DeepSeek.EXE", &sigs), Some("deepseek".into()));
        assert_eq!(match_generic("cmd-code", &sigs), Some("cmd-code".into()));
        assert_eq!(match_generic("deepseeker.exe", &sigs), None);
        assert_eq!(match_generic("deepseek.exe", &[]), None);
    }

    fn m(name: &str, exe: &str, cmd: &[&str]) -> Option<Harness> {
        let cmd: Vec<String> = cmd.iter().map(|s| s.to_string()).collect();
        match_signature(name, Some(Path::new(exe)), &cmd)
    }

    #[test]
    fn claude_native_cli_matches() {
        let exe = r"C:\Users\u\.local\bin\claude.exe";
        assert_eq!(m("claude.exe", exe, &[exe, "code"]), Some(Harness::ClaudeCode));
        assert_eq!(m("claude", "/usr/local/bin/claude", &["claude"]), Some(Harness::ClaudeCode));
    }

    #[test]
    fn claude_desktop_does_not_match() {
        let exe = r"C:\Users\u\AppData\Local\AnthropicClaude\app-1.0\claude.exe";
        assert_eq!(m("claude.exe", exe, &[exe]), None);
        let store = r"C:\Program Files\WindowsApps\Claude_1.0.0.0_x64__abc\app\claude.exe";
        assert_eq!(m("claude.exe", store, &[store]), None);
    }

    #[test]
    fn electron_helper_does_not_match() {
        let exe = r"C:\Users\u\.local\bin\claude.exe";
        assert_eq!(m("claude.exe", exe, &[exe, "--type=renderer"]), None);
    }

    #[test]
    fn node_claude_code_matches() {
        let node = r"C:\Program Files\nodejs\node.exe";
        let cli = r"C:\Users\u\AppData\Roaming\npm\node_modules\@anthropic-ai\claude-code\cli.js";
        assert_eq!(m("node.exe", node, &[node, cli]), Some(Harness::ClaudeCode));
        assert_eq!(m("node.exe", node, &[node, "server.js"]), None, "other node apps are not harnesses");
    }

    #[test]
    fn codex_native_matches() {
        let exe = r"C:\Users\u\AppData\Roaming\npm\node_modules\@openai\codex\vendor\codex-x86_64-pc-windows-msvc.exe";
        assert_eq!(m("codex-x86_64-pc-windows-msvc.exe", exe, &[exe]), Some(Harness::Codex));
        let node = r"C:\Program Files\nodejs\node.exe";
        let js = r"C:\Users\u\AppData\Roaming\npm\node_modules\@openai\codex\bin\codex.js";
        assert_eq!(m("node.exe", node, &[node, js]), Some(Harness::Codex));
    }

    #[test]
    fn opencode_and_gemini_match() {
        let exe = r"C:\Users\u\.opencode\bin\opencode.exe";
        assert_eq!(m("opencode.exe", exe, &[exe]), Some(Harness::OpenCode));
        let node = r"C:\Program Files\nodejs\node.exe";
        let gem = r"C:\Users\u\AppData\Roaming\npm\node_modules\@google\gemini-cli\dist\index.js";
        assert_eq!(m("node.exe", node, &[node, gem]), Some(Harness::GeminiCli));
    }

    #[test]
    fn candidate_names_are_cheap_prefilter() {
        for yes in ["claude.exe", "Claude.exe", "node.exe", "codex.exe", "codex-x86_64-pc-windows-msvc.exe", "opencode", "bun.exe"] {
            assert!(is_candidate_name(yes), "{yes}");
        }
        for no in ["explorer.exe", "Code.exe", "chrome.exe", "nodemon.exe"] {
            assert!(!is_candidate_name(no), "{no}");
        }
    }
}
