//! Codex adapter: rollout files (passive) and, when installed, hook events through the pipe.
//! Codex keeps no live registry (unlike Claude's `sessions/<pid>.json`), so a session is live
//! while its rollout is written to (inferred). It ends when the last Codex process in its folder
//! exits, or after 10 minutes of quiet with no Codex process working there.

pub mod hook;
pub mod rollout;
#[cfg(test)]
mod tests;

use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};

use serde_json::Value;

use self::hook::{Hook, HookKind, parse_hook};
use self::rollout::{RolloutCtx, ThreadMeta, parse_line};
use super::claude::QUIET_END_MS;
use super::{HarnessAdapter, SourceCtx, quiet_for_ms};
use crate::events::classify::classify_tool;
use crate::events::{ActivityStatus, AgentEvent, EventKind, EventSource, Evidence, Harness, MAIN_AGENT, agent_key};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::process::ProcessDiff;

/// A rollout's first line (`session_meta`) carries Codex's instructions; it can be long.
const MAX_FIRST_LINE_BYTES: u64 = 4 * 1024 * 1024;
/// Tool ids whose end came through a hook, kept to drop a start that arrives after its end.
const MAX_HOOK_ENDED: usize = 4096;

#[derive(Debug, Default)]
struct Session {
    live: bool,
    /// Set by an exit: lines written before it never bring the session back.
    ended_at_ms: Option<i64>,
    last_activity_ms: i64,
    /// Where it runs; matched against the folders of Codex processes.
    cwd: Option<String>,
    /// The thread name it was last given.
    name: Option<String>,
    /// Tool ids a PostToolUse hook ended (async hooks can deliver a start after its end).
    hook_ended: HashSet<String>,
}

#[derive(Debug, Default)]
struct Sub {
    started: bool,
    finished: bool,
    /// Ended by Codex's SubagentStop (observed). Codex writes the rest of that turn to the
    /// rollout after the hook, so only a new turn brings it back.
    stopped: bool,
    last_activity_ms: i64,
    /// The name it was last given.
    name: Option<String>,
}

pub struct CodexAdapter {
    /// Codex homes: `~/.codex`, `$CODEX_HOME`, and homes seen in Codex processes.
    homes: Vec<PathBuf>,
    /// `<home>/sessions` of every home that has one; watched.
    roots: Vec<PathBuf>,
    new_roots: Vec<PathBuf>,
    /// The first rescan (startup recovery) has run.
    started: bool,
    rollouts: HashMap<PathBuf, RolloutCtx>,
    sessions: HashMap<String, Session>,
    subagents: HashMap<(String, String), Sub>,
    /// Codex processes running now: pid -> the folder they work in.
    procs: HashMap<u32, Option<PathBuf>>,
    /// Thread names from `<home>/session_index.jsonl`, by thread id.
    names: HashMap<String, String>,
    /// Index files read in full once this run (later only their new lines).
    indexes_read: HashSet<PathBuf>,
    /// When every rollout was last walked (the rescan fallback for missed watcher events).
    last_full_scan_ms: i64,
}

impl CodexAdapter {
    pub fn new(home: &Path, codex_home_env: Option<&Path>) -> Self {
        let mut adapter = CodexAdapter {
            homes: Vec::new(),
            roots: Vec::new(),
            new_roots: Vec::new(),
            started: false,
            rollouts: HashMap::new(),
            sessions: HashMap::new(),
            subagents: HashMap::new(),
            procs: HashMap::new(),
            names: HashMap::new(),
            indexes_read: HashSet::new(),
            last_full_scan_ms: 0,
        };
        adapter.add_home(home.join(".codex"));
        if let Some(dir) = codex_home_env {
            adapter.add_home(dir.to_path_buf());
        }
        adapter.refresh_roots();
        // the runtime watches watch_roots() from the start
        adapter.new_roots.clear();
        adapter
    }

