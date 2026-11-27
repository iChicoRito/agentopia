//! Claude Code transcript lines (`projects/<slug>/<session>.jsonl`, `subagents/agent-<id>.jsonl`)
//! into unified events. Keeps metadata only: never prompt text, file contents or tool output.

use std::collections::HashMap;

use serde_json::Value;

use crate::events::classify::classify_tool;
use crate::events::time::parse_rfc3339_ms;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Harness, MAIN_AGENT};

/// Parse state for one transcript file (one agent).
#[derive(Debug, Default)]
pub struct TranscriptCtx {
    pub session_id: String,
    /// "main", or the subagent's id.
    pub agent_id: String,
    pub parent_agent_id: Option<String>,
    pub workspace: Option<String>,
    pub model: Option<String>,
    /// Time of the newest timestamped line; meta lines without a timestamp reuse it.
    pub last_ts_ms: i64,
    /// uuid of the newest line that had one; keys uuid-less meta lines.
    pub last_uuid: String,
    /// tool_use id -> (tool name, classified state), until its result arrives.
    pub pending_tools: HashMap<String, (String, AgentState)>,
    /// Agent/Task tool_use id -> (subagent type, description), until its result names the child.
    pub agent_inputs: HashMap<String, (Option<String>, Option<String>)>,
    /// Subagents this agent launched (drained by the adapter).
    pub launches: Vec<ChildLaunch>,
    /// Claude rewrites mode and title lines on every prompt; only changes become events.
    pub last_mode: Option<String>,
    pub last_title: Option<String>,
    pub malformed: u32,
}

/// A subagent launched by the agent whose transcript this is.
#[derive(Debug, Clone, PartialEq)]
pub struct ChildLaunch {
    pub agent_id: String,
    pub agent_type: Option<String>,
    pub description: Option<String>,
}

impl TranscriptCtx {
    pub fn new(session_id: &str, agent_id: &str, parent_agent_id: Option<&str>) -> Self {
        TranscriptCtx {
            session_id: session_id.to_string(),
            agent_id: agent_id.to_string(),
            parent_agent_id: parent_agent_id.map(str::to_owned),
            ..Default::default()
        }
    }
}

/// Time of the first timestamped line. Meta lines (permission-mode, ai-title) carry no time, so a
/// read that starts with one needs it.
pub fn first_timestamp(lines: &[String]) -> Option<i64> {
    lines.iter().find_map(|l| {
        let v: Value = serde_json::from_str(l.trim()).ok()?;
        v.get("timestamp").and_then(Value::as_str).and_then(parse_rfc3339_ms)
    })
}

pub fn parse_line(ctx: &mut TranscriptCtx, line: &str) -> Vec<AgentEvent> {
    let line = line.trim();
    if line.is_empty() {
        return Vec::new();
    }
    let Ok(v) = serde_json::from_str::<Value>(line) else {
        ctx.malformed += 1;
        return Vec::new();
    };
    if let Some(ts) = v.get("timestamp").and_then(Value::as_str).and_then(parse_rfc3339_ms) {
        ctx.last_ts_ms = ts;
    }
    if let Some(cwd) = v.get("cwd").and_then(Value::as_str) {
        ctx.workspace = Some(cwd.to_string());
    }
    let uuid = v.get("uuid").and_then(Value::as_str).map(str::to_owned);
    let mut out = Vec::new();
    // Old Claude versions wrote subagent turns into the main file without saying which subagent.
    let foreign_sidechain = ctx.agent_id == MAIN_AGENT && v.get("isSidechain").and_then(Value::as_bool) == Some(true);
    if !foreign_sidechain {
        match v.get("type").and_then(Value::as_str).unwrap_or_default() {
            "user" => user_line(ctx, &v, uuid.as_deref(), &mut out),
            "assistant" => assistant_line(ctx, &v, uuid.as_deref(), &mut out),
            "permission-mode" => {
                let mode = v.get("permissionMode").and_then(Value::as_str).unwrap_or_default();
                if ctx.last_mode.as_deref() != Some(mode) {
                    ctx.last_mode = Some(mode.to_string());
                    let key = format!("{}:mode:{}:{mode}", prefix(ctx), ctx.last_uuid);
                    let state = (mode == "plan").then_some(AgentState::Planning);
                    out.push(AgentEvent { state, ..event(ctx, EventKind::ModeChanged, key) });
                }
            }
            "ai-title" => {
                let title = v.get("aiTitle").and_then(Value::as_str).map(str::trim).filter(|t| !t.is_empty());
                if let Some(title) = title.filter(|t| ctx.last_title.as_deref() != Some(*t)) {
                    ctx.last_title = Some(title.to_string());
                    let key = format!("{}:title:{}", prefix(ctx), ctx.last_uuid);
                    out.push(AgentEvent { agent_name: Some(title.to_string()), ..event(ctx, EventKind::AgentRenamed, key) });
                }
            }
            _ => {}
        }
    }
    if let Some(uuid) = uuid {
        ctx.last_uuid = uuid;
    }
    out
}

