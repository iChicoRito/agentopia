//! Maps one harness tool call to an agent state, with honest evidence.

use std::sync::LazyLock;

use regex::Regex;
use serde_json::Value;

use super::redact::summarize_command;
use super::{AgentState, Evidence};

#[derive(Debug, Clone, PartialEq)]
pub struct Classified {
    pub state: AgentState,
    pub evidence: Evidence,
    pub target: Option<String>,
}

pub fn classify_tool(tool: &str, input: &Value) -> Classified {
    use AgentState::*;
    use Evidence::*;
    let name = tool.to_ascii_lowercase();
    let n = name.as_str();
    let path = || str_field(input, &["file_path", "filePath", "path", "notebook_path", "absolute_path"]);

    if SHELL_TOOLS.contains(&n) {
        let cmd = command_text(input).unwrap_or_default();
        let target = (!cmd.is_empty()).then(|| summarize_command(&cmd));
        return if is_test_command(&cmd) {
            Classified { state: Testing, evidence: Observed, target }
        } else if REVIEW_COMMAND.is_match(&cmd) {
            Classified { state: Reviewing, evidence: Inferred, target }
        } else {
            Classified { state: Executing, evidence: Observed, target }
        };
    }
    let (state, evidence, target) = match n {
        "read" | "notebookread" | "view_image" | "read_file" | "read_many_files" => (Reading, Observed, path()),
        // Searching local files is reading them (prompt-02); Researching is the web and docs.
        "grep" | "glob" | "ls" | "list" | "list_directory" | "search_file_content" | "codesearch" => {
            (Reading, Observed, str_field(input, &["pattern", "query"]).or_else(path))
        }
        "websearch" | "webfetch" | "web_search" | "web_fetch" | "google_web_search" => {
            (Researching, Observed, str_field(input, &["query", "url"]).or_else(path))
        }
        "edit" | "write" | "multiedit" | "notebookedit" | "write_file" | "replace" => (Coding, Observed, path()),
        "apply_patch" | "patch" => (Coding, Observed, patch_target(input).or_else(path)),
        // short names only: Codex's `task`/`message` fields hold the whole task text
        "agent" | "task" | "spawn_agent" | "delegate_task" | "subagent" => {
            (Delegating, Observed, str_field(input, &["description", "task_name", "title"]))
        }
        "todowrite" | "todoread" | "update_plan" | "enterplanmode" | "exitplanmode" | "taskcreate" | "taskupdate" => {
            (Planning, Observed, None)
        }
        "sendmessage" | "send_message" | "followup_task" | "interrupt_agent" => (Collaborating, Observed, None),
        // Codex's wait_agent: the agent itself waits for its subagents
        "askuserquestion" | "ask_user" | "elicitation" | "request_user_input" | "wait_agent" | "question" => (Waiting, Observed, None),
        "write_stdin" => (Executing, Observed, None),
        "skill" => match skill_state(&str_field(input, &["skill", "name"]).unwrap_or_default()) {
            Some(state) => (state, Inferred, None),
            None => (Processing, Observed, None),
        },
        _ if n.starts_with("mcp__") && ["docs", "context7", "search", "fetch"].iter().any(|k| n.contains(k)) => {
            (Researching, Observed, str_field(input, &["query", "url", "libraryName"]))
        }
        _ => (Processing, Observed, None),
    };
    // URLs, patterns and descriptions can carry secrets and run long, like commands
    Classified { state, evidence, target: target.map(|t| summarize_command(&t)) }
}

pub fn is_test_command(cmd: &str) -> bool {
    TEST_COMMAND.is_match(cmd)
}

/// What a fresh subagent is probably doing before its first tool call, from its declared type.
pub fn baseline_for_subagent_type(agent_type: &str) -> Option<Classified> {
    let t = agent_type.to_ascii_lowercase();
    let state = if t == "explore" {
        AgentState::Reading // it searches the code
    } else if t == "plan" {
        AgentState::Architecting
    } else if t.contains("review") {
        AgentState::Reviewing
    } else if t.contains("debug") {
        AgentState::Debugging
    } else if t.contains("test") {
        AgentState::Testing
    } else {
        return None;
    };
    Some(Classified { state, evidence: Evidence::Inferred, target: None })
}

const SHELL_TOOLS: &[&str] =
    &["bash", "powershell", "shell", "exec_command", "local_shell", "run_shell_command", "container.exec"];

static TEST_COMMAND: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        // a program may carry a path and, on Windows, a .cmd/.exe/.bat name (Codex runs `npm.cmd test`)
        r"(?i)(?:^|[\s;&|(\\/])(?:cargo(?:\.exe)?\s+(?:test|nextest)|(?:npm|pnpm|yarn|bun)(?:\.cmd|\.exe|\.bat)?\s+(?:run\s+)?test\b|npx(?:\.cmd)?\s+(?:vitest|jest|mocha|playwright\s+test)\b|vitest\b|jest\b|mocha\b|pytest\b|python\d*(?:\.\d+)?(?:\.exe)?\s+-m\s+(?:pytest|unittest)\b|go(?:\.exe)?\s+test\b|dotnet(?:\.exe)?\s+test\b|mvn(?:\.cmd)?\s+(?:\S+\s+)*test\b|gradlew?(?:\.bat)?\s+(?:\S+\s+)*test\b|phpunit\b|rspec\b|deno(?:\.exe)?\s+test\b|ctest\b|playwright\s+test\b|mix\s+test\b)",
    )
    .expect("valid test-runner pattern")
});