    /// Adds a Codex home unless it is one we know (compared by canonical path).
    fn add_home(&mut self, dir: PathBuf) -> bool {
        let canonical = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        let new = canonical(&dir);
        if self.homes.iter().any(|h| canonical(h) == new) {
            return false;
        }
        self.homes.push(dir);
        true
    }

    /// Watches the `sessions` folder of every home that has one by now; returns the new ones.
    fn refresh_roots(&mut self) -> Vec<PathBuf> {
        let added: Vec<PathBuf> =
            self.homes.iter().map(|h| h.join("sessions")).filter(|s| s.is_dir() && !self.roots.contains(s)).collect();
        for root in &added {
            tracing::info!(root = %crate::monitor::log_path::log_path(root), "watching Codex sessions");
        }
        self.roots.extend(added.iter().cloned());
        self.new_roots.extend(added.iter().cloned());
        added
    }

    fn scan_root(&mut self, root: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let mut files = Vec::new();
        let mut dirs = vec![root.to_path_buf()];
        while let Some(dir) = dirs.pop() {
            for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
                let path = entry.path();
                if path.is_dir() {
                    dirs.push(path);
                } else if is_rollout(&path) {
                    files.push(path);
                }
            }
        }
        // names start with the time: a session's own thread comes before the subagents it spawns
        files.sort();
        for path in files {
            self.rollout_file(&path, ctx, out);
        }
    }

    /// Is a Codex process working in `cwd` now?
    fn codex_runs_in(&self, cwd: Option<&str>) -> bool {
        cwd.is_some_and(|cwd| self.procs.values().flatten().any(|p| same_folder(p, Path::new(cwd))))
    }

    fn rollout_file(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let quiet_ms = quiet_for_ms(path);
        if quiet_ms > QUIET_END_MS {
            // not written for 10 minutes: history, never parsed
            skip(path, ctx);
            return;
        }
        let meta = match self.rollouts.get(path).and_then(|r| r.meta.clone()) {
            Some(meta) => meta,
            None => {
                // its identity is the first line; a file still being created is read on its next change
                let Some(rctx) = read_identity(path) else { return };
                let meta = rctx.meta.clone().expect("read_identity returns a context with an identity");
                self.rollouts.insert(path.to_path_buf(), rctx);
                meta
            }
        };
        if !self.started && !self.codex_runs_in(meta.cwd.as_deref()) {
            // at startup a session counts as running only while a Codex process works in its folder
            skip(path, ctx);
            return;
        }
        let lines = ctx.tailer.read_new_lines(path).unwrap_or_else(|e| {
            tracing::debug!(path = %crate::monitor::log_path::log_path(path), error = %e, "cannot read rollout");
            Vec::new()
        });
        let rctx = self.rollouts.get_mut(path).expect("inserted above");
        let mut events: Vec<AgentEvent> = lines.iter().flat_map(|l| parse_line(rctx, l)).collect();
        if !self.started && (events.is_empty() || ctx.restored_agents.contains(&agent_key(Harness::Codex, &meta.session_id, &meta.agent_id))) {
            self.restore(&meta, ctx.now_ms - quiet_ms);
        }
        if events.is_empty() {
            return;
        }
        if !self.mark_live(&meta, &events, ctx, out) {
            return;
        }
        if let Some(s) = self.sessions.get(&meta.session_id) {
            rekey_late_failures(&mut events, &s.hook_ended);
        }
        if meta.agent_id == MAIN_AGENT {
            out.extend(events);
        } else {
            self.subagent_events(&meta, events, ctx, out);
        }
    }

    /// Startup found Codex still working there. Keep the adapter's state without announcing another start.
    fn restore(&mut self, meta: &ThreadMeta, last_write_ms: i64) {
        let s = self.sessions.entry(meta.session_id.clone()).or_default();
        if !s.live {
            s.live = true;
            s.last_activity_ms = last_write_ms;
            s.cwd = s.cwd.take().or_else(|| meta.cwd.clone());
        }
        if meta.agent_id != MAIN_AGENT {
            let sub = self.subagents.entry((meta.session_id.clone(), meta.agent_id.clone())).or_default();
            sub.started = true;
            sub.last_activity_ms = last_write_ms;
        }
    }

    /// New lines of a session nobody announced: it is running, though we only infer it.
    /// Returns false for late lines of a session that ended by an exit: written before the exit,
    /// they are history and must not bring it back.
    fn mark_live(&mut self, meta: &ThreadMeta, events: &[AgentEvent], ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> bool {
        let sid = meta.session_id.as_str();
        let name = self.names.get(sid).cloned();
        let s = self.sessions.entry(sid.to_string()).or_default();
        if !s.live {
            if s.ended_at_ms.is_some_and(|end| !events.iter().any(|e| e.ts_ms > end)) {
                return false;
            }
            s.live = true;
            s.ended_at_ms = None;
            s.name.clone_from(&name);
            let first_ts = events.first().map_or(ctx.now_ms, |e| e.ts_ms);
            // a repeated start is harmless: the state machine ignores it for a live agent
            let key = format!("codex:{sid}:main:started:{}", ctx.now_ms);
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                agent_name: name,
                workspace: meta.cwd.clone(),
                ..AgentEvent::new(Harness::Codex, sid, MAIN_AGENT, EventKind::SessionStarted, first_ts, EventSource::Transcript, key)
            });
        }
        s.last_activity_ms = ctx.now_ms;
        if meta.agent_id == MAIN_AGENT || s.cwd.is_none() {
            s.cwd = meta.cwd.clone();
        }
        true
    }

    fn subagent_events(&mut self, meta: &ThreadMeta, events: Vec<AgentEvent>, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        let (sid, aid) = (meta.session_id.as_str(), meta.agent_id.as_str());
        let sub = self.subagents.entry((sid.to_string(), aid.to_string())).or_default();
        sub.last_activity_ms = ctx.now_ms;
        if sub.started && !sub.finished && meta.name.is_some() && sub.name != meta.name {
            // started by a hook, which knows only the type: the rollout names it
            sub.name.clone_from(&meta.name);
            out.push(AgentEvent {
                agent_name: meta.name.clone(),
                ..AgentEvent::new(
                    Harness::Codex,
                    sid,
                    aid,
                    EventKind::AgentRenamed,
                    // learned now; an older time would be dropped as stale behind the hook's start
                    ctx.now_ms,
                    EventSource::Transcript,
                    format!("codex:{sid}:{aid}:name:{}", ctx.now_ms),
                )
            });
        }
        let new_turn = events.iter().any(|e| e.kind == EventKind::PromptSubmitted);
        if !sub.started || (sub.finished && (!sub.stopped || new_turn)) {
            sub.started = true;
            sub.finished = false;
            sub.stopped = false;
            sub.name.clone_from(&meta.name);
            out.push(AgentEvent {
                parent_agent_id: meta.parent_agent_id.clone(),
                agent_name: meta.name.clone(),
                agent_type: meta.agent_type.clone(),
                ..AgentEvent::new(
                    Harness::Codex,
                    sid,
                    aid,
                    EventKind::SubagentStarted,
                    events[0].ts_ms,
                    EventSource::Transcript,
                    format!("codex:{sid}:{aid}:subagent-started:{}", ctx.now_ms),
                )
            });
        }
        // a subagent whose turn ended is done (inferred: Codex keeps the thread and may send it
        // more work; its next line brings it back)
        let last_turn = events.iter().rev().find(|e| matches!(e.kind, EventKind::PromptSubmitted | EventKind::TurnCompleted));
        let done_at = last_turn.filter(|e| e.kind == EventKind::TurnCompleted).map(|e| e.ts_ms);
        out.extend(events);
        if let Some(ts) = done_at
            && !sub.finished
        {
            sub.finished = true;
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::Codex,
                    sid,
                    aid,
                    EventKind::SubagentFinished,
                    ts,
                    EventSource::Transcript,
                    format!("codex:{sid}:{aid}:subagent-finished:{ts}"),
                )
            });
        }
    }

    /// `blocks_older`: lines written before this end (an exit) must not revive the session.
    fn end_session(
        &mut self,
        sid: &str,
        source: EventSource,
        evidence: Evidence,
        blocks_older: bool,
        ctx: &SourceCtx,
        out: &mut Vec<AgentEvent>,
    ) {
        let Some(s) = self.sessions.get_mut(sid).filter(|s| s.live) else { return };
        s.live = false;
        s.ended_at_ms = blocks_older.then_some(ctx.now_ms);
        s.hook_ended.clear();
        out.push(AgentEvent {
            evidence,
            ..AgentEvent::new(
                Harness::Codex,
                sid,
                MAIN_AGENT,
                EventKind::SessionEnded,
                ctx.now_ms,
                source,
                format!("codex:{sid}:main:ended:{}", ctx.now_ms),
            )
        });
        for ((owner, _), sub) in self.subagents.iter_mut() {
            if owner == sid {
                sub.finished = true;
            }
        }
    }

    /// Thread names: the index files in full once per run, then their new lines.
    fn read_names(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for home in self.homes.clone() {
            let index = home.join("session_index.jsonl");
            if !index.is_file() {
                continue;
            }
            let lines = if self.indexes_read.insert(index.clone()) {
                let _ = ctx.tailer.skip_to_end(&index);
                std::fs::read_to_string(&index).map(|t| t.lines().map(str::to_owned).collect()).unwrap_or_default()
            } else {
                ctx.tailer.read_new_lines(&index).unwrap_or_default()
            };
            for line in lines {
                let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
                let (Some(id), Some(name)) = (v.get("id").and_then(Value::as_str), v.get("thread_name").and_then(Value::as_str))
                else {
                    continue;
                };
                let name = name.trim();
                if name.is_empty() {
                    continue;
                }
                self.names.insert(id.to_string(), name.to_string());
                if let Some(s) = self.sessions.get_mut(id).filter(|s| s.live && s.name.as_deref() != Some(name)) {
                    s.name = Some(name.to_string());
                    let updated = v.get("updated_at").and_then(Value::as_str).unwrap_or_default();
                    out.push(AgentEvent {
                        agent_name: Some(name.to_string()),
                        ..AgentEvent::new(
                            Harness::Codex,
                            id,
                            MAIN_AGENT,
                            EventKind::AgentRenamed,
                            ctx.now_ms,
                            EventSource::SessionFile,
                            format!("codex:{id}:main:title:{updated}"),
                        )
                    });
                }
            }
        }
    }

    /// A hook proves its session runs right now (observed).
    fn hook_live(&mut self, hook: &Hook, at: i64, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        let sid = hook.session_id.as_str();
        let name = self.names.get(sid).cloned();
        let s = self.sessions.entry(sid.to_string()).or_default();
        if !s.live {
            s.live = true;
            s.ended_at_ms = None;
            s.name.clone_from(&name);
            out.push(AgentEvent {
                agent_name: name,
                ..hook_event(hook, MAIN_AGENT, EventKind::SessionStarted, at, format!("started:hook:{at}"))
            });
        }
        s.last_activity_ms = ctx.now_ms;
        if s.cwd.is_none() {
            s.cwd.clone_from(&hook.cwd);
        }
    }

    /// Starts (or revives) a subagent a hook names. `parent` and `name` come from a rollout when
    /// one was read; otherwise the parent is the session's own thread and the name is the type.
    #[allow(clippy::too_many_arguments)]
    fn start_subagent(
        &mut self,
        hook: &Hook,
        aid: &str,
        parent: String,
        name: Option<String>,
        at: i64,
        ctx: &SourceCtx,
        out: &mut Vec<AgentEvent>,
    ) {
        let sub = self.subagents.entry((hook.session_id.clone(), aid.to_string())).or_default();
        sub.last_activity_ms = ctx.now_ms;
        if sub.started && !sub.finished {
            return;
        }
        sub.started = true;
        sub.finished = false;
        sub.stopped = false;
        let name = name.or_else(|| hook.agent_type.clone());
        sub.name.clone_from(&name);
        out.push(AgentEvent {
            parent_agent_id: Some(parent),
            agent_name: name,
            agent_type: hook.agent_type.clone(),
            ..hook_event(hook, aid, EventKind::SubagentStarted, at, format!("subagent-started:hook:{at}"))
        });
    }

    /// The identity of the thread whose rollout is at `path`, if it was read.
    fn thread_at(&self, path: Option<&PathBuf>) -> Option<&ThreadMeta> {
        self.rollouts.get(path?)?.meta.as_ref()
    }

    /// Sessions and subagents that stopped writing for 10 minutes. A session whose folder still
    /// has a Codex process working in it is open (idle), not ended.
    fn end_quiet(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let quiet = |last: i64| ctx.now_ms - last > QUIET_END_MS;
        let ended: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live && quiet(s.last_activity_ms) && !self.codex_runs_in(s.cwd.as_deref()))
            .map(|(sid, _)| sid.clone())
            .collect();
        for sid in ended {
            self.end_session(&sid, EventSource::Transcript, Evidence::Inferred, false, ctx, out);
        }
        let live = |sid: &str| self.sessions.get(sid).is_some_and(|s| s.live);
        let quiet_subs: Vec<(String, String)> = self
            .subagents
            .iter()
            .filter(|((sid, _), sub)| sub.started && !sub.finished && live(sid) && quiet(sub.last_activity_ms))
            .map(|(key, _)| key.clone())
            .collect();
        for (sid, aid) in quiet_subs {
            self.subagents.get_mut(&(sid.clone(), aid.clone())).expect("listed above").finished = true;
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::Codex,
                    &sid,
                    &aid,
                    EventKind::SubagentFinished,
                    ctx.now_ms,
                    EventSource::Transcript,
                    format!("codex:{sid}:{aid}:subagent-quiet:{}", ctx.now_ms),
                )
            });
        }
    }
}

