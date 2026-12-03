//! Which running processes are coding harnesses. Process info is for discovery and liveness only;
//! it never says what an agent is doing.

use std::path::Path;

use crate::events::Harness;

/// Cheap first filter on the process name before reading command lines.
pub fn is_candidate_name(name: &str) -> bool {
    let stem = exe_stem(name);
    matches!(
        stem.as_str(),
        "claude"
            | "claude-desktop"
            | "node"
            | "bun"
            | "opencode"
            | "gemini"
            | "codex"
            | "chatgpt"
            | "antigravity"
            | "antigravity ide"
            | "agy"
            | "deepseek harness"
            | "dsh"
            | "dsh-tui"
            | "dst"
            | "commandcode"
            | "command-code"
            | "cmdc"
            | "command code"
            | "pi"
            | "omp"
            | "hermes"
            | "hermes agent"
            | "hermes-acp"
    ) || stem.starts_with("codex-")
}

/// Only a CLI invocation that can open a session can own a recent transcript.
fn command_code_session(args: &[String]) -> bool {
    let mut options = args.iter().take_while(|arg| arg.as_str() != "--");
    if options.clone().any(|arg| matches!(arg.as_str(), "-h" | "--help" | "-V" | "-v" | "--version")) {
        return false;
    }
    !matches!(
        options.find(|arg| !arg.starts_with('-')).map(String::as_str),
        Some("help" | "version" | "login" | "logout" | "install" | "update" | "upgrade" | "auth" | "doctor" | "config" | "mcp" | "mods" | "skills" | "taste")
    )
}

fn command_code_module(cmd: &[String]) -> Option<&[String]> {
    let script = cmd.iter().skip(1).position(|arg| !arg.starts_with('-'))? + 1;
    if cmd[1..script].iter().any(|arg| matches!(arg.split('=').next(), Some("-e" | "--eval" | "-p" | "--print"))) {
        return None;
    }
    let path = cmd[script].to_ascii_lowercase().replace('\\', "/");
    (path.ends_with("/node_modules/command-code/dist/index.mjs") || path == "node_modules/command-code/dist/index.mjs")
        .then_some(&cmd[script + 1..])
}

