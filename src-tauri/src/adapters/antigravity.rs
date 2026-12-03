//! Google Antigravity adapter (passive): step transcripts under `~/.gemini/antigravity*/brain`.
//!
//! Antigravity keeps one conversation per brain folder:
//! `~/.gemini/antigravity/brain/<conversation>/.system_generated/logs/transcript.jsonl`
//! (app). The IDE and CLI write the same shape below `~/.gemini/antigravity-ide/brain` and
//! `~/.gemini/antigravity-cli/brain`. Each line is one step with `step_index`, `type`, `source`,
//! `status`, `created_at` and optional `tool_calls[].name`. Message content and thinking are never
//! read; only the structural fields above are used.
//!
//! `transcript_full.jsonl` beside the chunked log is a full copy. Exactly one source is read at a
//! time (the chunked log when both exist). If the chunked log appears after the full copy was the
//! only source, the reader switches to it; step keys keep the earlier steps from being ingested
//! twice.
//!
//! There is no live registry. A conversation is live while new complete lines arrive; process
//! presence only says whether its start is observed or inferred, and the exit of the product that
//! owns its surface ends it observed. Ten quiet minutes end it inferred. Old logs found after
//! startup are skipped, never replayed as new agents.

use std::collections::HashMap;
use std::path::{Path, PathBuf};

use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{HarnessAdapter, SourceCtx, quiet_for_ms};
use crate::events::time::parse_rfc3339_ms;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::ProcessDiff;

/// A single step never contributes more tool calls than this.
const MAX_TOOL_CALLS: usize = 16;
/// Surfaces, in the order they are looked for, under `~/.gemini`.
const SURFACES: [&str; 3] = ["antigravity", "antigravity-ide", "antigravity-cli"];

/// The transcript surface. The app and IDE share the `antigravity` product process; the CLI has
/// its own `antigravity_cli` process. Surfaces are never split by guesswork beyond that.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
enum Surface {
    #[default]
    App,
    Ide,
    Cli,
}

impl Surface {
    fn of(path: &Path, gemini: &Path) -> Option<Surface> {
        let relative = path.strip_prefix(gemini).ok()?;
        match relative.components().next()?.as_os_str().to_str()? {
            "antigravity" => Some(Surface::App),
            "antigravity-ide" => Some(Surface::Ide),
            "antigravity-cli" => Some(Surface::Cli),
            _ => None,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Surface::App => "app",
            Surface::Ide => "ide",
            Surface::Cli => "cli",
        }
    }

    /// The one verified product process that proves this surface is running.
    fn product(self) -> &'static str {
        match self {
            Surface::Cli => "antigravity_cli",
            Surface::App | Surface::Ide => "antigravity",
        }
    }
}

#[derive(Debug, Default)]
struct Session {
    live: bool,
    surface: Surface,
    last_activity_ms: i64,
    /// Set by an observed exit: older lines never bring the conversation back.
    ended_at_ms: Option<i64>,
}

pub struct AntigravityAdapter {
    /// `~/.gemini`, the parent of the three allowed brain roots.
    gemini: PathBuf,
    started: bool,
    /// Top-level `antigravity` app/IDE processes from the latest scan; presence only.
    app_procs: usize,
    /// Top-level `antigravity_cli` processes from the latest scan; presence only.
    cli_procs: usize,
    sessions: HashMap<String, Session>,
    /// When every brain folder was last walked (fallback for missed watcher events).
    last_full_scan_ms: i64,
}

impl AntigravityAdapter {
    pub fn new(home: &Path) -> Self {
        AntigravityAdapter {
            gemini: home.join(".gemini"),
            started: false,
            app_procs: 0,
            cli_procs: 0,
            sessions: HashMap::new(),
            last_full_scan_ms: 0,
        }
    }

    /// Existing brain roots only; watching a missing folder is never useful.
    fn roots(&self) -> Vec<PathBuf> {
        SURFACES
            .iter()
            .map(|surface| self.gemini.join(surface).join("brain"))
            .filter(|root| root.is_dir())
            .collect()
    }

