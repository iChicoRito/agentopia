//! Gemini CLI adapter, built from Gemini CLI's source (`chatRecordingService.ts`,
//! `chatRecordingTypes.ts`) and synthetic fixtures; it has not been run against a live Gemini CLI.
//!
//! Gemini CLI appends each session to `~/.gemini/tmp/<project hash>/chats/session-<time>-<id8>.jsonl`;
//! a subagent's file is `chats/<parent session id>/<its session id>.jsonl`. The first line is a
//! header (`sessionId, projectHash, startTime, kind`); then whole messages
//! (`{id, timestamp, type: user|gemini|info|…, content, toolCalls?, model?}`). A message that changes
//! (a tool call's status) is appended again with the same id; `$set`, `$patch` and `$rewindTo`
//! lines are bookkeeping and ignored. There is no live registry: a session is live while its file
//! is written (inferred) and ends when the last Gemini CLI process exits or after 10 quiet minutes.

#[cfg(test)]
mod tests;

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};

use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{HarnessAdapter, SourceCtx, quiet_for_ms};
use crate::events::classify::classify_tool;
use crate::events::time::parse_rfc3339_ms;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::ProcessDiff;

/// A header line is short; a longer first line is not a Gemini CLI chat file.
const MAX_HEADER_BYTES: u64 = 64 * 1024;

/// Who one chat file belongs to.
#[derive(Debug, Clone)]
struct FileCtx {
    session_id: String,
    agent_id: String,
    parent_agent_id: Option<String>,
    model: Option<String>,
    workspace: Option<String>,
}

#[derive(Debug, Default)]
struct Session {
    live: bool,
    /// Set by an exit: lines written before it never bring the session back.
    ended_at_ms: Option<i64>,
    last_activity_ms: i64,
    /// A subagent whose answer ended its task: only a new prompt brings it back.
    finished: bool,
}

pub struct GeminiAdapter {
    /// `~/.gemini/tmp`, watched when it exists.
    root: PathBuf,
    started: bool,
    files: HashMap<PathBuf, FileCtx>,
    /// Sessions and subagents, by (session id, agent id).
    agents: HashMap<(String, String), Session>,
    /// Gemini CLI processes running now.
    procs: usize,
    /// When every chat file was last walked (the rescan fallback for missed watcher events).
    last_full_scan_ms: i64,
}

impl GeminiAdapter {
    pub fn new(home: &Path) -> Self {
        GeminiAdapter {
            root: home.join(".gemini").join("tmp"),
            started: false,
            files: HashMap::new(),
            agents: HashMap::new(),
            procs: 0,
            last_full_scan_ms: 0,
        }
    }