impl HarnessAdapter for CodexAdapter {
    fn harness(&self) -> Harness {
        Harness::Codex
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        self.roots.clone()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_roots)
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.homes.iter().filter(|h| h.is_dir()).cloned().collect()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.refresh_roots();
        // names first, so a session starts with its name
        self.read_names(ctx, out);
        // The walk lists and checks every rollout ever recorded; with a working watcher new lines
        // arrive from it, so the walk is only the fallback and runs every FULL_SCAN_MS.
        let full = !self.started
            || !ctx.watcher_active
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= super::FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            for root in self.roots.clone() {
                self.scan_root(&root, ctx, out);
            }
        }
        self.end_quiet(ctx, out);
        self.started = true;
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let mut rollouts: Vec<&PathBuf> = paths.iter().filter(|p| is_rollout(p)).collect();
        rollouts.sort();
        for path in rollouts {
            self.rollout_file(path, ctx, out);
        }
    }

    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for p in diff.started.iter().filter(|p| p.harness == Harness::Codex) {
            self.procs.insert(p.pid, p.cwd.clone());
            // a Codex with its own CODEX_HOME: watch that home's sessions too
            if let Some(home) = p.env_config_dir.clone()
                && self.add_home(home)
            {
                for root in self.refresh_roots() {
                    self.scan_root(&root, ctx, out);
                }
            }
        }
        for p in diff.exited.iter().filter(|p| p.harness == Harness::Codex) {
            let Some(cwd) = self.procs.remove(&p.pid).flatten().or_else(|| p.cwd.clone()) else { continue };
            // another Codex still works in that folder: its session may be the one still going
            if self.procs.values().flatten().any(|other| same_folder(other, &cwd)) {
                continue;
            }
            let ended: Vec<String> = self
                .sessions
                .iter()
                .filter(|(_, s)| s.live && s.cwd.as_deref().is_some_and(|c| same_folder(Path::new(c), &cwd)))
                .map(|(sid, _)| sid.clone())
                .collect();
            for sid in ended {
                self.end_session(&sid, EventSource::Process, Evidence::Inferred, true, ctx, out);
            }
        }
    }

    fn on_hook(&mut self, msg: &HookMessage, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some(hook) = parse_hook(&msg.payload) else {
            tracing::debug!("Codex hook ignored: unknown event or untrusted ids");
            return;
        };
        let at = msg.received_at_ms;
        // the rollouts first: they name the thread and its parent, and hold lines not delivered yet.
        // The paths come from the payload: only rollouts inside the Codex homes we watch are read.
        for path in [&hook.transcript_path, &hook.agent_transcript_path].into_iter().flatten() {
            if is_rollout(path) && self.roots.iter().any(|root| inside(path, root)) {
                self.rollout_file(path, ctx, out);
            }
        }
        let sid = hook.session_id.clone();
        if hook.kind == HookKind::SessionEnd {
            return self.end_session(&sid, EventSource::Hook, Evidence::Observed, true, ctx, out);
        }
        self.hook_live(&hook, at, ctx, out);
        let agent = hook.agent_id.clone().unwrap_or_else(|| MAIN_AGENT.to_string());
        if agent != MAIN_AGENT && hook.kind != HookKind::SubagentStop {
            let transcript = self.thread_at(hook.transcript_path.as_ref());
            let own = transcript.filter(|m| m.agent_id == agent);
            let parent = match hook.kind {
                // fired by the spawning thread: its rollout is the transcript
                HookKind::SubagentStart => transcript.map(|m| m.agent_id.clone()),
                _ => own.and_then(|m| m.parent_agent_id.clone()),
            };
            let name = own.and_then(|m| m.name.clone());
            self.start_subagent(&hook, &agent, parent.unwrap_or_else(|| MAIN_AGENT.to_string()), name, at, ctx, out);
        }
        let s = self.sessions.get_mut(&sid).expect("made live above");
        match &hook.kind {
            HookKind::PreTool { id, tool } => {
                if s.hook_ended.contains(id) {
                    // async hooks: its end already arrived
                    return;
                }
                let c = classify_tool(tool, &hook.tool_input);
                out.push(AgentEvent {
                    state: Some(c.state),
                    evidence: c.evidence,
                    status: Some(ActivityStatus::Started),
                    tool_name: Some(tool.clone()),
                    target: c.target,
                    ..hook_event(&hook, &agent, EventKind::ToolStarted, at, format!("tool:{id}:start"))
                });
            }
            HookKind::PostTool { id, tool } => {
                if s.hook_ended.len() >= MAX_HOOK_ENDED {
                    s.hook_ended.clear();
                }
                s.hook_ended.insert(id.clone());
                // tool_response is the output as text: it says nothing reliable about failure
                out.push(AgentEvent {
                    state: Some(classify_tool(tool, &hook.tool_input).state),
                    status: Some(ActivityStatus::Succeeded),
                    tool_name: Some(tool.clone()),
                    ..hook_event(&hook, &agent, EventKind::ToolFinished, at, format!("tool:{id}:end"))
                });
            }
            HookKind::Permission { tool } => {
                // the command is the target; the model's description of it is not kept
                let c = classify_tool(tool, &hook.tool_input);
                let turn = hook.turn_id.as_deref().unwrap_or_default();
                out.push(AgentEvent {
                    status: Some(ActivityStatus::Pending),
                    tool_name: Some(tool.clone()),
                    target: c.target,
                    ..hook_event(&hook, &agent, EventKind::PermissionRequested, at, format!("permission:{turn}:{at}"))
                });
            }
            HookKind::SubagentStop => {
                let key = (sid.clone(), agent.clone());
                // observed: reported even when its rollout's turn end already ended it by inference
                if let Some(sub) = self.subagents.get_mut(&key).filter(|s| s.started) {
                    sub.finished = true;
                    sub.stopped = true;
                    out.push(hook_event(&hook, &agent, EventKind::SubagentFinished, at, format!("subagent-finished:hook:{at}")));
                }
            }
            HookKind::SessionStart | HookKind::SubagentStart | HookKind::SessionEnd => {}
        }
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        let live = |sid: &str| self.sessions.get(sid).is_some_and(|s| s.live);
        let mains = self.sessions.iter().filter(|(_, s)| s.live).map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string()));
        let subs = self
            .subagents
            .iter()
            .filter(|((sid, _), sub)| sub.started && !sub.finished && live(sid))
            .map(|(key, _)| key.clone());
        mains.chain(subs).collect()
    }
}