fn user_line(ctx: &mut TranscriptCtx, v: &Value, uuid: Option<&str>, out: &mut Vec<AgentEvent>) {
    // injected context and compaction summaries are not the user asking for anything
    let flag = |k: &str| v.get(k).and_then(Value::as_bool) == Some(true);
    if flag("isMeta") || flag("isCompactSummary") {
        return;
    }
    let entry = uuid.unwrap_or(&ctx.last_uuid).to_string();
    let prompt_key = format!("{}:entry:{entry}", prefix(ctx));
    let text_event = |ctx: &TranscriptCtx, text: &str| -> Option<AgentEvent> {
        if is_interrupt(text) {
            Some(event(ctx, EventKind::TurnCompleted, format!("{}:entry:{entry}:turn-end", prefix(ctx))))
        } else if is_prompt(text) {
            Some(event(ctx, EventKind::PromptSubmitted, prompt_key.clone()))
        } else {
            None
        }
    };
    match &v["message"]["content"] {
        Value::String(text) => out.extend(text_event(ctx, text)),
        Value::Array(blocks) => {
            let mut prompted = false;
            for block in blocks {
                match block.get("type").and_then(Value::as_str) {
                    Some("tool_result") => {
                        let Some(id) = block.get("tool_use_id").and_then(Value::as_str) else { continue };
                        let pending = ctx.pending_tools.remove(id);
                        if let Some((agent_type, description)) = ctx.agent_inputs.remove(id) {
                            let child = v.get("toolUseResult").and_then(|r| r.get("agentId")).and_then(Value::as_str);
                            if let Some(agent_id) = child {
                                ctx.launches.push(ChildLaunch { agent_id: agent_id.to_string(), agent_type, description });
                            }
                        }
                        let failed = block.get("is_error").and_then(Value::as_bool) == Some(true);
                        let (kind, status) = if failed {
                            (EventKind::ToolFailed, ActivityStatus::Failed)
                        } else {
                            (EventKind::ToolFinished, ActivityStatus::Succeeded)
                        };
                        let key = format!("{}:tool:{id}:end", prefix(ctx));
                        out.push(AgentEvent {
                            state: pending.as_ref().map(|p| p.1),
                            tool_name: pending.map(|p| p.0),
                            status: Some(status),
                            ..event(ctx, kind, key)
                        });
                    }
                    Some("text") if !prompted => {
                        if let Some(ev) = block.get("text").and_then(Value::as_str).and_then(|t| text_event(ctx, t)) {
                            prompted = true;
                            out.push(ev);
                        }
                    }
                    _ => {}
                }
            }
        }
        _ => {}
    }
}