    fn chat_files(&self) -> Vec<PathBuf> {
        let mut files = Vec::new();
        let mut dirs = vec![self.root.clone()];
        while let Some(dir) = dirs.pop() {
            for path in std::fs::read_dir(&dir).into_iter().flatten().flatten().map(|e| e.path()) {
                if path.is_dir() {
                    dirs.push(path);
                } else if is_chat_file(&path) {
                    files.push(path);
                }
            }
        }
        // main files first (their names start with "session-"), so a subagent's session is known
        files.sort_by_key(|p| !p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("session-")));
        files
    }

    fn chat_file(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if !self.started && (self.procs == 0 || quiet_for_ms(path) > QUIET_END_MS) {
            // history: never parsed
            let _ = ctx.tailer.skip_to_end(path);
            return;
        }
        if !self.files.contains_key(path) {
            let Some(fctx) = identity(path) else { return };
            self.files.insert(path.to_path_buf(), fctx);
        }
        let lines = ctx.tailer.read_new_lines(path).unwrap_or_default();
        let fctx = self.files.get_mut(path).expect("inserted above");
        let events: Vec<AgentEvent> = lines.iter().flat_map(|l| parse_line(fctx, l)).collect();
        if events.is_empty() {
            return;
        }
        let fctx = fctx.clone();
        let a = self.agents.entry((fctx.session_id.clone(), fctx.agent_id.clone())).or_default();
        if a.ended_at_ms.is_some_and(|end| !events.iter().any(|e| e.ts_ms > end)) {
            return;
        }
        a.last_activity_ms = ctx.now_ms;
        let new_turn = events.iter().any(|e| e.kind == EventKind::PromptSubmitted);
        if a.finished && !new_turn {
            // Gemini CLI appends a finished message again (tokens, thoughts): no new task
            return;
        }
        a.finished = false;
        if !a.live {
            a.live = true;
            a.ended_at_ms = None;
            let child = fctx.agent_id != MAIN_AGENT;
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                agent_name: Some(if child { "Gemini subagent" } else { "Gemini CLI" }.to_string()),
                ..event(&fctx, if child { EventKind::SubagentStarted } else { EventKind::SessionStarted }, format!("started:{}", ctx.now_ms), events[0].ts_ms)
            });
        }
        let done = events.iter().rev().find(|e| matches!(e.kind, EventKind::PromptSubmitted | EventKind::TurnCompleted));
        let done = done.filter(|e| e.kind == EventKind::TurnCompleted).map(|e| e.ts_ms);
        out.extend(events);
        if let Some(ts) = done.filter(|_| fctx.agent_id != MAIN_AGENT) {
            // a subagent's final answer ends its task (inferred); a new prompt brings it back
            a.live = false;
            a.finished = true;
            out.push(AgentEvent { evidence: Evidence::Inferred, ..event(&fctx, EventKind::SubagentFinished, format!("finished:{ts}"), ts) });
        }
    }

    /// Ends the sessions (and their subagents) chosen by `pick`.
    fn end(&mut self, pick: impl Fn(&Session) -> bool, source: EventSource, blocks_older: bool, now_ms: i64, out: &mut Vec<AgentEvent>) {
        let ended: Vec<String> =
            self.agents.iter().filter(|((_, aid), s)| aid == MAIN_AGENT && s.live && pick(s)).map(|((sid, _), _)| sid.clone()).collect();
        for sid in ended {
            for ((owner, aid), s) in self.agents.iter_mut().filter(|((owner, _), _)| *owner == sid) {
                s.live = false;
                s.ended_at_ms = blocks_older.then_some(now_ms);
                if aid == MAIN_AGENT {
                    let key = format!("gemini_cli:{owner}:main:ended:{now_ms}");
                    out.push(AgentEvent {
                        evidence: Evidence::Inferred,
                        ..AgentEvent::new(Harness::GeminiCli, owner, MAIN_AGENT, EventKind::SessionEnded, now_ms, source, key)
                    });
                }
            }
        }
    }
}

fn is_chat_file(path: &Path) -> bool {
    path.extension().is_some_and(|e| e == "jsonl") && path.components().any(|c| c.as_os_str() == "chats")
}

/// The file's session from its header line; a subagent's parent session is its folder's name.
fn identity(path: &Path) -> Option<FileCtx> {
    let mut first = String::new();
    BufReader::new(std::fs::File::open(path).ok()?).take(MAX_HEADER_BYTES).read_line(&mut first).ok()?;
    let header: Value = serde_json::from_str(first.trim()).ok()?;
    let own = header.get("sessionId")?.as_str()?.to_string();
    let workspace = header.pointer("/directories/0").and_then(Value::as_str).map(str::to_owned);
    let folder = path.parent()?.file_name()?.to_str()?;
    if header.get("kind").and_then(Value::as_str) == Some("subagent") && folder != "chats" {
        return Some(FileCtx { session_id: folder.to_string(), agent_id: own, parent_agent_id: Some(MAIN_AGENT.to_string()), model: None, workspace });
    }
    Some(FileCtx { session_id: own, agent_id: MAIN_AGENT.to_string(), parent_agent_id: None, model: None, workspace })
}

fn event(f: &FileCtx, kind: EventKind, key: String, ts_ms: i64) -> AgentEvent {
    AgentEvent {
        model: f.model.clone(),
        workspace: f.workspace.clone(),
        parent_agent_id: f.parent_agent_id.clone(),
        ..AgentEvent::new(
            Harness::GeminiCli,
            &f.session_id,
            &f.agent_id,
            kind,
            ts_ms,
            EventSource::Transcript,
            format!("gemini_cli:{}:{}:{key}", f.session_id, f.agent_id),
        )
    }
}