fn is_rollout(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("rollout-") && n.ends_with(".jsonl"))
}

/// History is never parsed: the cursor goes to the end of the file.
fn skip(path: &Path, ctx: &mut SourceCtx) {
    if let Err(e) = ctx.tailer.skip_to_end(path) {
        tracing::debug!(path = %crate::monitor::log_path::log_path(path), error = %e, "cannot open rollout");
    }
}

/// The rollout's identity from its first line (the `session_meta`), however far its cursor is.
fn read_identity(path: &Path) -> Option<RolloutCtx> {
    let file = std::fs::File::open(path).ok()?;
    let mut first = String::new();
    BufReader::new(file).take(MAX_FIRST_LINE_BYTES).read_line(&mut first).ok()?;
    if !first.ends_with('\n') {
        // still being written
        return None;
    }
    let mut ctx = RolloutCtx::default();
    parse_line(&mut ctx, &first);
    ctx.meta.is_some().then_some(ctx)
}

/// An event a hook reports (observed).
fn hook_event(hook: &Hook, agent: &str, kind: EventKind, at: i64, key_tail: String) -> AgentEvent {
    AgentEvent {
        model: hook.model.clone(),
        workspace: hook.cwd.clone(),
        ..AgentEvent::new(
            Harness::Codex,
            &hook.session_id,
            agent,
            kind,
            at,
            EventSource::Hook,
            format!("codex:{}:{agent}:{key_tail}", hook.session_id),
        )
    }
}

/// Hooks and the rollout report a tool under the same id (seen live), so their copies share keys
/// and the pipeline keeps the first. A failure only the rollout knows, read after the hook's end
/// already took the `:end` key, moves to its own key so it still shows.
fn rekey_late_failures(events: &mut [AgentEvent], hook_ended: &HashSet<String>) {
    for e in events.iter_mut().filter(|e| e.kind == EventKind::ToolFailed) {
        let Some(base) = e.dedupe_key.strip_suffix(":end") else { continue };
        if base.rsplit_once(":tool:").is_some_and(|(_, id)| hook_ended.contains(id)) {
            e.dedupe_key = format!("{base}:failed");
        }
    }
}

/// Windows paths: case and a trailing separator do not matter.
pub(crate) fn same_folder(a: &Path, b: &Path) -> bool {
    norm(a) == norm(b)
}

/// Is `path` inside `folder` (Windows rules: case and separators do not matter; no `..`)?
fn inside(path: &Path, folder: &Path) -> bool {
    let p = norm(path);
    !p.split('\\').any(|part| part == "..") && p.starts_with(&format!("{}\\", norm(folder)))
}

fn norm(p: &Path) -> String {
    p.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_lowercase()
}
