//! Codex rollout lines (`<home>/sessions/YYYY/MM/DD/rollout-<ts>-<thread id>.jsonl`) into unified
//! events. One rollout is one thread: a session's main thread or one subagent. Keeps metadata
//! only: never prompts, messages, reasoning, tool output or code.

use std::collections::HashMap;

use serde_json::{Value, json};

use crate::events::classify::{Classified, classify_tool};
use crate::events::redact::summarize_command;
use crate::events::time::parse_rfc3339_ms;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};

/// Who a rollout belongs to, from its `session_meta` line.
#[derive(Debug, Clone, PartialEq)]
pub struct ThreadMeta {
    pub thread_id: String,
    pub session_id: String,
    /// "main" for the session's own thread, else the thread id.
    pub agent_id: String,
    /// "main", or the parent subagent's thread id; None for the main thread.
    pub parent_agent_id: Option<String>,
    /// "role: nickname" for a spawned subagent.
    pub name: Option<String>,
    pub agent_type: Option<String>,
    pub cwd: Option<String>,
    pub originator: Option<String>,
    /// When the thread started (its `session_meta` time).
    pub started_at_ms: i64,
}

/// Parse state for one rollout file.
#[derive(Debug, Default)]
pub struct RolloutCtx {
    /// Lines before the `session_meta` line produce no events: there is no identity yet.
    pub meta: Option<ThreadMeta>,
    pub model: Option<String>,
    pub workspace: Option<String>,
    /// Time of the newest line.
    pub last_ts_ms: i64,
    /// Collaboration mode of the last turn ("default", "plan").
    pub mode: Option<String>,
    /// call id -> (tool name, state) until the call ends.
    pub open_calls: HashMap<String, (String, AgentState)>,
    pub malformed: u32,
    /// Inside the history a fork copied from its parent (it starts with the parent's own
    /// `session_meta`): no events until this thread's first own turn.
    pub in_copy: bool,
}

pub fn parse_line(ctx: &mut RolloutCtx, line: &str) -> Vec<AgentEvent> {
    let line = line.trim();
    if line.is_empty() {
        return Vec::new();
    }
    let Ok(v) = serde_json::from_str::<Value>(line) else {
        ctx.malformed += 1;
        return Vec::new();
    };
    if let Some(ts) = text(&v, "timestamp").and_then(parse_rfc3339_ms) {
        ctx.last_ts_ms = ts;
    }
    let p = &v["payload"];
    let record = text(&v, "type").unwrap_or_default();
    if record == "session_meta" {
        match &ctx.meta {
            // the first one names the thread; another thread's is a fork's copy of its parent
            Some(own) => ctx.in_copy |= text(p, "id").is_some_and(|id| id != own.thread_id),
            None => {
                ctx.meta = thread_meta(p, ctx.last_ts_ms);
                if ctx.workspace.is_none() {
                    ctx.workspace = ctx.meta.as_ref().and_then(|m| m.cwd.clone());
                }
            }
        }
        return Vec::new();
    }
    let Some(meta) = ctx.meta.clone() else { return Vec::new() };
    if ctx.in_copy {
        // copied turns began before this thread did (`started_at` is in whole seconds)
        let own_turn = record == "event_msg"
            && text(p, "type") == Some("task_started")
            && p.get("started_at").and_then(Value::as_i64).is_none_or(|s| s * 1000 + 1000 > meta.started_at_ms);
        if !own_turn {
            return Vec::new();
        }
        ctx.in_copy = false;
    }
    let mut out = Vec::new();
    let ts = ctx.last_ts_ms;
    match (record, text(p, "type").unwrap_or_default()) {
        ("turn_context", _) => turn_context(ctx, &meta, p, &mut out),
        ("event_msg", "task_started") => {
            if let Some(turn) = text(p, "turn_id") {
                out.push(event(ctx, &meta, EventKind::PromptSubmitted, format!("turn:{turn}:start"), ts));
            }
        }
        // turn_aborted: the user pressed Esc; the turn is over either way
        ("event_msg", "task_complete" | "turn_aborted") => {
            if let Some(turn) = text(p, "turn_id") {
                out.push(event(ctx, &meta, EventKind::TurnCompleted, format!("turn:{turn}:end"), ts));
            }
        }
        ("event_msg", "item_completed") => item_completed(ctx, &meta, p, &mut out),
        ("response_item", "function_call") => {
            let args = text(p, "arguments").and_then(|a| serde_json::from_str(a).ok()).unwrap_or(Value::Null);
            call_started(ctx, &meta, p, &args, &mut out);
        }
        // apply_patch takes the patch text, exec a code-mode cell (JavaScript)
        ("response_item", "custom_tool_call") => call_started(ctx, &meta, p, p.get("input").unwrap_or(&Value::Null), &mut out),
        ("response_item", "function_call_output" | "custom_tool_call_output") => {
            if let Some(id) = text(p, "call_id") {
                call_ended(ctx, &meta, id, false, ts, &mut out);
            }
        }
        ("response_item", "web_search_call") => {
            if let Some(id) = text(p, "id") {
                let action = &p["action"];
                let query = text(action, "query").or_else(|| text(action, "url"));
                let c = classify_tool("web_search", &json!({ "query": query }));
                // written once it is done
                pair(ctx, &meta, id, "web_search", c, (ts, ts), false, &mut out);
            }
        }
        _ => {}
    }
    out
}