/// Events of one line. No prompt, reply, argument or result text is kept: only tool names and
/// the classifier's redacted target.
fn parse_line(f: &mut FileCtx, line: &str) -> Vec<AgentEvent> {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Vec::new() };
    let (Some(id), Some(kind)) = (v.get("id").and_then(Value::as_str), v.get("type").and_then(Value::as_str)) else {
        return Vec::new();
    };
    let Some(ts) = v.get("timestamp").and_then(Value::as_str).and_then(parse_rfc3339_ms) else { return Vec::new() };
    let mut out = Vec::new();
    match kind {
        "user" => out.push(event(f, EventKind::PromptSubmitted, format!("msg:{id}:prompt"), ts)),
        "gemini" => {
            if let Some(model) = v.get("model").and_then(Value::as_str) {
                f.model = Some(model.to_string());
            }
            let calls: Vec<&Value> = v.get("toolCalls").and_then(Value::as_array).into_iter().flatten().collect();
            for call in &calls {
                tool_events(f, call, ts, &mut out);
            }
            // content is a part list, or a plain string in older recordings
            let has_text = match v.get("content") {
                Some(Value::Array(parts)) => !parts.is_empty(),
                Some(Value::String(text)) => !text.trim().is_empty(),
                _ => false,
            };
            if calls.is_empty() && has_text {
                // a reply with no tool call is the turn's answer (Gemini CLI writes no turn-end record)
                out.push(AgentEvent { evidence: Evidence::Inferred, ..event(f, EventKind::TurnCompleted, format!("msg:{id}:end"), ts) });
            }
        }
        _ => {}
    }
    out
}

fn tool_events(f: &FileCtx, call: &Value, msg_ts: i64, out: &mut Vec<AgentEvent>) {
    let (Some(id), Some(name)) = (call.get("id").and_then(Value::as_str), call.get("name").and_then(Value::as_str)) else { return };
    let c = classify_tool(name, call.get("args").unwrap_or(&Value::Null));
    let ts = call.get("timestamp").and_then(Value::as_str).and_then(parse_rfc3339_ms).unwrap_or(msg_ts);
    out.push(AgentEvent {
        state: Some(c.state),
        evidence: c.evidence,
        status: Some(ActivityStatus::Started),
        tool_name: Some(name.to_string()),
        target: c.target,
        ..event(f, EventKind::ToolStarted, format!("tool:{id}:start"), ts)
    });
    let (kind, status) = match call.get("status").and_then(Value::as_str) {
        Some("awaiting_approval") => {
            out.push(AgentEvent { tool_name: Some(name.to_string()), ..event(f, EventKind::PermissionRequested, format!("permission:{id}"), ts) });
            return;
        }
        Some("success") => (EventKind::ToolFinished, ActivityStatus::Succeeded),
        Some("error" | "cancelled") => (EventKind::ToolFailed, ActivityStatus::Failed),
        Some("executing") => {
            // runs now: after an approval this ends permission_required (back to the tool's state)
            out.push(AgentEvent {
                state: Some(AgentState::Processing),
                tool_name: Some(name.to_string()),
                ..event(f, EventKind::StatusChanged, format!("tool:{id}:running"), ts)
            });
            return;
        }
        // validating, scheduled
        _ => return,
    };
    // the record has no end time: the end gets the start's time
    out.push(AgentEvent { state: Some(c.state), status: Some(status), tool_name: Some(name.to_string()), ..event(f, kind, format!("tool:{id}:end"), ts) });
}

impl HarnessAdapter for GeminiAdapter {
    fn harness(&self) -> Harness {
        Harness::GeminiCli
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        vec![self.root.clone()].into_iter().filter(|d| d.is_dir()).collect()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        Vec::new()
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.watch_roots()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        // The walk lists every chat file ever recorded; with a working watcher it is only the
        // fallback for missed changes, so it runs on the first pass and then every FULL_SCAN_MS.
        let full = !self.started
            || !ctx.watcher_active
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= super::FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            for path in self.chat_files() {
                self.chat_file(&path, ctx, out);
            }
        }
        let (now, running) = (ctx.now_ms, self.procs > 0);
        self.end(|s| now - s.last_activity_ms > QUIET_END_MS && !running, EventSource::Transcript, false, now, out);
        self.started = true;
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let mut chats: Vec<&PathBuf> = paths.iter().filter(|p| is_chat_file(p) && p.starts_with(&self.root)).collect();
        chats.sort_by_key(|p| !p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("session-")));
        for path in chats {
            self.chat_file(path, ctx, out);
        }
    }

    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let ours = |p: &&crate::monitor::process::ProcInfo| p.harness == Harness::GeminiCli;
        self.procs += diff.started.iter().filter(ours).count();
        let exited = diff.exited.iter().filter(ours).count();
        if exited > 0 {
            self.procs = self.procs.saturating_sub(exited);
            // sessions are not tied to a process (no registry, no folder): the last exit ends them all
            if self.procs == 0 {
                self.end(|_| true, EventSource::Process, true, ctx.now_ms, out);
            }
        }
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.agents.iter().filter(|(_, s)| s.live).map(|(k, _)| k.clone()).collect()
    }
}