    /// The one transcript to read for a conversation folder: chunked first, full copy second.
    fn source_for(dir: &Path) -> Option<PathBuf> {
        let logs = dir.join(".system_generated").join("logs");
        let chunked = logs.join("transcript.jsonl");
        if chunked.is_file() {
            return Some(chunked);
        }
        let full = logs.join("transcript_full.jsonl");
        full.is_file().then_some(full)
    }

    /// `antigravity:<surface>:<conversation>` and its surface for an allowed brain transcript.
    fn session_id(&self, path: &Path) -> Option<(String, Surface)> {
        let conversation = conversation_id(path)?;
        let surface = Surface::of(path, &self.gemini)?;
        Some((format!("antigravity:{}:{conversation}", surface.label()), surface))
    }

    /// Whether the product that owns `surface` is running now.
    fn product_running(&self, surface: Surface) -> bool {
        match surface.product() {
            "antigravity_cli" => self.cli_procs > 0,
            _ => self.app_procs > 0,
        }
    }

    /// Every conversation transcript under the existing roots, sorted for a stable walk.
    fn transcripts(&self) -> Vec<PathBuf> {
        let mut out = Vec::new();
        for root in self.roots() {
            for entry in std::fs::read_dir(&root).into_iter().flatten().flatten() {
                let dir = entry.path();
                if dir.is_dir()
                    && let Some(path) = Self::source_for(&dir)
                {
                    out.push(path);
                }
            }
        }
        out.sort();
        out
    }

    /// Walks every conversation now. Used at startup, on the fallback interval, and when a product
    /// starts so a transcript created while the watcher was active is not missed for up to a minute.
    fn walk(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for path in self.transcripts() {
            self.read_transcript(&path, ctx, out);
        }
    }

    /// Reads new complete lines of one transcript. `skip_to_end` records history without parsing it.
    fn read_transcript(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some((sid, surface)) = self.session_id(path) else { return };
        if !self.sessions.contains_key(&sid) {
            let quiet = quiet_for_ms(path);
            // At startup history is read only when the product that owns this surface runs and
            // the file is fresh. Later, an unseen transcript older than the quiet window is
            // history too.
            if (!self.started && (!self.product_running(surface) || quiet > QUIET_END_MS)) || (self.started && quiet > QUIET_END_MS) {
                let _ = ctx.tailer.skip_to_end(path);
                return;
            }
        }
        let lines = ctx.tailer.read_new_lines(path).unwrap_or_default();
        if lines.is_empty() {
            return;
        }
        let mut events = Vec::new();
        for line in &lines {
            events.extend(parse_line(&sid, line));
        }
        if events.is_empty() {
            return;
        }
        // A file can look fresh while every step is old (a copy, a migration, a clock reset).
        let newest = events.iter().map(|e| e.ts_ms).max().unwrap_or(i64::MIN);
        if !self.sessions.contains_key(&sid) && newest < ctx.now_ms - QUIET_END_MS {
            return;
        }
        let session = self.sessions.entry(sid.clone()).or_default();
        if session.ended_at_ms.is_some_and(|end| !events.iter().any(|e| e.ts_ms > end)) {
            return;
        }
        let first = !session.live;
        session.live = true;
        session.surface = surface;
        session.last_activity_ms = ctx.now_ms;
        session.ended_at_ms = None;
        if first {
            let ts = events.first().map_or(ctx.now_ms, |e| e.ts_ms);
            let evidence = if self.product_running(surface) { Evidence::Observed } else { Evidence::Inferred };
            out.push(AgentEvent {
                evidence,
                agent_name: Some("Antigravity".to_string()),
                ..event(&sid, EventKind::SessionStarted, format!("started:{ts}"), ts)
            });
        }
        out.extend(events);
    }

