//! Claude Code adapter (passive): live registry files, transcripts and subagent files.

pub mod discovery;
pub mod meta;
pub mod session_file;
pub mod transcript;

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use self::discovery::{claude_config_dirs, watch_roots};
use self::meta::{SubagentMeta, parse_subagent_meta};
use self::session_file::{LiveSession, parse_session_file};
use self::transcript::{ChildLaunch, TranscriptCtx, first_timestamp, parse_line};
use super::{HarnessAdapter, SourceCtx, quiet_for_ms};
use crate::events::redact::summarize_command;
use crate::events::{AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::ProcessDiff;

/// A session seen only through transcript lines (no registry file), or a subagent that never
/// reports finishing, ends after this much quiet.
pub const QUIET_END_MS: i64 = 10 * 60 * 1000;

#[derive(Debug, Clone, PartialEq)]
enum ClaudeFile {
    /// `sessions/<pid>.json`
    Session,
    /// `projects/<slug>/<session>.jsonl`
    Main { session_id: String },
    /// `projects/<slug>/<session>/subagents/agent-<id>.jsonl`
    Sub { session_id: String, agent_id: String },
    /// `projects/<slug>/<session>/subagents/agent-<id>.meta.json`: written when the subagent starts
    /// (type, description, parent's tool id), rewritten with `finished: true` when it ends
    Meta { session_id: String, agent_id: String },
}

fn classify_path(path: &Path) -> Option<ClaudeFile> {
    let name = path.file_name()?.to_str()?;
    let parent = path.parent()?;
    let parent_name = parent.file_name()?.to_str()?;
    if parent_name == "sessions" {
        return name.ends_with(".json").then_some(ClaudeFile::Session);
    }
    if parent_name == "subagents" {
        let session_id = parent.parent()?.file_name()?.to_str()?.to_string();
        let id = name.strip_prefix("agent-")?;
        if let Some(agent_id) = id.strip_suffix(".meta.json") {
            return Some(ClaudeFile::Meta { session_id, agent_id: agent_id.to_string() });
        }
        let agent_id = id.strip_suffix(".jsonl")?.to_string();
        return Some(ClaudeFile::Sub { session_id, agent_id });
    }
    let session_id = name.strip_suffix(".jsonl")?;
    (parent.parent()?.file_name()? == "projects").then(|| ClaudeFile::Main { session_id: session_id.to_string() })
}

/// A fresh transcript context has no time yet: untimed meta lines read first take the time of the
/// batch's first timestamped line, or the read time when the batch has none (a live append).
fn seed_time(tctx: &mut TranscriptCtx, lines: &[String], now_ms: i64) {
    if tctx.last_ts_ms == 0 {
        tctx.last_ts_ms = first_timestamp(lines).unwrap_or(now_ms);
    }
}

fn main_event(session_id: &str, kind: EventKind, ts_ms: i64, source: EventSource, key: String) -> AgentEvent {
    AgentEvent::new(Harness::ClaudeCode, session_id, MAIN_AGENT, kind, ts_ms, source, key)
}

/// `waitingFor` reasons that mean a dialog asks the user to allow something.
const PERMISSION_REASONS: [&str; 3] = ["permission prompt", "sandbox request", "worker request"];

/// The event for a new registry status. The registry is per session, so it speaks for the main agent.
fn status_event(sid: &str, live: &LiveSession, now_ms: i64) -> AgentEvent {
    let ts = live.status_updated_ms.unwrap_or(now_ms);
    let status = live.status.as_deref().unwrap_or("none");
    let key = format!("claude:{sid}:main:status:{status}:{ts}");
    let reason = live.waiting_for.as_deref();
    let (kind, state, target) = match status {
        "waiting" if reason.is_some_and(|r| PERMISSION_REASONS.contains(&r)) => (EventKind::PermissionRequested, None, None),
        "waiting" => (EventKind::Waiting, None, reason.map(summarize_command)),
        "busy" => (EventKind::StatusChanged, Some(AgentState::Processing), None),
        // "shell": idle while a background shell (for example a dev server) still runs
        "idle" | "shell" => (EventKind::StatusChanged, Some(AgentState::Idle), None),
        _ => (EventKind::StatusChanged, None, None),
    };
    AgentEvent { state, target, ..main_event(sid, kind, ts, EventSource::SessionFile, key) }
}

fn subagent_name(agent_id: &str, launch: Option<&Launch>) -> (String, Option<String>) {
    let agent_type = launch.and_then(|l| l.agent_type.clone());
    let description = launch.and_then(|l| l.description.clone());
    let name = match (&agent_type, &description) {
        (Some(t), Some(d)) => format!("{t}: {d}"),
        (Some(t), None) => t.clone(),
        (None, Some(d)) => d.clone(),
        (None, None) => agent_id.to_string(),
    };
    (name, agent_type)
}

#[derive(Debug, Default)]
struct Session {
    live: bool,
    /// Liveness backed by a registry file and a running process; otherwise inferred from new lines.
    via_file: bool,
    pid: Option<u32>,
    proc_start: Option<i64>,
    status: Option<String>,
    waiting_for: Option<String>,
    last_activity_ms: i64,
    /// Set when the session ended by an observed exit: later lines revive it only if newer than this.
    ended_at_ms: Option<i64>,
}

#[derive(Debug, Default)]
struct Sub {
    started: bool,
    finished: bool,
    named: bool,
    last_activity_ms: i64,
    /// Ended only because it went quiet; new activity brings it back.
    quiet: bool,
}

/// Parent-side facts about a subagent: from the parent's Agent call and its result, or its meta file.
#[derive(Debug, Clone)]
struct Launch {
    owner: String,
    agent_type: Option<String>,
    description: Option<String>,
}

pub struct ClaudeAdapter {
    home: PathBuf,
    appdata: Option<PathBuf>,
    extra_dirs: Vec<PathBuf>,
    config_dirs: Vec<PathBuf>,
    roots: Vec<PathBuf>,
    new_roots: Vec<PathBuf>,
    /// The first rescan (startup recovery) has run.
    started: bool,
    sessions: HashMap<String, Session>,
    /// Registry file -> (session id, pid) as last read.
    session_files: HashMap<PathBuf, (String, u32)>,
    transcripts: HashMap<PathBuf, TranscriptCtx>,
    subagents: HashMap<(String, String), Sub>,
    launches: HashMap<(String, String), Launch>,
    /// When every project transcript was last walked (the rescan fallback for missed watcher events).
    last_full_scan_ms: i64,
}

impl ClaudeAdapter {
    pub fn new(home: &Path, appdata: Option<&Path>, extra: &[PathBuf]) -> Self {
        let config_dirs = claude_config_dirs(home, appdata, extra);
        let roots = watch_roots(&config_dirs);
        ClaudeAdapter {
            home: home.to_path_buf(),
            appdata: appdata.map(Path::to_path_buf),
            extra_dirs: extra.to_vec(),
            config_dirs,
            roots,
            new_roots: Vec::new(),
            started: false,
            sessions: HashMap::new(),
            session_files: HashMap::new(),
            transcripts: HashMap::new(),
            subagents: HashMap::new(),
            launches: HashMap::new(),
            last_full_scan_ms: 0,
        }
    }

    fn roots_named(&self, name: &str) -> Vec<PathBuf> {
        self.roots.iter().filter(|r| r.file_name().is_some_and(|n| n == name)).cloned().collect()
    }

    fn is_live(&self, session_id: &str) -> bool {
        self.sessions.get(session_id).is_some_and(|s| s.live)
    }

    /// A Claude process uses a config dir we did not know (for example a new Orca profile).
    fn add_config_dir(&mut self, dir: PathBuf, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if !self.extra_dirs.contains(&dir) {
            self.extra_dirs.push(dir);
            self.refresh_dirs(ctx, out);
        }
    }

    /// Picks up Claude folders that appeared since the last look (a first-ever run, a new profile).
    fn refresh_dirs(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.config_dirs = claude_config_dirs(&self.home, self.appdata.as_deref(), &self.extra_dirs);
        let known: HashSet<PathBuf> = self.roots.iter().filter_map(|r| std::fs::canonicalize(r).ok()).collect();
        let added: Vec<PathBuf> = watch_roots(&self.config_dirs)
            .into_iter()
            .filter(|r| std::fs::canonicalize(r).is_ok_and(|c| !known.contains(&c)))
            .collect();
        for root in &added {
            tracing::info!(root = %crate::monitor::log_path::log_path(root), "watching new Claude folder");
        }
        self.roots.extend(added.iter().cloned());
        self.new_roots.extend(added.iter().cloned());
        for root in added.iter().filter(|r| r.file_name().is_some_and(|n| n == "sessions")) {
            self.scan_session_dir(root, ctx, out);
        }
    }

    fn scan_session_dir(&mut self, dir: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) -> Vec<PathBuf> {
        let files: Vec<PathBuf> = std::fs::read_dir(dir)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| classify_path(p) == Some(ClaudeFile::Session))
            .collect();
        for path in &files {
            self.session_file(path, ctx, out);
        }
        files
    }

    fn session_file(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Ok(text) = std::fs::read_to_string(path) else {
            return self.session_file_gone(path, ctx, out);
        };
        // half-written files fail to parse; the next change or rescan reads them again
        let Some(live) = parse_session_file(&text) else { return };
        let sid = live.session_id.clone();
        self.session_files.insert(path.to_path_buf(), (sid.clone(), live.pid));
        if !ctx.procs.alive(live.pid, live.proc_start_unix_s) {
            // left behind by a crash, or the pid now belongs to another program
            self.end_if_pid(&sid, live.pid, EventSource::SessionFile, ctx, out);
            return;
        }
        let s = self.sessions.entry(sid.clone()).or_default();
        let newly_live = !s.live || (s.via_file && s.pid != Some(live.pid));
        s.live = true;
        s.via_file = true;
        s.pid = Some(live.pid);
        s.proc_start = live.proc_start_unix_s;
        if newly_live {
            s.status = None;
            s.waiting_for = None;
            s.ended_at_ms = None;
            s.last_activity_ms = ctx.now_ms;
            let key = format!("claude:{sid}:main:started:{}:{}", live.pid, live.proc_start_unix_s.unwrap_or(0));
            out.push(AgentEvent {
                agent_name: live.name.clone(),
                workspace: live.cwd.clone(),
                ..main_event(&sid, EventKind::SessionStarted, live.started_at_ms.unwrap_or(ctx.now_ms), EventSource::SessionFile, key)
            });
            // history first, so the newer status below does not make it look stale
            self.catch_up_session(&sid, ctx, out);
        }
        let s = self.sessions.get_mut(&sid).expect("inserted above");
        if s.status != live.status || s.waiting_for != live.waiting_for {
            s.status = live.status.clone();
            s.waiting_for = live.waiting_for.clone();
            out.push(status_event(&sid, &live, ctx.now_ms));
        }
    }

    fn session_file_gone(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some((sid, pid)) = self.session_files.remove(path) else { return };
        let start = self.sessions.get(&sid).and_then(|s| s.proc_start);
        if !ctx.procs.alive(pid, start) {
            self.end_if_pid(&sid, pid, EventSource::SessionFile, ctx, out);
        }
    }

    fn end_if_pid(&mut self, sid: &str, pid: u32, source: EventSource, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if self.sessions.get(sid).is_some_and(|s| s.live && s.pid == Some(pid)) {
            self.end_session(sid, source, Evidence::Observed, ctx, out);
        }
    }

    fn end_session(&mut self, sid: &str, source: EventSource, evidence: Evidence, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some(s) = self.sessions.get_mut(sid).filter(|s| s.live) else { return };
        let key = match s.pid {
            Some(pid) => format!("claude:{sid}:main:ended:{pid}:{}", s.proc_start.unwrap_or(0)),
            None => format!("claude:{sid}:main:ended:quiet:{}", s.last_activity_ms),
        };
        *s = Session { ended_at_ms: (evidence == Evidence::Observed).then_some(ctx.now_ms), ..Session::default() };
        out.push(AgentEvent { evidence, ..main_event(sid, EventKind::SessionEnded, ctx.now_ms, source, key) });
        for ((owner, _), sub) in self.subagents.iter_mut() {
            if owner == sid {
                sub.finished = true;
            }
        }
    }

    /// Reads a session's transcript and running subagents (startup recovery or a session that just appeared).
    fn catch_up_session(&mut self, sid: &str, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for projects in self.roots_named("projects") {
            for slug in std::fs::read_dir(&projects).into_iter().flatten().flatten() {
                let main = slug.path().join(format!("{sid}.jsonl"));
                if main.is_file() {
                    self.main_file(&main, sid, ctx, out);
                    self.scan_subagents(&slug.path().join(sid).join("subagents"), ctx, out);
                }
            }
        }
    }

    fn scan_subagents(&mut self, dir: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let mut files: Vec<PathBuf> = std::fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path()).collect();
        // transcripts before meta files: a finishing subagent's last lines come before its end
        files.sort_by_key(|p| matches!(classify_path(p), Some(ClaudeFile::Meta { .. })));
        for path in files {
            self.dispatch(&path, ctx, out);
        }
    }

    fn dispatch(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        match classify_path(path) {
            Some(ClaudeFile::Session) => self.session_file(path, ctx, out),
            Some(ClaudeFile::Main { session_id }) => self.main_file(path, &session_id, ctx, out),
            Some(ClaudeFile::Sub { session_id, agent_id }) => self.sub_file(path, &session_id, &agent_id, ctx, out),
            Some(ClaudeFile::Meta { session_id, agent_id }) => self.meta_file(path, &session_id, &agent_id, ctx, out),
            None => {}
        }
    }

    /// New lines of a file; at startup, history of sessions that are not running is skipped unread.
    fn new_lines(&self, path: &Path, live: bool, ctx: &mut SourceCtx) -> Vec<String> {
        if !self.started && !live {
            if let Err(e) = ctx.tailer.skip_to_end(path) {
                tracing::debug!(path = %crate::monitor::log_path::log_path(path), error = %e, "cannot open transcript");
            }
            return Vec::new();
        }
        ctx.tailer.read_new_lines(path).unwrap_or_else(|e| {
            tracing::debug!(path = %crate::monitor::log_path::log_path(path), error = %e, "cannot read transcript");
            Vec::new()
        })
    }

    /// New events from a session nobody announced: it is running, though we only infer it.
    /// Returns false for late lines of a session that ended by an observed exit: written before
    /// the exit, they are history and must not bring the session back.
    fn mark_live_from_events(&mut self, sid: &str, events: &[AgentEvent], ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> bool {
        let s = self.sessions.entry(sid.to_string()).or_default();
        if !s.live {
            if s.ended_at_ms.is_some_and(|end| !events.iter().any(|e| e.ts_ms > end)) {
                return false;
            }
            s.live = true;
            s.via_file = false;
            s.ended_at_ms = None;
            let key = format!("claude:{sid}:main:started:transcript:{}", ctx.now_ms);
            let first_ts = events.first().map_or(ctx.now_ms, |e| e.ts_ms);
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..main_event(sid, EventKind::SessionStarted, first_ts, EventSource::Transcript, key)
            });
        }
        s.last_activity_ms = ctx.now_ms;
        true
    }

    fn main_file(&mut self, path: &Path, sid: &str, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let lines = self.new_lines(path, self.is_live(sid), ctx);
        if lines.is_empty() {
            return;
        }
        let tctx = self.transcripts.entry(path.to_path_buf()).or_insert_with(|| TranscriptCtx::new(sid, MAIN_AGENT, None));
        seed_time(tctx, &lines, ctx.now_ms);
        let events: Vec<AgentEvent> = lines.iter().flat_map(|l| parse_line(tctx, l)).collect();
        let launches = std::mem::take(&mut tctx.launches);
        // lines without events (Claude's own bookkeeping, e.g. at shutdown) say nothing about activity
        if events.is_empty() || !self.mark_live_from_events(sid, &events, ctx, out) {
            return;
        }
        out.extend(events);
        self.record_launches(sid, MAIN_AGENT, launches, out);
    }

    fn sub_file(&mut self, path: &Path, sid: &str, aid: &str, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let key = (sid.to_string(), aid.to_string());
        let live = self.is_live(sid);
        let startup = !self.started;
        let sub = self.subagents.entry(key.clone()).or_default();
        if sub.finished && !sub.quiet {
            if !ctx.tailer.knows(path) {
                let _ = ctx.tailer.skip_to_end(path);
            }
            return;
        }
        if startup && live && !sub.started {
            // don't replay a subagent that finished, or that stopped long ago without saying so
            let finished = read_meta(path, aid).is_some_and(|m| m.finished);
            if finished || quiet_for_ms(path) > QUIET_END_MS {
                sub.finished = true;
                sub.quiet = !finished;
                let _ = ctx.tailer.skip_to_end(path);
                return;
            }
        }
        let lines = self.new_lines(path, live, ctx);
        if lines.is_empty() {
            if startup && live && ctx.tailer.knows(path) {
                // read in an earlier run and not finished: the agent was restored, it is still running
                let sub = self.subagents.get_mut(&key).expect("inserted above");
                sub.started = true;
                sub.named = true;
                sub.last_activity_ms = ctx.now_ms;
            }
            return;
        }
        let launch = self.launches.get(&key).cloned().or_else(|| self.launch_from_meta(path, sid, aid));
        let parent = launch.as_ref().map_or(MAIN_AGENT.to_string(), |l| l.owner.clone());
        let tctx = self.transcripts.entry(path.to_path_buf()).or_insert_with(|| TranscriptCtx::new(sid, aid, Some(&parent)));
        seed_time(tctx, &lines, ctx.now_ms);
        let events: Vec<AgentEvent> = lines.iter().flat_map(|l| parse_line(tctx, l)).collect();
        let launches = std::mem::take(&mut tctx.launches);
        let sub = self.subagents.get_mut(&key).expect("inserted above");
        sub.last_activity_ms = ctx.now_ms;
        if events.is_empty() {
            return;
        }
        // it was only presumed stopped; new activity proves otherwise
        let revived = std::mem::take(&mut sub.quiet);
        if revived {
            sub.finished = false;
            sub.started = false;
        }
        // subagent activity means its session is running
        if !self.mark_live_from_events(sid, &events, ctx, out) {
            return;
        }
        let sub = self.subagents.get_mut(&key).expect("inserted above");
        if !sub.started {
            sub.started = true;
            sub.named = launch.as_ref().is_some_and(|l| l.agent_type.is_some() || l.description.is_some());
            let (name, agent_type) = subagent_name(aid, launch.as_ref());
            let suffix = if revived { format!(":revived:{}", ctx.now_ms) } else { String::new() };
            out.push(AgentEvent {
                parent_agent_id: Some(parent),
                agent_name: Some(name),
                agent_type,
                ..AgentEvent::new(
                    Harness::ClaudeCode,
                    sid,
                    aid,
                    EventKind::SubagentStarted,
                    events[0].ts_ms,
                    EventSource::Transcript,
                    format!("claude:{sid}:{aid}:subagent-started{suffix}"),
                )
            });
        }
        out.extend(events);
        self.record_launches(sid, aid, launches, out);
    }

    /// Name and parent from the subagent's own meta file (written when it starts).
    fn launch_from_meta(&self, transcript: &Path, sid: &str, aid: &str) -> Option<Launch> {
        let meta = read_meta(transcript, aid)?;
        let owner = meta.tool_use_id.as_deref().and_then(|id| self.spawn_owner(sid, id));
        Some(Launch {
            owner: owner.unwrap_or_else(|| MAIN_AGENT.to_string()),
            agent_type: meta.agent_type,
            description: meta.description,
        })
    }

    /// The agent whose transcript made the Agent call `tool_use_id` (its result not yet seen).
    fn spawn_owner(&self, sid: &str, tool_use_id: &str) -> Option<String> {
        self.transcripts
            .values()
            .find(|t| t.session_id == sid && t.agent_inputs.contains_key(tool_use_id))
            .map(|t| t.agent_id.clone())
    }

    fn meta_file(&mut self, path: &Path, sid: &str, aid: &str, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let key = (sid.to_string(), aid.to_string());
        // A finished subagent's meta file never changes back: do not read it on every rescan.
        if self.subagents.get(&key).is_some_and(|s| s.finished && !s.quiet) {
            return;
        }
        let Some(meta) = std::fs::read_to_string(path).ok().and_then(|t| parse_subagent_meta(&t)) else { return };
        if !meta.finished {
            // written at start: names a running subagent whose name was not known yet
            if self.subagents.get(&key).is_some_and(|s| s.started && !s.named && !s.finished) {
                let launch = Launch { owner: String::new(), agent_type: meta.agent_type, description: meta.description };
                if launch.agent_type.is_some() || launch.description.is_some() {
                    let (name, agent_type) = subagent_name(aid, Some(&launch));
                    self.subagents.get_mut(&key).expect("checked above").named = true;
                    out.push(AgentEvent {
                        agent_name: Some(name),
                        agent_type,
                        ..AgentEvent::new(
                            Harness::ClaudeCode,
                            sid,
                            aid,
                            EventKind::AgentRenamed,
                            ctx.now_ms,
                            EventSource::Transcript,
                            format!("claude:{sid}:{aid}:meta-name"),
                        )
                    });
                }
            }
            return;
        }
        // read the subagent's last lines before ending it
        let transcript = path.with_file_name(format!("agent-{aid}.jsonl"));
        if transcript.is_file() {
            self.sub_file(&transcript, sid, aid, ctx, out);
        }
        let sub = self.subagents.entry(key).or_default();
        if sub.finished && !sub.quiet {
            return;
        }
        sub.finished = true;
        sub.quiet = false;
        if sub.started {
            out.push(AgentEvent::new(
                Harness::ClaudeCode,
                sid,
                aid,
                EventKind::SubagentFinished,
                ctx.now_ms,
                EventSource::Transcript,
                format!("claude:{sid}:{aid}:subagent-finished"),
            ));
        }
    }

    /// Remembers who launched which subagent; names subagents that started before their launch line.
    fn record_launches(&mut self, sid: &str, owner: &str, launches: Vec<ChildLaunch>, out: &mut Vec<AgentEvent>) {
        for l in launches {
            let key = (sid.to_string(), l.agent_id.clone());
            let launch = Launch { owner: owner.to_string(), agent_type: l.agent_type, description: l.description };
            if let Some(sub) = self.subagents.get_mut(&key).filter(|s| s.started && !s.named) {
                sub.named = true;
                let (name, agent_type) = subagent_name(&l.agent_id, Some(&launch));
                out.push(AgentEvent {
                    agent_name: Some(name),
                    agent_type,
                    ..AgentEvent::new(
                        Harness::ClaudeCode,
                        sid,
                        &l.agent_id,
                        EventKind::AgentRenamed,
                        out.last().map_or(0, |e| e.ts_ms),
                        EventSource::Transcript,
                        format!("claude:{sid}:{}:launch-name", l.agent_id),
                    )
                });
            }
            self.launches.insert(key, launch);
        }
    }
}