/// The thread's identity: a session's own thread is `main`; a subagent hangs under the thread that
/// spawned it (`main` when that is the session's own thread).
fn thread_meta(p: &Value, line_ts_ms: i64) -> Option<ThreadMeta> {
    let thread_id = text(p, "id")?.to_string();
    let started_at_ms = text(p, "timestamp").and_then(parse_rfc3339_ms).unwrap_or(line_ts_ms);
    let session_id = text(p, "session_id").unwrap_or(&thread_id).to_string();
    if session_id == thread_id {
        return Some(ThreadMeta {
            agent_id: MAIN_AGENT.to_string(),
            parent_agent_id: None,
            name: None,
            agent_type: None,
            cwd: text(p, "cwd").map(str::to_owned),
            originator: text(p, "originator").map(str::to_owned),
            started_at_ms,
            thread_id,
            session_id,
        });
    }
    let subagent = &p["source"]["subagent"];
    let spawn = &subagent["thread_spawn"];
    let field = |k: &str| text(spawn, k).or_else(|| text(p, k)).map(str::to_owned);
    let parent = match field("parent_thread_id") {
        Some(parent) if parent != session_id => parent,
        _ => MAIN_AGENT.to_string(),
    };
    let agent_type = field("agent_role").or_else(|| text(subagent, "other").map(str::to_owned));
    let nickname = field("agent_nickname");
    let name = match (&agent_type, &nickname) {
        (Some(t), Some(n)) => Some(format!("{t}: {n}")),
        _ => nickname.or_else(|| agent_type.clone()),
    };
    Some(ThreadMeta {
        agent_id: thread_id.clone(),
        parent_agent_id: Some(parent),
        name,
        agent_type,
        cwd: text(p, "cwd").map(str::to_owned),
        originator: text(p, "originator").map(str::to_owned),
        started_at_ms,
        thread_id,
        session_id,
    })
}

fn turn_context(ctx: &mut RolloutCtx, meta: &ThreadMeta, p: &Value, out: &mut Vec<AgentEvent>) {
    if let Some(model) = text(p, "model") {
        ctx.model = Some(model.to_string());
    }
    if let Some(cwd) = text(p, "cwd") {
        ctx.workspace = Some(cwd.to_string());
    }
    let Some(mode) = text(&p["collaboration_mode"], "mode") else { return };
    // a session starts in default mode: only a change is an event
    if mode != ctx.mode.as_deref().unwrap_or("default") {
        let turn = text(p, "turn_id").unwrap_or_default();
        let state = (mode == "plan").then_some(AgentState::Planning);
        out.push(AgentEvent { state, ..event(ctx, meta, EventKind::ModeChanged, format!("mode:{turn}:{mode}"), ctx.last_ts_ms) });
    }
    ctx.mode = Some(mode.to_string());
}

fn call_started(ctx: &mut RolloutCtx, meta: &ThreadMeta, p: &Value, input: &Value, out: &mut Vec<AgentEvent>) {
    let (Some(id), Some(name)) = (text(p, "call_id"), text(p, "name")) else { return };
    let c = classify_tool(name, input);
    ctx.open_calls.insert(id.to_string(), (name.to_string(), c.state));
    out.push(AgentEvent {
        state: Some(c.state),
        evidence: c.evidence,
        status: Some(ActivityStatus::Started),
        tool_name: Some(name.to_string()),
        target: c.target,
        ..event(ctx, meta, EventKind::ToolStarted, format!("tool:{id}:start"), ctx.last_ts_ms)
    });
}