    /// Refreshes process presence and ends only the surfaces whose product exited. Returns true
    /// when a product process started, so the caller can walk now instead of waiting for a rescan.
    fn sync_processes(&mut self, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> bool {
        let app = ctx.procs.product_processes("antigravity").len();
        let cli = ctx.procs.product_processes("antigravity_cli").len();
        let app_started = self.app_procs == 0 && app > 0;
        let cli_started = self.cli_procs == 0 && cli > 0;
        if self.app_procs > 0 && app == 0 {
            // The app and IDE share this product; when it exits, both surfaces end together.
            self.end_live(|s| s.surface != Surface::Cli, EventSource::Process, Evidence::Observed, true, ctx.now_ms, out);
        }
        if self.cli_procs > 0 && cli == 0 {
            self.end_live(|s| s.surface == Surface::Cli, EventSource::Process, Evidence::Observed, true, ctx.now_ms, out);
        }
        self.app_procs = app;
        self.cli_procs = cli;
        app_started || cli_started
    }

    /// Ends every live conversation chosen by `pick` with the given evidence.
    fn end_live(
        &mut self,
        pick: impl Fn(&Session) -> bool,
        source: EventSource,
        evidence: Evidence,
        blocks_older: bool,
        now_ms: i64,
        out: &mut Vec<AgentEvent>,
    ) {
        let ended: Vec<String> = self.sessions.iter().filter(|(_, s)| s.live && pick(s)).map(|(sid, _)| sid.clone()).collect();
        for sid in ended {
            if let Some(session) = self.sessions.get_mut(&sid) {
                session.live = false;
                if blocks_older {
                    session.ended_at_ms = Some(now_ms);
                }
                out.push(AgentEvent {
                    evidence,
                    source,
                    ..event(&sid, EventKind::SessionEnded, format!("ended:{now_ms}"), now_ms)
                });
            }
        }
    }

    /// A conversation with no new line for the quiet window ends inferred; a new line revives it.
    fn end_quiet(&mut self, now_ms: i64, out: &mut Vec<AgentEvent>) {
        let ended: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live && now_ms - s.last_activity_ms > QUIET_END_MS)
            .map(|(sid, _)| sid.clone())
            .collect();
        for sid in ended {
            if let Some(session) = self.sessions.get_mut(&sid) {
                session.live = false;
                out.push(AgentEvent {
                    evidence: Evidence::Inferred,
                    ..event(&sid, EventKind::SessionEnded, format!("ended:{now_ms}"), now_ms)
                });
            }
        }
    }
}

/// `.../<brain>/<conversation>/.system_generated/logs/transcript.jsonl`.
fn conversation_id(path: &Path) -> Option<String> {
    let name = path.file_name()?.to_str()?;
    if name != "transcript.jsonl" && name != "transcript_full.jsonl" {
        return None;
    }
    let logs = path.parent()?;
    if logs.file_name()? != "logs" {
        return None;
    }
    let generated = logs.parent()?;
    if generated.file_name()? != ".system_generated" {
        return None;
    }
    generated.parent()?.file_name()?.to_str().map(str::to_owned)
}

fn event(sid: &str, kind: EventKind, key: String, ts_ms: i64) -> AgentEvent {
    AgentEvent::new(Harness::Generic, sid, MAIN_AGENT, kind, ts_ms, EventSource::Transcript, format!("{sid}:{key}"))
}

/// Events of one step. Only structural fields are read; `content` and `thinking` are never touched.
fn parse_line(sid: &str, line: &str) -> Vec<AgentEvent> {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Vec::new() };
    let (Some(step), Some(step_type), Some(ts)) = (
        v.get("step_index").and_then(Value::as_u64),
        v.get("type").and_then(Value::as_str),
        v.get("created_at").and_then(Value::as_str).and_then(parse_rfc3339_ms),
    ) else {
        return Vec::new();
    };
    let status = v.get("status").and_then(Value::as_str).unwrap_or_default();
    let source = v.get("source").and_then(Value::as_str).unwrap_or_default();
    match step_type {
        // Human input only: Antigravity also writes injected CONTEXT as USER_INPUT/SYSTEM.
        "USER_INPUT" if source == "USER_EXPLICIT" => {
            vec![event(sid, EventKind::PromptSubmitted, format!("step:{step}:prompt"), ts)]
        }
        "PLANNER_RESPONSE" => {
            let calls = v.get("tool_calls").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
            if calls.is_empty() {
                if status == "ERROR" {
                    return vec![AgentEvent {
                        state: Some(AgentState::Error),
                        ..event(sid, EventKind::StatusChanged, format!("step:{step}:error"), ts)
                    }];
                }
                // A planner answer is terminal only when Antigravity says DONE. Absent, PENDING
                // and RUNNING steps are still in flight and must not complete the turn.
                if status != "DONE" {
                    return Vec::new();
                }
                return vec![AgentEvent {
                    evidence: Evidence::Inferred,
                    ..event(sid, EventKind::TurnCompleted, format!("step:{step}:turn-end"), ts)
                }];
            }
            let mut out = Vec::new();
            for (index, call) in calls.iter().take(MAX_TOOL_CALLS).enumerate() {
                let Some(raw) = call.get("name").and_then(Value::as_str) else { continue };
                let name = safe_tool_name(raw);
                if name.is_empty() {
                    continue;
                }
                let (state, evidence) = call_state(&name);
                out.push(AgentEvent {
                    state: Some(state),
                    evidence,
                    status: Some(ActivityStatus::Started),
                    tool_name: Some(name),
                    target: None,
                    ..event(sid, EventKind::ToolStarted, format!("step:{step}:tool:{index}:start"), ts)
                });
            }
            out
        }
        // Bookkeeping, injected context, and a full re-send of earlier history: not new activity.
        "CHECKPOINT" | "CONVERSATION_HISTORY" => Vec::new(),
        other => tool_result(sid, step, other, status, ts),
    }
}