impl HarnessAdapter for ClaudeAdapter {
    fn harness(&self) -> Harness {
        Harness::ClaudeCode
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        self.roots.clone()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_roots)
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.config_dirs.clone()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.refresh_dirs(ctx, out);
        // 1. live registry: new, changed and removed session files
        let mut seen = HashSet::new();
        for dir in self.roots_named("sessions") {
            seen.extend(self.scan_session_dir(&dir, ctx, out));
        }
        let gone: Vec<PathBuf> = self.session_files.keys().filter(|p| !seen.contains(*p)).cloned().collect();
        for path in gone {
            self.session_file_gone(&path, ctx, out);
        }
        // 2. exits the process scan missed, and transcript-only sessions gone quiet
        let ended: Vec<(String, Evidence, EventSource)> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live)
            .filter_map(|(sid, s)| {
                if s.via_file {
                    let alive = s.pid.is_some_and(|pid| ctx.procs.alive(pid, s.proc_start));
                    (!alive).then(|| (sid.clone(), Evidence::Observed, EventSource::Process))
                } else {
                    (ctx.now_ms - s.last_activity_ms > QUIET_END_MS).then(|| (sid.clone(), Evidence::Inferred, EventSource::Transcript))
                }
            })
            .collect();
        for (sid, evidence, source) in ended {
            self.end_session(&sid, source, evidence, ctx, out);
        }
        // 3. every transcript: lines the watcher missed, and new sessions. The walk costs a directory
        // listing and a file check per transcript ever recorded, so with a working watcher it runs
        // on the first pass and then every FULL_SCAN_MS instead of every rescan.
        let full = !self.started
            || !ctx.watcher_active
            // a clock moved backwards must not postpone the walk for hours
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= super::FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            for projects in self.roots_named("projects") {
                for slug in std::fs::read_dir(&projects).into_iter().flatten().flatten() {
                    let entries: Vec<PathBuf> =
                        std::fs::read_dir(slug.path()).into_iter().flatten().flatten().map(|e| e.path()).collect();
                    for path in entries {
                        if path.is_dir() {
                            self.scan_subagents(&path.join("subagents"), ctx, out);
                        } else {
                            self.dispatch(&path, ctx, out);
                        }
                    }
                }
            }
        }
        // 4. running subagents that never reported finishing and went quiet
        let quiet: Vec<(String, String)> = self
            .subagents
            .iter()
            .filter(|((sid, _), s)| s.started && !s.finished && self.is_live(sid) && ctx.now_ms - s.last_activity_ms > QUIET_END_MS)
            .map(|(key, _)| key.clone())
            .collect();
        for (sid, aid) in quiet {
            let sub = self.subagents.get_mut(&(sid.clone(), aid.clone())).expect("listed above");
            sub.finished = true;
            sub.quiet = true;
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::ClaudeCode,
                    &sid,
                    &aid,
                    EventKind::SubagentFinished,
                    ctx.now_ms,
                    EventSource::Transcript,
                    format!("claude:{sid}:{aid}:subagent-quiet:{}", ctx.now_ms),
                )
            });
        }
        self.started = true;
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        // registry files, then main transcripts (they name subagents), then subagents, then meta files;
        // the agent manager keeps a prompt open against lines written before it, whatever the order
        let order = |p: &PathBuf| match classify_path(p) {
            Some(ClaudeFile::Session) => 0,
            Some(ClaudeFile::Main { .. }) => 1,
            Some(ClaudeFile::Sub { .. }) => 2,
            Some(ClaudeFile::Meta { .. }) => 3,
            None => 4,
        };
        let mut paths = paths.to_vec();
        paths.sort_by_key(order);
        for path in paths {
            self.dispatch(&path, ctx, out);
        }
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        let mains = self.sessions.iter().filter(|(_, s)| s.live).map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string()));
        let subs = self
            .subagents
            .iter()
            .filter(|((sid, _), sub)| sub.started && !sub.finished && self.is_live(sid))
            .map(|(key, _)| key.clone());
        mains.chain(subs).collect()
    }

    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for p in diff.started.iter().filter(|p| p.harness == Harness::ClaudeCode) {
            if let Some(dir) = &p.env_config_dir {
                self.add_config_dir(dir.clone(), ctx, out);
            }
        }
        for p in diff.exited.iter().filter(|p| p.harness == Harness::ClaudeCode) {
            let sids: Vec<String> =
                self.sessions.iter().filter(|(_, s)| s.live && s.pid == Some(p.pid)).map(|(sid, _)| sid.clone()).collect();
            for sid in sids {
                self.end_session(&sid, EventSource::Process, Evidence::Observed, ctx, out);
            }
        }
    }
}