/// Which catalog product (not `Harness`) this top-level process belongs to.
///
/// Electron helpers (`--type=...`) are ignored. `cmd.exe` is never Command Code.
pub fn match_product(name: &str, exe: Option<&Path>, cmd: &[String]) -> Option<&'static str> {
    if cmd.iter().any(|a| a.starts_with("--type=")) {
        return None;
    }
    let exe = exe.map(|p| p.to_string_lossy().to_ascii_lowercase().replace('\\', "/")).unwrap_or_default();
    // Only the module path, never later user arguments: a prompt mentioning a package name
    // must not make an unrelated node process look like that product.
    let launch = cmd
        .iter()
        .skip(1)
        .find(|a| !a.starts_with('-'))
        .map(|a| a.to_ascii_lowercase().replace('\\', "/"))
        .unwrap_or_default();
    match exe_stem(name).as_str() {
        // Claude Desktop ships its own claude.exe; the CLI is matched separately.
        "claude-desktop" => Some("claude_desktop"),
        "claude"
            if exe.contains("/anthropicclaude/")
                || exe.contains("/windowsapps/claude_")
                || exe.contains("/windowsapps/anthropicpbc.claude_") =>
        {
            Some("claude_desktop")
        }
        "chatgpt" => Some("chatgpt_desktop"),
        // The older Codex Desktop UI is app/Codex.exe inside the OpenAI.Codex MSIX. Its bundled
        // app-server lives under app/resources/codex.exe and stays Harness::Codex.
        "codex" if exe.contains("/windowsapps/openai.codex_") && exe.contains("/app/") && !exe.contains("/app/resources/") => {
            Some("chatgpt_desktop")
        }
        "antigravity" | "antigravity ide" => Some("antigravity"),
        "agy" => Some("antigravity_cli"),
        // OpenCode Desktop uses OpenCode.exe under Programs; the CLI keeps Harness::OpenCode.
        "opencode" if exe.contains("/programs/opencode/") => Some("opencode_desktop"),
        "deepseek harness" => Some("deepseek_desktop"),
        "dsh" => Some("dsh"),
        "dsh-tui" | "dst" => Some("dsh_tui"),
        "commandcode" | "command-code" | "cmdc" if command_code_session(cmd.get(1..).unwrap_or_default()) => Some("command_code"),
        "command code" => Some("command_code_desktop"),
        "pi" => Some("pi"),
        "omp" => Some("omp"),
        // Hermes publishes two native CLI launchers, `hermes` and `hermes-acp`, in
        // `%LOCALAPPDATA%\hermes\bin` (or a .cmd fallback). Both are the CLI, not the desktop app.
        "hermes-acp" => Some("hermes"),
        // `Hermes Agent.exe` is the stable bundled and Store desktop executable.
        "hermes agent" => Some("hermes_desktop"),
        // The unbundled desktop `Hermes.exe` only from a verified packaged/installed route.
        // A bare `hermes.exe` under a generic `hermes` folder (Scoop, tools, custom) stays CLI.
        "hermes"
            if exe.contains("/windowsapps/nousresearchinc.hermesagent_")
                || exe.contains("/windowsapps/nousresearch.hermesbundled_")
                || exe.contains("/windowsapps/nousresearch.hermes_")
                || exe.contains("/programs/hermes/")
                || exe.contains("/local/hermes/hermes.exe")
                || exe.contains("/hermes-agent/apps/desktop/release/") =>
        {
            Some("hermes_desktop")
        }
        "hermes" => Some("hermes"),
        // npm-installed CLIs run their package entry point under node/bun. `launch` is only
        // the script path (and one launch flag), never later user arguments.
        "node" | "bun" if launch.contains("@deepseek-harness-tui/dsh-tui") || launch.contains("/dsh-tui/") || launch.contains("dsh-tui.js") => {
            Some("dsh_tui")
        }
        "node" | "bun" if launch.contains("@deepseek-ai/dsh") || launch.contains("/dsh/lib/bin.js") => Some("dsh"),
        "node" | "bun" if launch.contains("command-code") && (launch.contains("/programs/command code/") || launch.contains("/command code/resources/")) => {
            Some("command_code_desktop")
        }
        "node" | "bun" if command_code_module(cmd).is_some_and(command_code_session) => Some("command_code"),
        "node" | "bun" if launch.contains("@oh-my-pi/pi-coding-agent") => Some("omp"),
        "node" | "bun" if launch.contains(".pi/agent/bin/pi-launcher.js") || launch.contains("@earendil-works/pi-coding-agent") => Some("pi"),
        _ => None,
    }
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
        // OpenCode Desktop's UI process is product presence, not a CLI session owner.
        "opencode" if !exe.contains("/programs/opencode/") => Some(Harness::OpenCode),
        "gemini" => Some(Harness::GeminiCli),
        // The older Codex Desktop UI is app/Codex.exe; app/resources/codex.exe is the app-server.
        s if (s == "codex" || s.starts_with("codex-"))
            && !(exe.contains("/windowsapps/openai.codex_") && exe.contains("/app/") && !exe.contains("/app/resources/")) =>
        {
            Some(Harness::Codex)
        }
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
    fn opencode_desktop_is_product_only() {
        let desktop = r"C:\Users\u\AppData\Local\Programs\OpenCode\OpenCode.exe";
        assert_eq!(product("OpenCode.exe", desktop, &[]), Some("opencode_desktop"));
        assert_eq!(m("OpenCode.exe", desktop, &[desktop]), None, "desktop UI is not a CLI harness");

        let cli = r"C:\Users\u\.opencode\bin\opencode.exe";
        assert_eq!(product("opencode.exe", cli, &[]), None);
        assert_eq!(m("opencode.exe", cli, &[cli]), Some(Harness::OpenCode));
    }

    #[test]
    fn older_codex_desktop_ui_is_product_but_resources_app_server_is_codex() {
        let app = r"C:\Program Files\WindowsApps\OpenAI.Codex_26.527.3686.0_x64__2p2nqsd0c76g0\app";
        let ui = format!(r"{app}\Codex.exe");
        assert_eq!(product("Codex.exe", ui.as_str(), &[]), Some("chatgpt_desktop"));
        assert_eq!(m("Codex.exe", ui.as_str(), &[ui.as_str()]), None, "older desktop UI is not the CLI");

        let server = format!(r"{app}\resources\codex.exe");
        assert_eq!(product("codex.exe", server.as_str(), &[]), None, "the bundled app-server is not the desktop UI");
        assert_eq!(m("codex.exe", server.as_str(), &[server.as_str()]), Some(Harness::Codex), "app-server stays Codex");

        let chatgpt = format!(r"{app}\ChatGPT.exe");
        assert_eq!(product("ChatGPT.exe", chatgpt.as_str(), &[]), Some("chatgpt_desktop"));
        assert_eq!(m("ChatGPT.exe", chatgpt.as_str(), &[chatgpt.as_str()]), None, "current ChatGPT UI is not Codex");
    }

    #[test]
    fn hermes_desktop_requires_a_verified_route_and_acp_is_cli() {
        assert_eq!(product("hermes.exe", r"C:\Users\u\AppData\Local\hermes\bin\hermes.exe", &[]), Some("hermes"));
        assert_eq!(product("hermes-acp.exe", r"C:\Users\u\AppData\Local\hermes\bin\hermes-acp.exe", &[]), Some("hermes"));
        assert_eq!(
            product("hermes.exe", r"C:\Users\u\scoop\apps\hermes\current\hermes.exe", &[]),
            Some("hermes"),
            "a custom CLI is not the desktop app"
        );
        assert_eq!(product("Hermes.exe", r"C:\Users\u\AppData\Local\hermes\Hermes.exe", &[]), Some("hermes_desktop"));
        assert_eq!(
            product(
                "Hermes.exe",
                r"C:\Users\u\AppData\Local\hermes\hermes-agent\apps\desktop\release\win-unpacked\Hermes.exe",
                &[]
            ),
            Some("hermes_desktop")
        );
        assert_eq!(
            product(
                "Hermes Agent.exe",
                r"C:\Users\u\AppData\Local\hermes\hermes-agent\apps\desktop\release\win-unpacked\Hermes Agent.exe",
                &[]
            ),
            Some("hermes_desktop")
        );
        assert_eq!(product("Hermes.exe", r"C:\Users\u\AppData\Local\Programs\Hermes\Hermes.exe", &[]), Some("hermes_desktop"));
    }

    #[test]
    fn candidate_names_are_cheap_prefilter() {
        for yes in [
            "claude.exe",
            "Claude.exe",
            "claude-desktop.exe",
            "node.exe",
            "codex.exe",
            "codex-x86_64-pc-windows-msvc.exe",
            "opencode",
            "bun.exe",
            "ChatGPT.exe",
            "Antigravity.exe",
            "Antigravity IDE.exe",
            "agy.exe",
            "DeepSeek Harness.exe",
            "dsh.exe",
            "dsh-tui.exe",
            "cmdc.exe",
            "Command Code.exe",
            "pi.exe",
            "omp.exe",
            "hermes.exe",
            "Hermes Agent.exe",
            "hermes-acp.exe",
        ] {
            assert!(is_candidate_name(yes), "{yes}");
        }
        for no in ["explorer.exe", "Code.exe", "chrome.exe", "nodemon.exe", "cmd.exe"] {
            assert!(!is_candidate_name(no), "{no}");
        }
    }

    fn product(name: &str, exe: &str, cmd: &[&str]) -> Option<&'static str> {
        let cmd: Vec<String> = cmd.iter().map(|s| s.to_string()).collect();
        match_product(name, Some(Path::new(exe)), &cmd)
    }

    #[test]
    fn product_matcher_keeps_desktop_apps_separate_from_cli_harnesses() {
        assert_eq!(product("claude.exe", r"C:\Users\u\.local\bin\claude.exe", &[]), None);
        assert_eq!(product("claude.exe", r"C:\Users\u\AppData\Local\AnthropicClaude\app-1.0\claude.exe", &[]), Some("claude_desktop"));
        assert_eq!(product("claude.exe", r"C:\Program Files\WindowsApps\Claude_1.0.0.0_x64__abc\app\Claude.exe", &[]), Some("claude_desktop"));
        assert_eq!(product("claude-desktop.exe", r"C:\Users\u\AppData\Local\Microsoft\WindowsApps\claude-desktop.exe", &[]), Some("claude_desktop"));
        assert_eq!(product("ChatGPT.exe", r"C:\Program Files\WindowsApps\OpenAI.Codex_1.0_x64__abc\app\ChatGPT.exe", &[]), Some("chatgpt_desktop"));
        assert_eq!(product("Antigravity.exe", r"C:\Users\u\AppData\Local\Programs\antigravity\Antigravity.exe", &[]), Some("antigravity"));
        assert_eq!(product("agy.exe", r"C:\Users\u\AppData\Local\agy\bin\agy.exe", &[]), Some("antigravity_cli"));
        assert_eq!(product("OpenCode.exe", r"C:\Users\u\AppData\Local\Programs\OpenCode\OpenCode.exe", &[]), Some("opencode_desktop"));
        assert_eq!(product("opencode.exe", r"C:\Users\u\.opencode\bin\opencode.exe", &[]), None, "CLI stays a Harness");
    }

    #[test]
    fn product_matcher_handles_npm_packages_and_command_code_aliases() {
        let node = r"C:\Program Files\nodejs\node.exe";
        assert_eq!(product("node.exe", node, &[node, r"C:\Users\u\AppData\Roaming\npm\node_modules\@deepseek-ai\dsh\lib\bin.js"]), Some("dsh"));
        assert_eq!(
            product("node.exe", node, &[node, r"C:\Users\u\AppData\Roaming\npm\node_modules\@deepseek-harness-tui\dsh-tui\dist\index.js"]),
            Some("dsh_tui")
        );
        assert_eq!(product("cmdc.exe", r"C:\Users\u\AppData\Roaming\npm\cmdc.exe", &[]), Some("command_code"));
        assert_eq!(product("command-code.exe", r"C:\Users\u\AppData\Roaming\npm\command-code.exe", &[]), Some("command_code"));
        assert_eq!(product("node.exe", node, &[node, r"C:\Users\u\AppData\Roaming\npm\node_modules\command-code\dist\index.mjs"]), Some("command_code"));
        assert_eq!(
            product("node.exe", node, &[node, r"C:\Users\u\AppData\Local\Programs\Command Code\resources\command-code\dist\index.mjs"]),
            Some("command_code_desktop")
        );
        assert_eq!(product("cmd.exe", r"C:\Windows\System32\cmd.exe", &[]), None, "cmd is never Command Code");
        assert_eq!(product("Command Code.exe", r"C:\Users\u\AppData\Local\Programs\Command Code\Command Code.exe", &[]), Some("command_code_desktop"));
        assert_eq!(product("DeepSeek Harness.exe", r"C:\Users\u\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe", &[]), Some("deepseek_desktop"));
        assert_eq!(product("pi.exe", r"C:\Users\u\.local\bin\pi.exe", &[]), Some("pi"));
        assert_eq!(product("omp.exe", r"C:\Users\u\AppData\Local\omp\omp.exe", &[]), Some("omp"));
        assert_eq!(product("hermes.exe", r"C:\Users\u\AppData\Local\hermes\bin\hermes.exe", &[]), Some("hermes"));
        assert_eq!(
            product("Hermes.exe", r"C:\Program Files\WindowsApps\NousResearch.Hermes_1.0_x64__abc\Hermes.exe", &[]),
            Some("hermes_desktop")
        );
        assert_eq!(
            product(
                "Hermes Agent.exe",
                r"C:\Program Files\WindowsApps\NousResearchInc.HermesAgent_1.0_x64__abc\Hermes Agent.exe",
                &[]
            ),
            Some("hermes_desktop")
        );
        assert_eq!(
            product(
                "Hermes Agent.exe",
                r"C:\Program Files\WindowsApps\NousResearch.HermesBundled_1.0_x64__abc\Hermes Agent.exe",
                &[]
            ),
            Some("hermes_desktop")
        );
        assert_eq!(product("Hermes.exe", r"C:\Users\u\AppData\Local\Programs\Hermes\Hermes.exe", &[]), Some("hermes_desktop"));
        assert_eq!(product("Hermes.exe", r"C:\Users\u\AppData\Local\hermes\Hermes.exe", &[]), Some("hermes_desktop"));
        assert_eq!(
            product("node.exe", node, &[node, r"C:\Users\u\.pi\agent\bin\pi-launcher.js"]),
            Some("pi")
        );
    }

    #[test]
    fn node_user_arguments_do_not_create_products() {
        let node = r"C:\Program Files\nodejs\node.exe";
        assert_eq!(product("node.exe", node, &[node, r"C:\work\server.js", "please fix command-code"]), None);
        assert_eq!(product("node.exe", node, &[node, r"C:\work\server.js", "summarize @deepseek-ai/dsh"]), None);
    }

    #[test]
    fn command_code_cli_filters_maintenance_and_inline_node_invocations() {
        let exe = r"C:\Users\u\AppData\Roaming\npm\cmdc.exe";
        let node = r"C:\Program Files\nodejs\node.exe";
        let script = r"C:\Users\u\AppData\Roaming\npm\node_modules\command-code\dist\index.mjs";
        assert_eq!(product("cmdc.exe", exe, &[exe, "fix the tests"]), Some("command_code"));
        assert_eq!(product("node.exe", node, &[node, script, "fix the tests"]), Some("command_code"));
        for maintenance in ["login", "logout", "install", "update", "upgrade", "auth", "doctor", "config", "mcp", "help", "version", "--help", "-h", "--version", "-v"] {
            assert_eq!(product("cmdc.exe", exe, &[exe, "--verbose", maintenance]), None, "{maintenance}");
            assert_eq!(product("node.exe", node, &[node, script, maintenance]), None, "{maintenance}");
        }
        assert_eq!(product("node.exe", node, &[node, "-e", script]), None);
        assert_eq!(product("node.exe", node, &[node, r"C:\workspace\unrelated-command-code.mjs"]), None);
    }

    #[test]
    fn electron_helpers_never_become_products() {
        assert_eq!(product("Claude.exe", r"C:\Users\u\AppData\Local\AnthropicClaude\app-1.0\claude.exe", &["Claude.exe", "--type=renderer"]), None);
        assert_eq!(product("Antigravity.exe", r"C:\Users\u\AppData\Local\Programs\antigravity\Antigravity.exe", &["Antigravity.exe", "--type=gpu"]), None);
        assert_eq!(product("ChatGPT.exe", r"C:\Program Files\WindowsApps\OpenAI.Codex_1.0_x64__abc\app\ChatGPT.exe", &["ChatGPT.exe", "--type=utility"]), None);
        assert_eq!(product("OpenCode.exe", r"C:\Users\u\AppData\Local\Programs\OpenCode\OpenCode.exe", &["OpenCode.exe", "--type=renderer"]), None);
    }
}