/// A tool-result step is a structural completion; its type names the tool.
fn tool_result(sid: &str, step: u64, raw_type: &str, status: &str, ts: i64) -> Vec<AgentEvent> {
    let name = raw_type.to_ascii_lowercase();
    let Some(state) = result_state(&name) else { return Vec::new() };
    let (kind, status) = match status {
        "DONE" => (EventKind::ToolFinished, ActivityStatus::Succeeded),
        "ERROR" => (EventKind::ToolFailed, ActivityStatus::Failed),
        _ => return Vec::new(),
    };
    let tool = safe_tool_name(&name);
    vec![AgentEvent {
        state: Some(state),
        status: Some(status),
        tool_name: Some(tool),
        target: None,
        ..event(sid, kind, format!("step:{step}:result"), ts)
    }]
}

/// State implied by a tool call name. Unknown tools are processing, and inferred.
fn call_state(name: &str) -> (AgentState, Evidence) {
    match name {
        "run_command" | "run_shell_command" | "exec_command" | "command_status" => (AgentState::Executing, Evidence::Observed),
        "view_file" | "read_file" | "list_dir" | "list_directory" | "search" | "grep" | "glob" => (AgentState::Reading, Evidence::Observed),
        "write_file" | "edit_file" | "replace_file_content" | "apply_patch" | "code_action" => (AgentState::Coding, Evidence::Observed),
        "web_search" | "browse" | "fetch_url" => (AgentState::Researching, Evidence::Observed),
        _ => (AgentState::Processing, Evidence::Inferred),
    }
}

/// State implied by a tool-result step type; None when the step is not a tool result.
fn result_state(name: &str) -> Option<AgentState> {
    Some(match name {
        "view_file" | "read_file" | "list_dir" | "list_directory" | "search" | "grep" | "glob" => AgentState::Reading,
        "run_command" | "command_status" | "exec_command" => AgentState::Executing,
        "code_action" | "write_file" | "edit_file" | "replace_file_content" | "apply_patch" => AgentState::Coding,
        "web_search" | "browse" | "fetch_url" => AgentState::Researching,
        "mcp_tool" | "call_mcp_tool" => AgentState::Processing,
        _ => return None,
    })
}

/// A tool name safe to store: lower case, letters/digits/`_`/`-`/`.`, at most 64 characters.
fn safe_tool_name(raw: &str) -> String {
    raw.to_ascii_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
        .take(64)
        .collect()
}