fn assistant_line(ctx: &mut TranscriptCtx, v: &Value, uuid: Option<&str>, out: &mut Vec<AgentEvent>) {
    let msg = &v["message"];
    if let Some(model) = msg.get("model").and_then(Value::as_str).filter(|m| !m.is_empty() && !m.starts_with('<')) {
        ctx.model = Some(model.to_string());
    }
    for block in msg.get("content").and_then(Value::as_array).into_iter().flatten() {
        if block.get("type").and_then(Value::as_str) != Some("tool_use") {
            continue;
        }
        let (Some(id), Some(name)) = (block.get("id").and_then(Value::as_str), block.get("name").and_then(Value::as_str))
        else {
            continue;
        };
        let input = block.get("input").unwrap_or(&Value::Null);
        let c = classify_tool(name, input);
        ctx.pending_tools.insert(id.to_string(), (name.to_string(), c.state));
        if matches!(name, "Agent" | "Task") {
            let text = |k: &str| input.get(k).and_then(Value::as_str).map(str::to_owned);
            ctx.agent_inputs.insert(id.to_string(), (text("subagent_type"), text("description")));
        }
        let key = format!("{}:tool:{id}:start", prefix(ctx));
        out.push(AgentEvent {
            state: Some(c.state),
            evidence: c.evidence,
            status: Some(ActivityStatus::Started),
            tool_name: Some(name.to_string()),
            target: c.target,
            ..event(ctx, EventKind::ToolStarted, key)
        });
    }
    if matches!(msg.get("stop_reason").and_then(Value::as_str), Some("end_turn" | "stop_sequence")) {
        let key = format!("{}:entry:{}:turn-end", prefix(ctx), uuid.unwrap_or(&ctx.last_uuid));
        out.push(event(ctx, EventKind::TurnCompleted, key));
    }
}

/// Claude writes this as a user line when the user stops a turn (Esc) or rejects a tool: the turn is over.
fn is_interrupt(text: &str) -> bool {
    text.trim_start().starts_with("[Request interrupted by user")
}

/// A real prompt: typed text (no leading tag) or a background-task notification that wakes the agent.
/// Local slash commands (`<command-name>`, `<local-command-stdout>`) start no model turn.
fn is_prompt(text: &str) -> bool {
    let t = text.trim_start();
    !t.is_empty() && (!t.starts_with('<') || t.starts_with("<task-notification>"))
}

fn prefix(ctx: &TranscriptCtx) -> String {
    format!("claude:{}:{}", ctx.session_id, ctx.agent_id)
}