/// The end of a call. A command's result and its output line both end it under one key, so
/// storage keeps whichever came first (the result knows whether it failed).
fn call_ended(ctx: &mut RolloutCtx, meta: &ThreadMeta, id: &str, failed: bool, ts: i64, out: &mut Vec<AgentEvent>) {
    let open = ctx.open_calls.remove(id);
    let (kind, status) = end_kind(failed);
    out.push(AgentEvent {
        state: open.as_ref().map(|o| o.1),
        tool_name: open.map(|o| o.0),
        status: Some(status),
        ..event(ctx, meta, kind, format!("tool:{id}:end"), ts)
    });
}

fn item_completed(ctx: &mut RolloutCtx, meta: &ThreadMeta, p: &Value, out: &mut Vec<AgentEvent>) {
    let item = &p["item"];
    let Some(id) = text(item, "id") else { return };
    let failed = text(item, "status") == Some("failed") || item.get("exit_code").and_then(Value::as_i64).is_some_and(|c| c != 0);
    let end = p.get("completed_at_ms").and_then(Value::as_i64).unwrap_or(ctx.last_ts_ms);
    if ctx.open_calls.contains_key(id) {
        return call_ended(ctx, meta, id, failed, end, out);
    }
    // a call made inside a code-mode cell: Codex reports it only once it is done
    if let Some((tool, c)) = nested_call(item) {
        let start = p.get("started_at_ms").and_then(Value::as_i64).unwrap_or(end);
        pair(ctx, meta, id, &tool, c, (start, end), failed, out);
    }
}

fn nested_call(item: &Value) -> Option<(String, Classified)> {
    let call = match text(item, "type")? {
        "CommandExecution" => {
            let parts = item.get("command").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str);
            let command = parts.collect::<Vec<_>>().join(" ");
            let parsed: Vec<&str> = item.get("parsed_cmd").and_then(Value::as_array).into_iter().flatten().filter_map(|c| text(c, "type")).collect();
            // Codex parses each command itself; a plain read (cat, Get-Content...) is reading
            let c = if !parsed.is_empty() && parsed.iter().all(|t| *t == "read") {
                Classified { state: AgentState::Reading, evidence: Evidence::Observed, target: (!command.is_empty()).then(|| summarize_command(&command)) }
            } else {
                classify_tool("exec_command", &json!({ "cmd": command }))
            };
            ("exec_command".to_string(), c)
        }
        "FileChange" => {
            let path = item.get("changes").and_then(Value::as_object).and_then(|m| m.keys().next().cloned());
            ("apply_patch".to_string(), classify_tool("write", &json!({ "file_path": path })))
        }
        "McpToolCall" => {
            let name = format!("mcp__{}__{}", text(item, "server").unwrap_or("?"), text(item, "tool").unwrap_or("?"));
            let c = classify_tool(&name, item.get("arguments").unwrap_or(&Value::Null));
            (name, c)
        }
        "WebSearch" => ("web_search".to_string(), classify_tool("web_search", &json!({ "query": text(item, "query") }))),
        "ImageView" => ("view_image".to_string(), classify_tool("view_image", &json!({ "path": text(item, "path") }))),
        _ => return None,
    };
    Some(call)
}

/// A call seen only when it was done: its start and its end, at the times Codex recorded.
#[allow(clippy::too_many_arguments)]
fn pair(ctx: &RolloutCtx, meta: &ThreadMeta, id: &str, tool: &str, c: Classified, (start, end): (i64, i64), failed: bool, out: &mut Vec<AgentEvent>) {
    out.push(AgentEvent {
        state: Some(c.state),
        evidence: c.evidence,
        status: Some(ActivityStatus::Started),
        tool_name: Some(tool.to_string()),
        target: c.target,
        ..event(ctx, meta, EventKind::ToolStarted, format!("tool:{id}:start"), start)
    });
    let (kind, status) = end_kind(failed);
    out.push(AgentEvent {
        state: Some(c.state),
        tool_name: Some(tool.to_string()),
        status: Some(status),
        ..event(ctx, meta, kind, format!("tool:{id}:end"), end)
    });
}

fn end_kind(failed: bool) -> (EventKind, ActivityStatus) {
    if failed { (EventKind::ToolFailed, ActivityStatus::Failed) } else { (EventKind::ToolFinished, ActivityStatus::Succeeded) }
}