impl HarnessAdapter for AntigravityAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        self.roots()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        Vec::new()
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.roots()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.sync_processes(ctx, out);
        let full = !self.started
            || !ctx.watcher_active
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= super::FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            self.walk(ctx, out);
        }
        self.end_quiet(ctx.now_ms, out);
        self.started = true;
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        // A product start may have created a transcript the watcher did not report yet.
        if self.sync_processes(ctx, out) {
            self.walk(ctx, out);
        }
        for path in paths {
            if self.session_id(path).is_none() {
                continue;
            }
            // Read only the source chosen for this conversation, never both copies.
            let Some(dir) = path.parent().and_then(Path::parent).and_then(Path::parent) else { continue };
            let Some(source) = Self::source_for(dir) else { continue };
            if source == *path {
                self.read_transcript(path, ctx, out);
            }
        }
    }

    fn on_process(&mut self, _diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if self.sync_processes(ctx, out) {
            self.walk(ctx, out);
        }
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.sessions
            .iter()
            .filter(|(_, s)| s.live)
            .map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string()))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use std::io::Write;
    use std::path::PathBuf;

    use super::*;
    use crate::monitor::pipeline::Pipeline;
    use crate::monitor::process::{ProductProcess, ProcessQuery};
    use crate::events::{AgentView, EventKind};
    use crate::storage::Db;

    /// 2026-12-03T12:00:00Z, the test clock (the same instant as the fixtures).
    const NOW: i64 = 1_796_299_200_000;

    struct NoProcs;

    impl ProcessQuery for NoProcs {
        fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
            false
        }
    }

    struct Procs {
        app: Vec<ProductProcess>,
        cli: Vec<ProductProcess>,
    }

    impl ProcessQuery for Procs {
        fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
            false
        }

        fn product_processes(&self, product: &str) -> &[ProductProcess] {
            match product {
                "antigravity" => &self.app,
                "antigravity_cli" => &self.cli,
                _ => &[],
            }
        }
    }

    fn proc(pid: u32) -> ProductProcess {
        ProductProcess { pid, start_unix_s: 0, cwd: None, config_dir: None }
    }

    fn one() -> Procs {
        Procs { app: vec![proc(7)], cli: Vec::new() }
    }

    fn both() -> Procs {
        Procs { app: vec![proc(7)], cli: vec![proc(8)] }
    }

    struct Env {
        home: tempfile::TempDir,
        db: tempfile::TempDir,
    }

    impl Env {
        fn new() -> Env {
            Env { home: tempfile::tempdir().unwrap(), db: tempfile::tempdir().unwrap() }
        }

        fn dir(&self, surface: &str, conversation: &str) -> PathBuf {
            self.home.path().join(".gemini").join(surface).join("brain").join(conversation)
        }

        fn transcript(&self, surface: &str, conversation: &str, lines: &str) -> PathBuf {
            let logs = self.dir(surface, conversation).join(".system_generated").join("logs");
            std::fs::create_dir_all(&logs).unwrap();
            let path = logs.join("transcript.jsonl");
            // Real transcripts append complete lines; always end the fixture on a newline.
            std::fs::write(&path, format!("{lines}\n")).unwrap();
            path
        }

        fn pipeline(&self) -> Pipeline {
            Pipeline::new(
                Db::open(&self.db.path().join("t.db")).unwrap(),
                vec![Box::new(AntigravityAdapter::new(self.home.path()))],
            )
            .unwrap()
        }

        fn events(&self) -> Vec<AgentEvent> {
            Db::open(&self.db.path().join("t.db")).unwrap().recent_events(1_000).unwrap()
        }
    }

    fn step(index: u64, step_type: &str, source: &str, status: &str, tools: &str) -> String {
        format!(
            r#"{{"step_index":{index},"type":"{step_type}","source":"{source}","status":"{status}","created_at":"2026-12-03T12:00:00Z"{tools}}}"#
        )
    }

    fn prompt(index: u64) -> String {
        step(index, "USER_INPUT", "USER_EXPLICIT", "DONE", "")
    }

    fn call(index: u64, name: &str, args: &str) -> String {
        format!(
            r#"{{"step_index":{index},"type":"PLANNER_RESPONSE","source":"MODEL","status":"DONE","created_at":"2026-12-03T12:00:00Z","tool_calls":[{{"name":"{name}","args":{args}}}]}}"#
        )
    }

    fn result(index: u64, step_type: &str, status: &str) -> String {
        step(index, step_type, "MODEL", status, "")
    }

    fn key(conversation: &str) -> String {
        surface_key("app", conversation)
    }

    fn surface_key(surface: &str, conversation: &str) -> String {
        format!("generic:antigravity:{surface}:{conversation}:main")
    }

    fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
        p.manager().lock().unwrap().get(key).cloned()
    }

    #[test]
    fn a_fresh_transcript_with_an_antigravity_process_starts_live() {
        let env = Env::new();
        let lines = [prompt(0), call(1, "run_command", r#"{"CommandLine":"npm test"}"#), result(2, "RUN_COMMAND", "DONE")].join("\n");
        env.transcript("antigravity", "c1", &lines);
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        let a = agent(&p, &key("c1")).expect("a running Antigravity session appears");
        assert_eq!(a.harness, Harness::Generic);
        assert_eq!(a.title.as_deref(), Some("Antigravity"), "no prompt text becomes the title");
        assert_eq!(a.evidence, Evidence::Observed, "a process plus transcript is observed");
        let events = env.events();
        let kinds: Vec<EventKind> = events.iter().map(|e| e.kind).collect();
        assert!(kinds.contains(&EventKind::SessionStarted));
        assert!(kinds.contains(&EventKind::PromptSubmitted));
        assert!(kinds.contains(&EventKind::ToolStarted));
        assert!(kinds.contains(&EventKind::ToolFinished));
        let finished = events.iter().find(|e| e.kind == EventKind::ToolFinished).unwrap();
        assert_eq!((finished.state, finished.status), (Some(AgentState::Executing), Some(ActivityStatus::Succeeded)));
    }

    #[test]
    fn an_old_transcript_without_a_process_is_history() {
        let env = Env::new();
        env.transcript("antigravity", "c1", &prompt(0));
        let mut p = env.pipeline();
        p.rescan(&NoProcs, NOW);
        assert!(p.manager().lock().unwrap().snapshot().is_empty());
        assert!(env.events().is_empty(), "history is skipped, not stored");
    }

    #[test]
    fn a_stale_transcript_found_after_startup_is_not_replayed() {
        let env = Env::new();
        let fresh = [prompt(0), result(1, "VIEW_FILE", "DONE")].join("\n");
        env.transcript("antigravity", "live", &fresh);
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        assert!(agent(&p, &key("live")).is_some());

        let old = step(0, "USER_INPUT", "USER_EXPLICIT", "DONE", "").replace("2026-12-03T12:00:00Z", "2026-12-02T12:00:00Z");
        env.transcript("antigravity", "old", &old);
        p.rescan(&one(), NOW);
        assert!(agent(&p, &key("old")).is_none(), "an old unseen conversation stays history");
    }

    #[test]
    fn a_process_exit_ends_a_live_session_observed() {
        let env = Env::new();
        env.transcript("antigravity", "c1", &prompt(0));
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        assert!(agent(&p, &key("c1")).is_some());
        p.on_process(&ProcessDiff::default(), &NoProcs, NOW + 1_000);
        assert_eq!(agent(&p, &key("c1")).unwrap().state, AgentState::Disconnected);
        let ended = env.events().into_iter().find(|e| e.kind == EventKind::SessionEnded).unwrap();
        assert_eq!(ended.evidence, Evidence::Observed);
        assert_eq!(ended.source, EventSource::Process);
    }

    #[test]
    fn ten_quiet_minutes_end_a_session_inferred() {
        let env = Env::new();
        env.transcript("antigravity", "c1", &prompt(0));
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        p.rescan(&one(), NOW + QUIET_END_MS + 1);
        let ended = env.events().into_iter().find(|e| e.kind == EventKind::SessionEnded).unwrap();
        assert_eq!(ended.evidence, Evidence::Inferred);
        assert_eq!(ended.source, EventSource::Transcript);
    }

    #[test]
    fn the_full_copy_is_never_read_beside_the_chunked_log() {
        let env = Env::new();
        let chunked = env.transcript("antigravity", "c1", &prompt(0));
        let full = env.dir("antigravity", "c1").join(".system_generated/logs/transcript_full.jsonl");
        std::fs::write(&full, call(1, "view_file", "{}")).unwrap();
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        let before = env.events().len();
        p.on_paths(&[full.clone(), chunked], &one(), NOW + 1_000);
        assert_eq!(env.events().len(), before, "the full copy adds no events");
        let prompts = env.events().into_iter().filter(|e| e.kind == EventKind::PromptSubmitted).count();
        assert_eq!(prompts, 1);
    }

    #[test]
    fn injected_user_context_is_not_a_prompt() {
        let env = Env::new();
        let injected = step(0, "USER_INPUT", "SYSTEM", "DONE", "");
        env.transcript("antigravity", "c1", &injected);
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        assert!(agent(&p, &key("c1")).is_none(), "only USER_EXPLICIT input starts a turn");
    }

    #[test]
    fn a_planner_answer_without_tools_completes_the_turn() {
        let env = Env::new();
        env.transcript("antigravity", "c1", &prompt(0));
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        let lines = step(1, "PLANNER_RESPONSE", "MODEL", "DONE", "");
        let path = env.dir("antigravity", "c1").join(".system_generated/logs/transcript.jsonl");
        let mut f = std::fs::OpenOptions::new().append(true).open(&path).unwrap();
        writeln!(f, "{lines}").unwrap();
        p.on_paths(&[path], &one(), NOW + 1_000);
        assert!(env.events().iter().any(|e| e.kind == EventKind::TurnCompleted));
    }

    #[test]
    fn a_tool_error_is_failed_and_content_is_never_stored() {
        let env = Env::new();
        let secret = "PROMPT-CONTENT-MUST-NOT-BE-STORED";
        let lines = [
            format!(r#"{{"step_index":0,"type":"USER_INPUT","source":"USER_EXPLICIT","status":"DONE","created_at":"2026-12-03T12:00:00Z","content":"{secret}"}}"#),
            format!(r#"{{"step_index":1,"type":"RUN_COMMAND","source":"MODEL","status":"ERROR","created_at":"2026-12-03T12:00:00Z","content":"{secret}"}}"#),
        ]
        .join("\n");
        env.transcript("antigravity", "c1", &lines);
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        let stored = env.events();
        let failed = stored.iter().find(|e| e.kind == EventKind::ToolFailed).expect("the error status is a failed tool");
        assert_eq!(failed.status, Some(ActivityStatus::Failed));
        assert_eq!(failed.state, Some(AgentState::Executing));
        let dump = format!("{stored:?}");
        assert!(!dump.contains(secret), "content and thinking never enter events");
    }

    #[test]
    fn app_ide_and_cli_roots_keep_separate_identities() {
        let env = Env::new();
        env.transcript("antigravity", "same", &prompt(0));
        env.transcript("antigravity-ide", "same", &prompt(1));
        env.transcript("antigravity-cli", "same", &prompt(2));
        let mut p = env.pipeline();
        p.rescan(&both(), NOW);
        for (surface, conversation) in [("app", "same"), ("ide", "same"), ("cli", "same")] {
            let key = format!("generic:antigravity:{surface}:{conversation}:main");
            assert!(agent(&p, &key).is_some(), "{surface} has its own conversation identity");
        }
    }

    #[test]
    fn a_dropped_tool_call_name_is_not_stored() {
        let env = Env::new();
        let line = r#"{"step_index":0,"type":"PLANNER_RESPONSE","source":"MODEL","status":"DONE","created_at":"2026-12-03T12:00:00Z","tool_calls":[{"name":"bad tool!/name","args":{}}]}"#;
        env.transcript("antigravity", "c1", line);
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        let started = env.events().into_iter().find(|e| e.kind == EventKind::ToolStarted).unwrap();
        assert_eq!(started.tool_name.as_deref(), Some("badtoolname"));
    }

    #[test]
    fn a_path_outside_the_allowed_roots_is_ignored() {
        let env = Env::new();
        let outside = env.home.path().join("elsewhere/.system_generated/logs/transcript.jsonl");
        std::fs::create_dir_all(outside.parent().unwrap()).unwrap();
        std::fs::write(&outside, prompt(0)).unwrap();
        let mut p = env.pipeline();
        p.on_paths(&[outside], &one(), NOW);
        assert!(env.events().is_empty());
    }

    #[test]
    fn a_planner_answer_completes_only_on_terminal_success() {
        for status in ["", "PENDING", "RUNNING"] {
            let line = step(1, "PLANNER_RESPONSE", "MODEL", status, "");
            let events = parse_line("x", &line);
            assert!(
                !events.iter().any(|e| e.kind == EventKind::TurnCompleted),
                "status {status:?} is still in flight"
            );
        }
        let done = parse_line("x", &step(1, "PLANNER_RESPONSE", "MODEL", "DONE", ""));
        assert!(done.iter().any(|e| e.kind == EventKind::TurnCompleted));
        let error = parse_line("x", &step(1, "PLANNER_RESPONSE", "MODEL", "ERROR", ""));
        assert!(error.iter().any(|e| e.kind == EventKind::StatusChanged && e.state == Some(AgentState::Error)));
        assert!(!error.iter().any(|e| e.kind == EventKind::TurnCompleted));
    }

    #[test]
    fn a_cli_exit_does_not_end_a_live_ide_session() {
        let env = Env::new();
        env.transcript("antigravity-ide", "ide1", &prompt(0));
        env.transcript("antigravity-cli", "cli1", &prompt(1));
        let mut p = env.pipeline();
        p.rescan(&both(), NOW);
        assert!(agent(&p, &surface_key("ide", "ide1")).is_some());
        assert!(agent(&p, &surface_key("cli", "cli1")).is_some());

        // The CLI exits; the app/IDE product is still running.
        p.on_process(&ProcessDiff::default(), &one(), NOW + 1_000);
        assert_ne!(agent(&p, &surface_key("ide", "ide1")).unwrap().state, AgentState::Disconnected);
        assert_eq!(agent(&p, &surface_key("cli", "cli1")).unwrap().state, AgentState::Disconnected);
        let ended = env.events().into_iter().find(|e| e.kind == EventKind::SessionEnded).unwrap();
        assert_eq!(ended.session_id, "antigravity:cli:cli1");
        assert_eq!((ended.source, ended.evidence), (EventSource::Process, Evidence::Observed));
    }

    #[test]
    fn a_cli_transcript_needs_the_cli_product_for_an_observed_start() {
        let env = Env::new();
        env.transcript("antigravity-cli", "cli1", &prompt(0));
        let mut p = env.pipeline();
        // Only the app/IDE product runs: a CLI transcript is history, not an observed CLI session.
        p.rescan(&one(), NOW);
        assert!(agent(&p, &surface_key("cli", "cli1")).is_none());
    }

    #[test]
    fn a_product_start_walks_a_new_transcript_while_the_watcher_is_active() {
        let env = Env::new();
        let mut p = env.pipeline();
        p.set_watcher_active(true);
        p.rescan(&NoProcs, NOW);
        // The transcript appears after startup; the watcher is active, but the process start is
        // the first thing that proves this conversation is live.
        env.transcript("antigravity", "late", &prompt(0));
        p.on_process(&ProcessDiff::default(), &one(), NOW + 1_000);
        assert!(agent(&p, &key("late")).is_some(), "a product start walks the roots now");
    }

    #[test]
    fn a_chunked_log_appearing_after_the_full_copy_does_not_duplicate_steps() {
        let env = Env::new();
        let logs = env.dir("antigravity", "c1").join(".system_generated").join("logs");
        std::fs::create_dir_all(&logs).unwrap();
        let full = logs.join("transcript_full.jsonl");
        std::fs::write(&full, format!("{}\n{}\n", prompt(0), result(1, "VIEW_FILE", "DONE"))).unwrap();
        let mut p = env.pipeline();
        p.rescan(&one(), NOW);
        assert_eq!(env.events().iter().filter(|e| e.kind == EventKind::PromptSubmitted).count(), 1);

        // The live chunked log appears later and contains the same first two steps plus a new one.
        let chunked = env.transcript(
            "antigravity",
            "c1",
            &[prompt(0), result(1, "VIEW_FILE", "DONE"), result(2, "LIST_DIRECTORY", "DONE")].join("\n"),
        );
        p.on_paths(&[chunked], &one(), NOW + 1_000);
        let events = env.events();
        assert_eq!(events.iter().filter(|e| e.kind == EventKind::PromptSubmitted).count(), 1, "no duplicate prompt");
        assert_eq!(
            events.iter().filter(|e| e.kind == EventKind::ToolFinished && e.tool_name.as_deref() == Some("view_file")).count(),
            1,
            "the shared first tool result is deduped"
        );
        assert!(
            events.iter().any(|e| e.kind == EventKind::ToolFinished && e.tool_name.as_deref() == Some("list_directory")),
            "the step that exists only in the chunked log is ingested"
        );
    }
}