static REVIEW_COMMAND: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:^|[\s;&|(])(?:git\s+(?:diff|log|show|blame)\b|gh\s+pr\s+(?:view|diff|checks|review)\b)")
        .expect("valid review pattern")
});

static PATCH_FILE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\*\*\* (?:Update|Add|Delete) File: ([^\r\n]+)").expect("valid patch pattern"));

/// Skill names only hint at intent, so every match here is reported as inferred.
fn skill_state(skill: &str) -> Option<AgentState> {
    let s = skill.to_ascii_lowercase();
    let has = |k: &str| s.contains(k);
    Some(if has("debug") {
        AgentState::Debugging
    } else if has("review") {
        AgentState::Reviewing
    } else if has("refactor") {
        AgentState::Refactoring
    } else if has("architect") {
        AgentState::Architecting
    } else if has("test") || has("tdd") {
        AgentState::Testing
    } else if has("brainstorm") || (has("plan") && !has("executing")) {
        AgentState::Planning
    } else {
        return None;
    })
}

fn str_field(input: &Value, keys: &[&str]) -> Option<String> {
    keys.iter()
        .find_map(|k| input.get(*k)?.as_str().filter(|v| !v.is_empty()).map(str::to_owned))
}

/// Shell command as one string; Codex sends `["bash", "-lc", "cmd"]` arrays.
fn command_text(input: &Value) -> Option<String> {
    let v = input.get("command").or_else(|| input.get("cmd"))?;
    match v {
        Value::String(s) => Some(s.clone()),
        Value::Array(parts) => Some(parts.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" ")),
        _ => None,
    }
}

