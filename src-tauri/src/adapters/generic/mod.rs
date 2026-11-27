//! Generic adapter, for tools Agentic Office has no adapter of its own for (DeepSeek's harness,
//! Command Code, scripts):
//! - unified events sent through the relay (`agentic-office-hook generic`, format in
//!   `docs/api/README.md`), checked strictly; inferred unless the sender says observed;
//! - presence-only agents for running processes that match a user's signature (a program name,
//!   setting `generic.signatures`): processing (inferred) while the process runs.

#[cfg(test)]
mod tests;

use std::collections::HashMap;
use std::path::PathBuf;

use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{HarnessAdapter, SourceCtx};
use crate::events::redact::summarize_command;
use crate::events::{AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::process::ProcessDiff;

/// Settings key: the user's program names, one JSON list.
pub const SIGNATURES_SETTING: &str = "generic.signatures";
/// Names that already have their own adapter, or that are runtimes many programs share.
/// A sender's own event time older than this is not trusted (a clock at 0, a bad value).
const MAX_AGE_MS: i64 = 24 * 3_600_000;
const RESERVED: [&str; 6] = ["claude", "codex", "opencode", "gemini", "node", "bun"];

/// Program names from the user's text (comma or line separated): lower case, without `.exe`,
/// only letters, digits, `.`, `_` and `-`, at most 64 characters; unique, in order.
pub fn parse_signatures(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for raw in text.split([',', '\n', '\r']) {
        let lower = raw.trim().to_ascii_lowercase();
        let name = lower.strip_suffix(".exe").unwrap_or(&lower);
        if is_name(name) && !RESERVED.contains(&name) && !out.iter().any(|n| n == name) {
            out.push(name.to_string());
        }
    }
    out
}

fn is_name(v: &str) -> bool {
    (1..=64).contains(&v.len()) && v.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

#[derive(Debug, Default)]
struct Session {
    live: bool,
    last_event_ms: i64,
    /// A presence agent: its process (pid), which ends it.
    pid: Option<u32>,
}

#[derive(Default)]
pub struct GenericAdapter {
    sessions: HashMap<String, Session>,
}

impl GenericAdapter {
    pub fn new() -> Self {
        GenericAdapter::default()
    }

    fn end(&mut self, sid: &str, evidence: Evidence, source: EventSource, now_ms: i64, out: &mut Vec<AgentEvent>) {
        let Some(s) = self.sessions.get_mut(sid).filter(|s| s.live) else { return };
        s.live = false;
        out.push(AgentEvent {
            evidence,
            ..AgentEvent::new(Harness::Generic, sid, MAIN_AGENT, EventKind::SessionEnded, now_ms, source, format!("generic:{sid}:main:ended:{now_ms}"))
        });
    }
}

/// One unified event from the pipe, or None when anything in it is not exactly right.
fn pipe_event(v: &Value, received_at_ms: i64) -> Option<AgentEvent> {
    let text = |k: &str| v.get(k).and_then(Value::as_str);
    let opt_name = |k: &str| match v.get(k) {
        None => Some(None),
        Some(x) => x.as_str().filter(|s| is_name(s)).map(|s| Some(s.to_string())),
    };
    let (tool, session) = (text("tool").filter(|s| is_name(s))?, text("session").filter(|s| is_name(s))?);
    let agent = opt_name("agent")?.unwrap_or_else(|| MAIN_AGENT.to_string());
    let parent = opt_name("parent")?;
    let kind: EventKind = serde_json::from_value(v.get("kind")?.clone()).ok()?;
    let state: Option<AgentState> = match v.get("state") {
        None => None,
        Some(s) => Some(serde_json::from_value(s.clone()).ok()?),
    };
    let evidence: Evidence = match v.get("evidence") {
        None => Evidence::Inferred,
        Some(e) => serde_json::from_value(e.clone()).ok()?,
    };
    // no id from the sender: every event is its own (two in one millisecond must not collide)
    let id = opt_name("id")?.unwrap_or_else(|| uuid::Uuid::now_v7().to_string());
    // a time from the sender, unless it is in the future or more than a day old
    let ts_ms = v
        .get("ts_ms")
        .and_then(Value::as_i64)
        .filter(|t| (received_at_ms - MAX_AGE_MS..=received_at_ms + 5_000).contains(t))
        .unwrap_or(received_at_ms);
    let short = |k: &str| text(k).map(summarize_command);
    let sid = format!("{tool}:{session}");
    Some(AgentEvent {
        state,
        evidence,
        parent_agent_id: parent,
        agent_name: short("name"),
        agent_type: short("agent_type"),
        model: short("model"),
        workspace: short("workspace"),
        tool_name: short("tool_name"),
        target: short("target"),
        ..AgentEvent::new(Harness::Generic, &sid, &agent, kind, ts_ms, EventSource::Plugin, format!("generic:{sid}:{agent}:{id}"))
    })
}

impl HarnessAdapter for GenericAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        Vec::new()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        Vec::new()
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        Vec::new()
    }

    /// Pipe sessions that sent nothing for 10 minutes ended (inferred); presence agents end with their process.
    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let quiet: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live && s.pid.is_none() && ctx.now_ms - s.last_event_ms > QUIET_END_MS)
            .map(|(sid, _)| sid.clone())
            .collect();
        for sid in quiet {
            self.end(&sid, Evidence::Inferred, EventSource::Plugin, ctx.now_ms, out);
        }
    }

    fn on_paths_changed(&mut self, _paths: &[PathBuf], _ctx: &mut SourceCtx, _out: &mut Vec<AgentEvent>) {}

    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for p in diff.started.iter().filter(|p| p.harness == Harness::Generic) {
            let Some(tool) = &p.tool else { continue };
            let sid = format!("{tool}:{}", p.pid);
            self.sessions.insert(sid.clone(), Session { live: true, last_event_ms: ctx.now_ms, pid: Some(p.pid) });
            let start = AgentEvent {
                evidence: Evidence::Inferred,
                agent_name: Some(tool.clone()),
                workspace: p.cwd.as_ref().map(|c| c.display().to_string()),
                ..AgentEvent::new(Harness::Generic, &sid, MAIN_AGENT, EventKind::SessionStarted, ctx.now_ms, EventSource::Process, format!("generic:{sid}:main:started:{}", ctx.now_ms))
            };
            // presence only: it runs, what it does is unknown
            let busy = AgentEvent {
                state: Some(AgentState::Processing),
                evidence: Evidence::Inferred,
                ..AgentEvent::new(Harness::Generic, &sid, MAIN_AGENT, EventKind::StatusChanged, ctx.now_ms, EventSource::Process, format!("generic:{sid}:main:running:{}", ctx.now_ms))
            };
            out.extend([start, busy]);
        }
        for p in diff.exited.iter().filter(|p| p.harness == Harness::Generic) {
            if let Some(tool) = &p.tool {
                // inferred: the scan also drops a program whose name the user removed
                self.end(&format!("{tool}:{}", p.pid), Evidence::Inferred, EventSource::Process, ctx.now_ms, out);
            }
        }
    }

    fn on_hook(&mut self, msg: &HookMessage, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some(ev) = pipe_event(&msg.payload, msg.received_at_ms) else {
            tracing::debug!("generic event dropped: not a valid unified event");
            return;
        };
        let s = self.sessions.entry(ev.session_id.clone()).or_default();
        s.last_event_ms = ctx.now_ms;
        s.live = ev.kind != EventKind::SessionEnded || ev.agent_id != MAIN_AGENT;
        out.push(ev);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.sessions.iter().filter(|(_, s)| s.live).map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string())).collect()
    }
}