/// The subagent's meta file next to its transcript.
fn read_meta(transcript: &Path, aid: &str) -> Option<SubagentMeta> {
    let text = std::fs::read_to_string(transcript.with_file_name(format!("agent-{aid}.meta.json"))).ok()?;
    parse_subagent_meta(&text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_claude_paths() {
        let c = |p: &str| classify_path(Path::new(p));
        assert_eq!(c(r"C:\h\.claude\sessions\4242.json"), Some(ClaudeFile::Session));
        assert_eq!(
            c(r"C:\h\.claude\projects\D--Work-app\s-1.jsonl"),
            Some(ClaudeFile::Main { session_id: "s-1".into() })
        );
        assert_eq!(
            c(r"C:\h\.claude\projects\D--Work-app\s-1\subagents\agent-a7.jsonl"),
            Some(ClaudeFile::Sub { session_id: "s-1".into(), agent_id: "a7".into() })
        );
        assert_eq!(
            c(r"C:\h\.claude\projects\D--Work-app\s-1\subagents\agent-a7.meta.json"),
            Some(ClaudeFile::Meta { session_id: "s-1".into(), agent_id: "a7".into() })
        );
        assert_eq!(c(r"C:\h\.claude\projects\D--Work-app\s-1\tool-results\x.jsonl"), None);
        assert_eq!(c(r"C:\h\.claude\history.jsonl"), None);
        assert_eq!(c(r"C:\h\.claude\sessions\4242.abc.key"), None);
    }
}