/// First file named in a patch body (raw string, `{"input": "..."}` or OpenCode's `{"patchText": "..."}`).
fn patch_target(input: &Value) -> Option<String> {
    let body = input.as_str().or_else(|| input.get("input")?.as_str()).or_else(|| input.get("patchText")?.as_str())?;
    Some(PATCH_FILE.captures(body)?.get(1)?.as_str().trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use AgentState::*;
    use Evidence::*;
    use serde_json::json;

    fn check(tool: &str, input: Value, state: AgentState, evidence: Evidence, target: Option<&str>) {
        let got = classify_tool(tool, &input);
        assert_eq!(
            got,
            Classified { state, evidence, target: target.map(str::to_owned) },
            "{tool} {input}"
        );
    }

    #[test]
    fn classifies_known_tools() {
        check("Read", json!({"file_path": "C:/x/a.rs"}), Reading, Observed, Some("C:/x/a.rs"));
        check("Bash", json!({"command": "cargo test -p core"}), Testing, Observed, Some("cargo test -p core"));
        check("PowerShell", json!({"command": "npm run build"}), Executing, Observed, Some("npm run build"));
        check(
            "Agent",
            json!({"description": "find auth", "subagent_type": "Explore", "prompt": "..."}),
            Delegating,
            Observed,
            Some("find auth"),
        );
        check("Skill", json!({"skill": "superpowers:brainstorming"}), Planning, Inferred, None);
        check("mcp__context7__query-docs", json!({"query": "tauri tray"}), Researching, Observed, Some("tauri tray"));
        check("Bash", json!({"command": "git diff HEAD~1"}), Reviewing, Inferred, Some("git diff HEAD~1"));
        check("SomethingNew", json!({}), Processing, Observed, None);
    }

    #[test]
    fn classifies_search_edit_plan_and_wait_tools() {
        // prompt-02: searching local files is reading them; Researching is the web and docs
        check("Grep", json!({"pattern": "fn main"}), Reading, Observed, Some("fn main"));
        check("Glob", json!({"pattern": "**/*.rs"}), Reading, Observed, Some("**/*.rs"));
        check("list_directory", json!({"path": "src"}), Reading, Observed, Some("src"));
        check("WebFetch", json!({"url": "https://x.dev"}), Researching, Observed, Some("https://x.dev"));
        check("Edit", json!({"file_path": "src/a.rs"}), Coding, Observed, Some("src/a.rs"));
        check("Write", json!({"file_path": "src/b.rs"}), Coding, Observed, Some("src/b.rs"));
        check("NotebookEdit", json!({"notebook_path": "n.ipynb"}), Coding, Observed, Some("n.ipynb"));
        check("TodoWrite", json!({"todos": []}), Planning, Observed, None);
        check("EnterPlanMode", json!({}), Planning, Observed, None);
        check("SendMessage", json!({"to": "worker"}), Collaborating, Observed, None);
        check("AskUserQuestion", json!({}), Waiting, Observed, None);
    }

    #[test]
    fn classifies_codex_and_opencode_tools() {
        check("shell", json!({"command": ["bash", "-lc", "pytest -q"]}), Testing, Observed, Some("bash -lc pytest -q"));
        check("exec_command", json!({"cmd": "ls -la"}), Executing, Observed, Some("ls -la"));
        check(
            "apply_patch",
            json!({"input": "*** Begin Patch\n*** Update File: src/lib.rs\n@@\n-a\n+b\n*** End Patch"}),
            Coding,
            Observed,
            Some("src/lib.rs"),
        );
        check("update_plan", json!({"plan": []}), Planning, Observed, None);
        check("read", json!({"filePath": "README.md"}), Reading, Observed, Some("README.md"));
    }

    #[test]
    fn classifies_opencode_tools() {
        // OpenCode 2.4 names (Ground truth): subagent, question, patch with patchText, execute with code
        check("subagent", json!({"agent": "explorer", "description": "Map the UI", "prompt": "long task text"}), Delegating, Observed, Some("Map the UI"));
        check("question", json!({"questions": [{"question": "which db?"}]}), Waiting, Observed, None);
        check("patch", json!({"patchText": "*** Begin Patch\n*** Add File: src/a.ts\n+x\n*** End Patch"}), Coding, Observed, Some("src/a.ts"));
        check("execute", json!({"code": "await tools.read({path: 'a'})"}), Processing, Observed, None);
        check("websearch", json!({"query": "tokio named pipe"}), Researching, Observed, Some("tokio named pipe"));
    }

    #[test]
    fn classifies_codex_agent_tools() {
        check("request_user_input", json!({"questions": [{"question": "which db?"}]}), Waiting, Observed, None);
        check("wait_agent", json!({"timeout_ms": 30000}), Waiting, Observed, None);
        check("followup_task", json!({"message": "also fix the tests", "target": "a1"}), Collaborating, Observed, None);
        check("interrupt_agent", json!({"target": "a1"}), Collaborating, Observed, None);
        check("delegate_task", json!({"task": "the whole long task text", "title": "Fix login"}), Delegating, Observed, Some("Fix login"));
        check("spawn_agent", json!({"task_name": "explore-auth", "message": "look at the auth code"}), Delegating, Observed, Some("explore-auth"));
        check("write_stdin", json!({"chars": "y\n", "session_id": 3}), Executing, Observed, None);
        // a code-mode cell: JavaScript that calls other tools; what it does shows in its nested calls
        check("exec", json!("const r = await tools.exec_command({cmd: 'ls'});"), Processing, Observed, None);
    }

    #[test]
    fn skills_map_to_inferred_states() {
        check("Skill", json!({"skill": "superpowers:systematic-debugging"}), Debugging, Inferred, None);
        check("Skill", json!({"skill": "code-review"}), Reviewing, Inferred, None);
        check("Skill", json!({"skill": "safe-refactor"}), Refactoring, Inferred, None);
        check("Skill", json!({"skill": "superpowers:test-driven-development"}), Testing, Inferred, None);
        check("Skill", json!({"skill": "superpowers:executing-plans"}), Processing, Observed, None);
        check("Skill", json!({"skill": "impeccable"}), Processing, Observed, None);
    }

    #[test]
    fn all_targets_are_redacted_and_bounded() {
        let url = classify_tool("WebFetch", &json!({"url": "https://api.x.dev/v1?api_key=zzz999&q=1"}));
        assert!(!url.target.unwrap().contains("zzz999"));
        let long = classify_tool("Grep", &json!({"pattern": "a".repeat(500)}));
        assert!(long.target.unwrap().chars().count() <= 161);
        let agent = classify_tool("Agent", &json!({"description": "use token=abc123 to log in"}));
        assert!(!agent.target.unwrap().contains("abc123"));
    }

    #[test]
    fn detects_test_runners() {
        for yes in [
            "cargo test",
            "cargo nextest run",
            "npm test",
            "npm run test:unit",
            "pnpm test -- --watch=false",
            "npx vitest run",
            "cd app && pytest -q",
            "python -m unittest discover",
            "go test ./...",
            "dotnet test",
            "npx playwright test",
            // Codex on Windows runs commands through PowerShell with .cmd/.exe names
            r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe -Command npm.cmd test",
            "cargo.exe test -p core",
            "npx.cmd vitest run",
        ] {
            assert!(is_test_command(yes), "{yes}");
        }
        for no in ["cargo build", "npm run build", "echo test", "git status", "cat latest.txt"] {
            assert!(!is_test_command(no), "{no}");
        }
    }

    #[test]
    fn subagent_types_have_inferred_baselines() {
        let state = |t: &str| baseline_for_subagent_type(t).map(|c| (c.state, c.evidence));
        assert_eq!(state("Explore"), Some((Reading, Inferred)), "Explore searches the code");
        assert_eq!(state("Plan"), Some((Architecting, Inferred)));
        assert_eq!(state("caveman:cavecrew-reviewer"), Some((Reviewing, Inferred)));
        assert_eq!(state("general-purpose"), None);
    }
}