fn event(ctx: &TranscriptCtx, kind: EventKind, dedupe_key: String) -> AgentEvent {
    AgentEvent {
        model: ctx.model.clone(),
        workspace: ctx.workspace.clone(),
        parent_agent_id: ctx.parent_agent_id.clone(),
        ..AgentEvent::new(
            Harness::ClaudeCode,
            &ctx.session_id,
            &ctx.agent_id,
            kind,
            ctx.last_ts_ms,
            EventSource::Transcript,
            dedupe_key,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::Evidence;

    const SID: &str = "11111111-2222-3333-4444-555555555555";
    const MAIN: &str = include_str!("../../../tests/fixtures/claude/main.jsonl");
    const SUB: &str = include_str!("../../../tests/fixtures/claude/subagent.jsonl");

    fn main_ctx() -> TranscriptCtx {
        TranscriptCtx::new(SID, MAIN_AGENT, None)
    }

    /// Feeds lines 1..=n (1-based) of the main fixture, returning only the events of line n.
    fn line_events(n: usize) -> (TranscriptCtx, Vec<AgentEvent>) {
        let mut ctx = main_ctx();
        let mut last = Vec::new();
        for line in MAIN.lines().take(n) {
            last = parse_line(&mut ctx, line);
        }
        (ctx, last)
    }

    #[test]
    fn user_prompt_emits_prompt_submitted_without_text() {
        let (_, evs) = line_events(2);
        assert_eq!(evs.len(), 1);
        let ev = &evs[0];
        assert_eq!(ev.kind, EventKind::PromptSubmitted);
        assert_eq!(ev.dedupe_key, format!("claude:{SID}:main:entry:u1"));
        assert_eq!(ev.ts_ms, crate::events::time::parse_rfc3339_ms("2026-11-24T10:00:00.000Z").unwrap());
        assert_eq!(ev.workspace.as_deref(), Some(r"D:\Work\demo-app"));
        let json = serde_json::to_string(ev).unwrap();
        assert!(!json.contains("login page"), "prompt text must not be kept: {json}");
    }

    #[test]
    fn tool_use_then_result_pairs_by_id() {
        let (_, started) = line_events(5);
        assert_eq!(started.len(), 1);
        let s = &started[0];
        assert_eq!((s.kind, s.state, s.evidence), (EventKind::ToolStarted, Some(AgentState::Reading), Evidence::Observed));
        assert_eq!(s.tool_name.as_deref(), Some("Read"));
        assert_eq!(s.target.as_deref(), Some(r"D:\Work\demo-app\src\App.tsx"));
        assert_eq!(s.status, Some(ActivityStatus::Started));
        assert_eq!(s.model.as_deref(), Some("claude-opus-5-5"));
        assert_eq!(s.dedupe_key, format!("claude:{SID}:main:tool:toolu_read1:start"));

        let (ctx, finished) = line_events(6);
        assert_eq!(finished.len(), 1);
        let f = &finished[0];
        assert_eq!((f.kind, f.tool_name.as_deref()), (EventKind::ToolFinished, Some("Read")));
        assert_eq!(f.status, Some(ActivityStatus::Succeeded));
        assert_eq!(f.dedupe_key, format!("claude:{SID}:main:tool:toolu_read1:end"));
        assert!(ctx.pending_tools.is_empty());
        let json = serde_json::to_string(f).unwrap();
        assert!(!json.contains("export default"), "tool output must not be kept: {json}");
    }

    #[test]
    fn error_result_emits_tool_failed() {
        let (_, evs) = line_events(8);
        assert_eq!(evs.len(), 1);
        let ev = &evs[0];
        assert_eq!((ev.kind, ev.state, ev.status), (EventKind::ToolFailed, Some(AgentState::Coding), Some(ActivityStatus::Failed)));
        assert_eq!(ev.tool_name.as_deref(), Some("Edit"));
    }

    #[test]
    fn agent_launch_is_recorded_with_type_and_description() {
        let (ctx, evs) = line_events(9);
        assert_eq!(evs[0].state, Some(AgentState::Delegating));
        assert_eq!(evs[0].target.as_deref(), Some("find auth helpers"));
        assert!(ctx.launches.is_empty(), "the child id is only known from the tool result");
        let (ctx, _) = line_events(10);
        assert_eq!(
            ctx.launches,
            vec![ChildLaunch {
                agent_id: "a0sub1".into(),
                agent_type: Some("Explore".into()),
                description: Some("find auth helpers".into()),
            }]
        );
    }

    #[test]
    fn plan_mode_entry_emits_planning() {
        let (_, first) = line_events(1);
        assert_eq!(first.len(), 1);
        assert_eq!((first[0].kind, first[0].state), (EventKind::ModeChanged, None));
        let (ctx, evs) = line_events(11);
        assert_eq!(evs.len(), 1);
        assert_eq!((evs[0].kind, evs[0].state), (EventKind::ModeChanged, Some(AgentState::Planning)));
        assert_eq!(evs[0].ts_ms, ctx.last_ts_ms, "untimestamped line reuses the last time");
        assert_eq!(evs[0].dedupe_key, format!("claude:{SID}:main:mode:u5:plan"));
    }

    #[test]
    fn ai_title_renames_agent() {
        let (_, evs) = line_events(12);
        assert_eq!(evs.len(), 1);
        assert_eq!(evs[0].kind, EventKind::AgentRenamed);
        assert_eq!(evs[0].agent_name.as_deref(), Some("Add login page"));
    }

    #[test]
    fn unknown_and_malformed_lines_are_ignored() {
        let mut ctx = main_ctx();
        let all: Vec<Vec<AgentEvent>> = MAIN.lines().map(|l| parse_line(&mut ctx, l)).collect();
        for n in [3, 4, 13, 14, 15, 16] {
            assert!(all[n - 1].is_empty(), "line {n} should be ignored, got {:?}", all[n - 1]);
        }
        assert_eq!(ctx.malformed, 1);
    }

    #[test]
    fn interrupt_marker_ends_the_turn() {
        let mut ctx = main_ctx();
        let block = r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user]"}]},"uuid":"u9","timestamp":"2026-11-24T10:00:50Z"}"#;
        let plain = r#"{"type":"user","message":{"role":"user","content":"[Request interrupted by user for tool use]"},"uuid":"u10","timestamp":"2026-11-24T10:00:51Z"}"#;
        let a: Vec<(EventKind, String)> = parse_line(&mut ctx, block).into_iter().map(|e| (e.kind, e.dedupe_key)).collect();
        let b: Vec<EventKind> = parse_line(&mut ctx, plain).into_iter().map(|e| e.kind).collect();
        assert_eq!(a, vec![(EventKind::TurnCompleted, format!("claude:{SID}:main:entry:u9:turn-end"))]);
        assert_eq!(b, vec![EventKind::TurnCompleted]);
    }

    #[test]
    fn compact_summary_is_not_a_prompt() {
        let mut ctx = main_ctx();
        let line = r#"{"type":"user","isCompactSummary":true,"message":{"role":"user","content":"This session is being continued from a previous conversation."},"uuid":"u20","timestamp":"2026-11-24T10:00:52Z"}"#;
        assert!(parse_line(&mut ctx, line).is_empty());
    }

    #[test]
    fn repeated_title_and_mode_lines_emit_once() {
        let mut ctx = main_ctx();
        let lines = [
            r#"{"type":"permission-mode","permissionMode":"plan","sessionId":"S"}"#,
            r#"{"type":"ai-title","aiTitle":"Same title","sessionId":"S"}"#,
            r#"{"type":"user","message":{"content":"next prompt"},"uuid":"u9","timestamp":"2026-11-24T11:00:00Z"}"#,
            r#"{"type":"permission-mode","permissionMode":"plan","sessionId":"S"}"#,
            r#"{"type":"ai-title","aiTitle":"Same title","sessionId":"S"}"#,
            r#"{"type":"permission-mode","permissionMode":"default","sessionId":"S"}"#,
            r#"{"type":"ai-title","aiTitle":"New title","sessionId":"S"}"#,
        ];
        let kinds: Vec<EventKind> = lines.iter().flat_map(|l| parse_line(&mut ctx, l)).map(|e| e.kind).collect();
        use EventKind::*;
        assert_eq!(kinds, vec![ModeChanged, AgentRenamed, PromptSubmitted, ModeChanged, AgentRenamed]);
    }

    #[test]
    fn task_notification_counts_as_prompt_and_end_turn_completes() {
        let (_, notify) = line_events(17);
        assert_eq!(notify.len(), 1);
        assert_eq!(notify[0].kind, EventKind::PromptSubmitted);
        let (_, end) = line_events(18);
        assert_eq!(end.len(), 1);
        assert_eq!(end[0].kind, EventKind::TurnCompleted);
        assert_eq!(end[0].dedupe_key, format!("claude:{SID}:main:entry:a6:turn-end"));
    }

    #[test]
    fn subagent_lines_carry_agent_and_parent_ids() {
        let mut ctx = TranscriptCtx::new(SID, "a0sub1", Some(MAIN_AGENT));
        let evs: Vec<AgentEvent> = SUB.lines().flat_map(|l| parse_line(&mut ctx, l)).collect();
        let kinds: Vec<EventKind> = evs.iter().map(|e| e.kind).collect();
        assert_eq!(
            kinds,
            vec![EventKind::PromptSubmitted, EventKind::ToolStarted, EventKind::ToolFinished, EventKind::ToolStarted]
        );
        assert!(evs.iter().all(|e| e.agent_id == "a0sub1" && e.parent_agent_id.as_deref() == Some(MAIN_AGENT)));
        assert_eq!(evs[1].state, Some(AgentState::Reading), "Grep: searching files is reading (prompt-02)");
        assert_eq!(evs[3].model.as_deref(), Some("claude-sonnet-5-5"));
    }

    /// Run by hand: `cargo test parses_every_local_transcript -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn parses_every_local_transcript_without_panic() {
        let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).expect("home dir");
        let root = std::path::Path::new(&home).join(".claude").join("projects");
        let mut counts: HashMap<String, usize> = HashMap::new();
        let (mut files, mut lines, mut malformed) = (0, 0, 0);
        let mut stack = vec![root];
        while let Some(dir) = stack.pop() {
            let Ok(entries) = std::fs::read_dir(&dir) else { continue };
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    stack.push(path);
                } else if path.extension().is_some_and(|e| e == "jsonl") {
                    files += 1;
                    let text = std::fs::read_to_string(&path).unwrap_or_default();
                    let mut ctx = main_ctx();
                    for line in text.lines() {
                        lines += 1;
                        for ev in parse_line(&mut ctx, line) {
                            *counts.entry(format!("{:?}", ev.kind)).or_default() += 1;
                        }
                    }
                    malformed += ctx.malformed;
                }
            }
        }
        println!("files={files} lines={lines} malformed={malformed} events={counts:?}");
    }
}