fn event(ctx: &RolloutCtx, meta: &ThreadMeta, kind: EventKind, key: String, ts_ms: i64) -> AgentEvent {
    AgentEvent {
        model: ctx.model.clone(),
        workspace: ctx.workspace.clone(),
        parent_agent_id: meta.parent_agent_id.clone(),
        ..AgentEvent::new(
            Harness::Codex,
            &meta.session_id,
            &meta.agent_id,
            kind,
            ts_ms,
            EventSource::Transcript,
            format!("codex:{}:{}:{key}", meta.session_id, meta.agent_id),
        )
    }
}

fn text<'a>(v: &'a Value, key: &str) -> Option<&'a str> {
    v.get(key)?.as_str()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{EventKind, Evidence, MAIN_AGENT};

    const MAIN: &str = include_str!("../../../tests/fixtures/codex/main.jsonl");
    const SUB: &str = include_str!("../../../tests/fixtures/codex/subagent.jsonl");
    const FORKED: &str = include_str!("../../../tests/fixtures/codex/subagent_forked.jsonl");
    const SID: &str = "01a20ca1-0000-7000-8000-000000000001";
    const SUB_ID: &str = "01a20ca1-0000-7000-8000-0000000000a1";
    const FORK_ID: &str = "01a20ca1-0000-7000-8000-0000000000a2";

    #[test]
    fn forked_history_is_skipped_until_its_own_turn() {
        let mut ctx = RolloutCtx::default();
        let events: Vec<AgentEvent> = FORKED.lines().flat_map(|l| parse_line(&mut ctx, l)).collect();
        assert_eq!(ctx.meta.unwrap().agent_id, FORK_ID, "the parent's copied session_meta took over the identity");
        let keys: Vec<&str> = events.iter().map(|e| e.dedupe_key.as_str()).collect();
        assert!(events.iter().all(|e| e.agent_id == FORK_ID), "events went to another agent: {keys:?}");
        assert!(keys.iter().all(|k| !k.contains(":t1:") && !k.contains("call_1") && !k.contains("call_spawn")), "copied history leaked: {keys:?}");
        assert!(keys.contains(&key(FORK_ID, "turn:f1:start").as_str()) && keys.contains(&key(FORK_ID, "turn:f1:end").as_str()));
    }

    /// Feeds lines 1..=n (1-based) of a fixture; returns the context and the events of line n only.
    fn upto(fixture: &str, n: usize) -> (RolloutCtx, Vec<AgentEvent>) {
        let mut ctx = RolloutCtx::default();
        let mut last = Vec::new();
        for line in fixture.lines().take(n) {
            last = parse_line(&mut ctx, line);
        }
        (ctx, last)
    }

    fn all(fixture: &str) -> Vec<AgentEvent> {
        let mut ctx = RolloutCtx::default();
        fixture.lines().flat_map(|l| parse_line(&mut ctx, l)).collect()
    }

    fn key(agent: &str, rest: &str) -> String {
        format!("codex:{SID}:{agent}:{rest}")
    }

    #[test]
    fn session_meta_gives_identity_workspace_and_parent() {
        let (main, _) = upto(MAIN, 1);
        assert_eq!(
            main.meta,
            Some(ThreadMeta {
                thread_id: SID.into(),
                session_id: SID.into(),
                agent_id: MAIN_AGENT.into(),
                parent_agent_id: None,
                name: None,
                agent_type: None,
                cwd: Some(r"D:\Work\demo-app".into()),
                originator: Some("codex-tui".into()),
                started_at_ms: 1_795_514_400_000,
            })
        );
        let (sub, _) = upto(SUB, 1);
        let meta = sub.meta.unwrap();
        assert_eq!((meta.session_id.as_str(), meta.agent_id.as_str()), (SID, SUB_ID));
        assert_eq!(meta.parent_agent_id.as_deref(), Some(MAIN_AGENT));
        assert_eq!(meta.name.as_deref(), Some("explorer: Darwin"));
        assert_eq!(meta.agent_type.as_deref(), Some("explorer"));
        // a subagent spawned by another subagent hangs under that subagent
        // (Codex writes the parent both in source.subagent.thread_spawn and at the top level)
        let nested = SUB.lines().next().unwrap().replace(
            r#""parent_thread_id":"01a20ca1-0000-7000-8000-000000000001""#,
            r#""parent_thread_id":"01a20ca1-0000-7000-8000-0000000000a0""#,
        );
        let mut ctx = RolloutCtx::default();
        parse_line(&mut ctx, &nested);
        assert_eq!(ctx.meta.unwrap().parent_agent_id.as_deref(), Some("01a20ca1-0000-7000-8000-0000000000a0"));
    }

    #[test]
    fn turn_events_map_to_prompt_and_completion() {
        let turns: Vec<(EventKind, String, i64)> = all(MAIN)
            .into_iter()
            .filter(|e| matches!(e.kind, EventKind::PromptSubmitted | EventKind::TurnCompleted))
            .map(|e| (e.kind, e.dedupe_key, e.ts_ms))
            .collect();
        assert_eq!(
            turns,
            [
                (EventKind::PromptSubmitted, key("main", "turn:t1:start"), 1_795_514_401_100),
                (EventKind::TurnCompleted, key("main", "turn:t1:end"), 1_795_514_408_000),
                (EventKind::PromptSubmitted, key("main", "turn:t2:start"), 1_795_514_410_100),
                (EventKind::TurnCompleted, key("main", "turn:t2:end"), 1_795_514_431_000),
                (EventKind::PromptSubmitted, key("main", "turn:t3:start"), 1_795_514_440_100),
                // Esc: the aborted turn is over too
                (EventKind::TurnCompleted, key("main", "turn:t3:end"), 1_795_514_441_000),
            ]
        );
        let (ctx, _) = upto(MAIN, 3);
        assert_eq!(ctx.model.as_deref(), Some("gpt-5.5-codex"));
    }

    #[test]
    fn function_call_then_output_pairs_by_call_id() {
        let (_, start) = upto(MAIN, 5);
        assert_eq!(start.len(), 1);
        let e = &start[0];
        assert_eq!((e.kind, e.state, e.evidence), (EventKind::ToolStarted, Some(AgentState::Testing), Evidence::Observed));
        assert_eq!((e.tool_name.as_deref(), e.target.as_deref()), (Some("exec_command"), Some("cargo test -p core")));
        assert_eq!(e.dedupe_key, key("main", "tool:call_1:start"));
        assert_eq!(e.workspace.as_deref(), Some(r"D:\Work\demo-app"));
        assert_eq!(e.model.as_deref(), Some("gpt-5.5-codex"));
        let (_, plan) = upto(MAIN, 17);
        assert_eq!((plan[0].kind, plan[0].state), (EventKind::ToolStarted, Some(AgentState::Planning)));
        let (_, done) = upto(MAIN, 18);
        assert_eq!((done[0].kind, done[0].dedupe_key.clone()), (EventKind::ToolFinished, key("main", "tool:call_3:end")));
        assert_eq!(done[0].tool_name.as_deref(), Some("update_plan"));
        let (_, ask) = upto(MAIN, 19);
        assert_eq!(ask[0].state, Some(AgentState::Waiting), "request_user_input waits for the user");
    }

    #[test]
    fn command_item_failure_marks_tool_failed() {
        let (_, failed) = upto(MAIN, 6);
        assert_eq!(failed.len(), 1);
        assert_eq!((failed[0].kind, failed[0].state), (EventKind::ToolFailed, Some(AgentState::Testing)));
        assert_eq!(failed[0].dedupe_key, key("main", "tool:call_1:end"));
        // the output line ends the same call under the same key, so storage keeps the failure
        let (_, output) = upto(MAIN, 7);
        assert_eq!(output.iter().map(|e| e.dedupe_key.clone()).collect::<Vec<_>>(), [key("main", "tool:call_1:end")]);
    }

    #[test]
    fn code_mode_cell_is_processing_and_nested_items_are_pairs() {
        let (_, cell) = upto(MAIN, 8);
        assert_eq!((cell[0].state, cell[0].target.as_deref(), cell[0].tool_name.as_deref()), (Some(AgentState::Processing), None, Some("exec")));
        type Seen = (EventKind, Option<AgentState>, Option<String>, String, i64);
        let pair = |n: usize| -> Vec<Seen> {
            upto(MAIN, n).1.into_iter().map(|e| (e.kind, e.state, e.target, e.dedupe_key, e.ts_ms)).collect()
        };
        assert_eq!(
            pair(9),
            [
                (EventKind::ToolStarted, Some(AgentState::Reading), Some("cat src/login.rs".into()), key("main", "tool:cmd_9:start"), 1_795_514_405_100),
                (EventKind::ToolFinished, Some(AgentState::Reading), None, key("main", "tool:cmd_9:end"), 1_795_514_405_500),
            ]
        );
        assert_eq!(
            pair(10),
            [
                (EventKind::ToolStarted, Some(AgentState::Coding), Some(r"D:\Work\demo-app\src\login.rs".into()), key("main", "tool:fc_1:start"), 1_795_514_406_000),
                (EventKind::ToolFinished, Some(AgentState::Coding), None, key("main", "tool:fc_1:end"), 1_795_514_406_100),
            ]
        );
        let mcp = pair(11);
        assert_eq!((mcp[0].1, mcp[0].2.as_deref()), (Some(AgentState::Researching), Some("tauri tray")));
        let web = pair(12);
        assert_eq!((web[0].1, web[0].2.as_deref(), web[0].3.as_str()), (Some(AgentState::Researching), Some("tauri tray icon"), key("main", "tool:ws_1:start").as_str()));
        assert_eq!(web[1].0, EventKind::ToolFinished);
        let (_, end) = upto(MAIN, 13);
        assert_eq!((end[0].kind, end[0].dedupe_key.clone()), (EventKind::ToolFinished, key("main", "tool:call_2:end")));
    }

    #[test]
    fn plan_mode_from_turn_context() {
        let (_, first) = upto(MAIN, 2);
        assert!(first.is_empty(), "the first turn in default mode is no change");
        let (_, plan) = upto(MAIN, 15);
        assert_eq!((plan[0].kind, plan[0].state), (EventKind::ModeChanged, Some(AgentState::Planning)));
        assert_eq!(plan[0].dedupe_key, key("main", "mode:t2:plan"));
        let (_, back) = upto(MAIN, 24);
        assert_eq!((back[0].kind, back[0].state, back[0].dedupe_key.clone()), (EventKind::ModeChanged, None, key("main", "mode:t3:default")));
    }

    #[test]
    fn unknown_and_malformed_lines_are_ignored() {
        assert!(upto(MAIN, 4).1.is_empty(), "a user message carries no event (task_started is the turn start)");
        assert!(upto(MAIN, 22).1.is_empty());
        let (ctx, bad) = upto(MAIN, 23);
        assert!(bad.is_empty());
        assert_eq!(ctx.malformed, 1);
        // no identity yet: a line before session_meta gives nothing
        let mut ctx = RolloutCtx::default();
        assert!(parse_line(&mut ctx, MAIN.lines().nth(4).unwrap()).is_empty());
    }

    #[test]
    fn no_prompt_or_code_text_is_kept() {
        let text = serde_json::to_string(&[all(MAIN), all(SUB)].concat()).unwrap();
        for marker in ["PROMPT_MARKER", "CODE_MARKER", "OUTPUT_MARKER", "REPLY_MARKER", "INSTRUCTIONS_MARKER"] {
            assert!(!text.contains(marker), "{marker} leaked into the events");
        }
    }

    /// Hand-run: parses every local rollout and prints the events per kind (checks the parser
    /// against real files after Codex updates). Read-only.
    #[test]
    #[ignore]
    fn parses_every_local_rollout_without_panic() {
        let home = std::path::PathBuf::from(std::env::var_os("USERPROFILE").expect("USERPROFILE"));
        let mut files = Vec::new();
        let mut dirs = vec![home.join(".codex").join("sessions")];
        while let Some(dir) = dirs.pop() {
            for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
                let path = entry.path();
                if path.is_dir() {
                    dirs.push(path);
                } else if path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("rollout-") && n.ends_with(".jsonl")) {
                    files.push(path);
                }
            }
        }
        let mut kinds: std::collections::BTreeMap<String, usize> = Default::default();
        let (mut malformed, mut lines) = (0, 0);
        for file in &files {
            let text = std::fs::read_to_string(file).unwrap_or_default();
            let mut ctx = RolloutCtx::default();
            for line in text.lines() {
                lines += 1;
                for e in parse_line(&mut ctx, line) {
                    *kinds.entry(format!("{:?}", e.kind)).or_default() += 1;
                }
            }
            malformed += ctx.malformed;
        }
        println!("{} rollouts, {lines} lines, {malformed} malformed\n{kinds:#?}", files.len());
    }
}
