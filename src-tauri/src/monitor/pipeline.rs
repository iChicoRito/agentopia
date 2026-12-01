//! Sources -> adapters -> dedupe + store -> agent manager -> UI output.
//! No threads or timers here: tests drive it step by step, the runtime calls it on a schedule.

use std::collections::{BTreeSet, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use crate::adapters::{HarnessAdapter, SourceCtx};
use crate::agents::AgentManager;
use crate::events::{AgentEvent, AgentState, AgentView, EventKind, EventSource, Evidence, Harness, MAIN_AGENT, session_key};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::process::{ProcessDiff, ProcessQuery};
use crate::monitor::tailer::Tailer;
use crate::storage::{Db, SessionRow};

/// Events older than this when processed are history: stored, applied, but not shown in the live feed.
pub const FRESH_MS: i64 = 30_000;

/// One batch for the UI.
#[derive(Debug, Default)]
pub struct Output {
    pub seq: u64,
    pub agents: Vec<AgentView>,
    pub removed: Vec<String>,
    pub events: Vec<AgentEvent>,
}

pub struct Pipeline {
    db: Db,
    manager: Arc<Mutex<AgentManager>>,
    seq: Arc<AtomicU64>,
    tailer: Tailer,
    adapters: Vec<Box<dyn HarnessAdapter>>,
    changed: BTreeSet<String>,
    removed: BTreeSet<String>,
    fresh: Vec<AgentEvent>,
    /// Agents loaded from the last run, checked once against what is running after startup recovery.
    restored: HashSet<String>,
    /// Harnesses the user turned off: their adapters keep their state, their events are dropped.
    disabled: HashSet<Harness>,
    /// Agents ended by turning their harness off, brought back if still running when it is turned on.
    parked: Vec<AgentView>,
    /// The runtime watches files: a rescan can skip its full walk between the periodic glances.
    watcher_active: bool,
}

impl Pipeline {
    /// Restores live agents and file cursors saved by the previous run.
    pub fn new(db: Db, adapters: Vec<Box<dyn HarnessAdapter>>) -> anyhow::Result<Pipeline> {
        let mut manager = AgentManager::new();
        // Agents that come back keep their codename and colour (resumed sessions, Follow switched on again).
        manager.remember(db.agent_identities(None)?);
        manager.restore(db.live_agents()?);
        Ok(Pipeline {
            tailer: Tailer::new(db.load_cursors()?),
            restored: manager.snapshot().into_iter().map(|v| v.key).collect(),
            db,
            manager: Arc::new(Mutex::new(manager)),
            seq: Arc::new(AtomicU64::new(0)),
            adapters,
            changed: BTreeSet::new(),
            removed: BTreeSet::new(),
            fresh: Vec::new(),
            disabled: HashSet::new(),
            parked: Vec::new(),
            watcher_active: false,
        })
    }

    /// Told by the runtime once the file watcher started (or failed to).
    pub fn set_watcher_active(&mut self, active: bool) {
        self.watcher_active = active;
    }

    pub fn manager(&self) -> Arc<Mutex<AgentManager>> {
        self.manager.clone()
    }

    pub fn seq(&self) -> Arc<AtomicU64> {
        self.seq.clone()
    }

    pub fn harnesses(&self) -> Vec<&'static str> {
        self.adapters.iter().map(|a| a.harness().as_str()).collect()
    }

    pub fn watch_roots(&self) -> Vec<PathBuf> {
        self.adapters.iter().flat_map(|a| a.watch_roots()).collect()
    }

    pub fn take_new_roots(&mut self) -> Vec<PathBuf> {
        self.adapters.iter_mut().flat_map(|a| a.take_new_roots()).collect()
    }

    pub fn config_dirs(&self) -> Vec<PathBuf> {
        self.adapters.iter().flat_map(|a| a.config_dirs()).collect()
    }

    /// The config folders one harness's adapter uses.
    pub fn config_dirs_of(&self, harness: crate::events::Harness) -> Vec<PathBuf> {
        self.adapters.iter().filter(|a| a.harness() == harness).flat_map(|a| a.config_dirs()).collect()
    }

    pub fn rescan(&mut self, procs: &dyn ProcessQuery, now_ms: i64) {
        self.with_adapters(procs, now_ms, |a, ctx, out| a.rescan(ctx, out));
        if !self.restored.is_empty() {
            self.end_restored_agents_not_running(now_ms);
        }
    }

    pub fn on_paths(&mut self, paths: &[PathBuf], procs: &dyn ProcessQuery, now_ms: i64) {
        self.with_adapters(procs, now_ms, |a, ctx, out| a.on_paths_changed(paths, ctx, out));
    }

    pub fn on_process(&mut self, diff: &ProcessDiff, procs: &dyn ProcessQuery, now_ms: i64) {
        self.with_adapters(procs, now_ms, |a, ctx, out| a.on_process(diff, ctx, out));
    }

    /// The user chose a color for one agent: saved with its view and sent in the next batch.
    pub fn set_color(&mut self, key: &str, color: u8) {
        let manager = self.manager.clone();
        let mut manager = lock(&manager);
        if manager.set_color(key, color) {
            self.save_agent(&manager, key);
            self.changed.insert(key.to_string());
        }
    }

    /// Reads on the files whose last read stopped at the tailer's budget (the runtime calls this
    /// every 100 ms), so a large unread file is read in bounded rounds.
    pub fn read_pending(&mut self, procs: &dyn ProcessQuery, now_ms: i64) {
        let paths = self.tailer.take_pending();
        if !paths.is_empty() {
            self.on_paths(&paths, procs, now_ms);
        }
    }

    #[cfg(test)]
    pub fn set_read_budget(&mut self, bytes: usize) {
        let tailer = std::mem::replace(&mut self.tailer, Tailer::new(std::collections::HashMap::new()));
        self.tailer = tailer.with_budget(bytes);
    }

    pub fn is_enabled(&self, harness: Harness) -> bool {
        !self.disabled.contains(&harness)
    }

    /// Turns a harness off (its live agents end, inferred; its events are dropped from now on) or
    /// on again (agents it ended that are still running come back, inferred).
    /// `running`: the harness processes running now (Other tools' presence agents come from them).
    pub fn set_enabled(&mut self, harness: Harness, enabled: bool, running: &[crate::monitor::process::ProcInfo], now_ms: i64) {
        let event = |v: &AgentView, kind: EventKind, why: &str| AgentEvent {
            evidence: Evidence::Inferred,
            ..AgentEvent::new(harness, &v.session_id, &v.agent_id, kind, now_ms, EventSource::Process, format!("{}:{why}:{now_ms}", v.key))
        };
        let events: Vec<AgentEvent> = if enabled {
            if !self.disabled.remove(&harness) {
                return;
            }
            let running: HashSet<(String, String)> =
                self.adapters.iter().filter(|a| a.harness() == harness).flat_map(|a| a.live_agents()).collect();
            let (back, others): (Vec<AgentView>, Vec<AgentView>) = std::mem::take(&mut self.parked).into_iter().partition(|v| v.harness == harness);
            self.parked = others;
            back.iter()
                .filter(|v| running.contains(&(v.session_id.clone(), v.agent_id.clone())))
                .map(|v| {
                    let main = v.agent_id == MAIN_AGENT;
                    let prefix = format!("{}:{}:", harness.as_str(), v.session_id);
                    AgentEvent {
                        parent_agent_id: v.parent_key.as_deref().and_then(|k| k.strip_prefix(&prefix)).map(str::to_owned),
                        // The harness's own name: the codename is kept by the manager's identity memory.
                        agent_name: v.title.clone(),
                        agent_type: v.agent_type.clone(),
                        workspace: v.workspace.clone(),
                        model: v.model.clone(),
                        ..event(v, if main { EventKind::SessionStarted } else { EventKind::SubagentStarted }, "enabled")
                    }
                })
                .collect()
        } else {
            if !self.disabled.insert(harness) {
                return;
            }
            let live: Vec<AgentView> = lock(&self.manager)
                .snapshot()
                .into_iter()
                .filter(|v| v.harness == harness && v.state != AgentState::Disconnected)
                .collect();
            let ended = live
                .iter()
                .map(|v| event(v, if v.agent_id == MAIN_AGENT { EventKind::SessionEnded } else { EventKind::SubagentFinished }, "disabled"))
                .collect();
            self.parked.extend(live);
            ended
        };
        self.ingest(events, now_ms);
        if enabled && harness == Harness::Generic {
            // presence agents of programs started while it was off: their start was dropped, and a
            // running program sends nothing else (other harnesses show again on their next activity)
            let started = running.iter().filter(|p| p.harness == harness).cloned().collect();
            struct NoQuery;
            impl ProcessQuery for NoQuery {
                fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
                    true
                }
            }
            self.on_process(&ProcessDiff { started, exited: Vec::new() }, &NoQuery, now_ms);
        }
    }


    /// A hook message goes only to the adapter of its own harness.
    pub fn on_hook(&mut self, msg: &HookMessage, procs: &dyn ProcessQuery, now_ms: i64) {
        self.with_adapters(procs, now_ms, |a, ctx, out| {
            if a.harness() == msg.harness {
                a.on_hook(msg, ctx, out);
            }
        });
    }

    pub fn tick(&mut self, now_ms: i64) {
        let manager = self.manager.clone();
        let mut manager = lock(&manager);
        let result = manager.tick(now_ms);
        let db = self.db.clone();
        db.batch(|| {
            for key in result.changed {
                self.save_agent(&manager, &key);
                self.changed.insert(key);
            }
        });
        for key in result.removed {
            self.changed.remove(&key);
            self.removed.insert(key);
        }
    }

    /// Changes since the last call, or None when nothing changed.
    pub fn take_output(&mut self) -> Option<Output> {
        if self.changed.is_empty() && self.removed.is_empty() && self.fresh.is_empty() {
            return None;
        }
        let manager = lock(&self.manager);
        let agents = std::mem::take(&mut self.changed).iter().filter_map(|k| manager.get(k).cloned()).collect();
        // bumped under the manager lock, so a snapshot and its seq always match
        let seq = self.seq.fetch_add(1, Ordering::SeqCst) + 1;
        drop(manager);
        Some(Output {
            seq,
            agents,
            removed: std::mem::take(&mut self.removed).into_iter().collect(),
            events: std::mem::take(&mut self.fresh),
        })
    }

    pub fn save_cursors(&mut self) {
        let dirty = self.tailer.dirty_cursors();
        let db = self.db.clone();
        db.batch(|| {
            for (path, cursor) in dirty {
                if let Err(e) = self.db.save_cursor(&path, &cursor) {
                    tracing::warn!(path = %crate::monitor::log_path::log_path(&path), error = %e, "cannot save file cursor");
                }
            }
        });
    }

    fn with_adapters(
        &mut self,
        procs: &dyn ProcessQuery,
        now_ms: i64,
        mut f: impl FnMut(&mut dyn HarnessAdapter, &mut SourceCtx, &mut Vec<AgentEvent>),
    ) {
        let mut events = Vec::new();
        for adapter in &mut self.adapters {
            let mut ctx = SourceCtx {
                tailer: &mut self.tailer,
                procs,
                now_ms,
                restored_agents: &self.restored,
                watcher_active: self.watcher_active,
            };
            let before = events.len();
            f(adapter.as_mut(), &mut ctx, &mut events);
            if self.disabled.contains(&adapter.harness()) {
                // the adapter still follows its harness, so turning it on again starts from the truth
                events.truncate(before);
            }
        }
        self.ingest(events, now_ms);
    }

    /// Dedupe, store, apply. Events seen before (another source, or re-read after a restart) stop here.
    fn ingest(&mut self, events: Vec<AgentEvent>, now_ms: i64) {
        if events.is_empty() {
            return;
        }
        let manager = self.manager.clone();
        let mut manager = lock(&manager);
        let db = self.db.clone();
        db.batch(|| {
            for ev in events {
                match self.db.insert_event(&ev) {
                    Ok(false) => continue,
                    Ok(true) => {}
                    // keep the live view going even if storage fails
                    Err(e) => tracing::warn!(error = %e, key = %ev.dedupe_key, "cannot store event"),
                }
                self.save_session(&ev);
                for key in manager.apply(&ev) {
                    self.save_agent(&manager, &key);
                    self.removed.remove(&key);
                    self.changed.insert(key);
                }
                if now_ms - ev.ts_ms <= FRESH_MS {
                    self.fresh.push(ev);
                }
            }
        });
    }

    /// After startup recovery: agents restored from the last run whose session or subagent is no
    /// longer running ended while the app was closed.
    fn end_restored_agents_not_running(&mut self, now_ms: i64) {
        let running: HashSet<(String, String)> = self.adapters.iter().flat_map(|a| a.live_agents()).collect();
        let restored = std::mem::take(&mut self.restored);
        let ended: Vec<AgentEvent> = {
            let manager = lock(&self.manager);
            restored
                .iter()
                .filter_map(|key| manager.get(key))
                .filter(|v| v.state != crate::events::AgentState::Disconnected)
                .filter(|v| !running.contains(&(v.session_id.clone(), v.agent_id.clone())))
                .map(|v| {
                    let kind = if v.agent_id == MAIN_AGENT { EventKind::SessionEnded } else { EventKind::SubagentFinished };
                    AgentEvent {
                        evidence: Evidence::Inferred,
                        // it ended at some point after its last activity: the restart time would add the hours the app was closed
                        ..AgentEvent::new(
                            v.harness,
                            &v.session_id,
                            &v.agent_id,
                            kind,
                            v.updated_at_ms,
                            EventSource::Process,
                            format!("{}:ended-while-closed:{now_ms}", v.key),
                        )
                    }
                })
                .collect()
        };
        self.ingest(ended, now_ms);
    }

    fn save_agent(&self, manager: &AgentManager, key: &str) {
        if let Some(view) = manager.get(key)
            && let Err(e) = self.db.upsert_agent(view) {
                tracing::warn!(key, error = %e, "cannot save agent");
            }
    }

    fn save_session(&self, ev: &AgentEvent) {
        let main = ev.agent_id == MAIN_AGENT;
        let row = SessionRow {
            key: session_key(ev.harness, &ev.session_id),
            harness: ev.harness,
            session_id: ev.session_id.clone(),
            workspace: ev.workspace.clone(),
            model: if main { ev.model.clone() } else { None },
            title: if main { ev.agent_name.clone() } else { None },
            started_at_ms: ev.ts_ms,
            last_event_at_ms: ev.ts_ms,
            ended_at_ms: (main && ev.kind == EventKind::SessionEnded).then_some(ev.ts_ms),
            starts_session: main && ev.kind == EventKind::SessionStarted,
        };
        if let Err(e) = self.db.upsert_session(&row) {
            tracing::warn!(error = %e, "cannot save session");
        }
    }
}

/// A panic while holding the lock leaves the manager usable; keep going.
fn lock(m: &Mutex<AgentManager>) -> MutexGuard<'_, AgentManager> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;
    use std::io::Write;
    use std::path::Path;

    use crate::adapters::claude::ClaudeAdapter;
    use crate::events::time::parse_rfc3339_ms;
    use crate::events::{AgentState, EventKind, Evidence, Harness};
    use crate::monitor::process::ProcInfo;

    const SID: &str = "11111111-2222-3333-4444-555555555555";
    const MAIN_KEY: &str = "claude_code:11111111-2222-3333-4444-555555555555:main";
    const SUB_KEY: &str = "claude_code:11111111-2222-3333-4444-555555555555:a0sub1";
    const SESSION_FILE: &str = include_str!("../../tests/fixtures/claude/session-file.json");
    const MAIN: &str = include_str!("../../tests/fixtures/claude/main.jsonl");
    const SUB: &str = include_str!("../../tests/fixtures/claude/subagent.jsonl");
    const META: &str = include_str!("../../tests/fixtures/claude/subagent.meta.json");

    struct FakeProcs(HashSet<u32>);

    impl ProcessQuery for FakeProcs {
        fn alive(&self, pid: u32, _start_unix_s: Option<i64>) -> bool {
            self.0.contains(&pid)
        }
    }

    fn running() -> FakeProcs {
        FakeProcs(HashSet::from([4242]))
    }

    fn nothing_running() -> FakeProcs {
        FakeProcs(HashSet::new())
    }

    struct Env {
        home: tempfile::TempDir,
        db_path: PathBuf,
        _db_dir: tempfile::TempDir,
    }

    impl Env {
        fn new() -> Env {
            let home = tempfile::tempdir().unwrap();
            for dir in ["sessions", r"projects\D--Work-demo-app"] {
                std::fs::create_dir_all(home.path().join(".claude").join(dir)).unwrap();
            }
            let db_dir = tempfile::tempdir().unwrap();
            Env { db_path: db_dir.path().join("t.db"), home, _db_dir: db_dir }
        }

        fn claude(&self) -> PathBuf {
            self.home.path().join(".claude")
        }

        fn main_path(&self) -> PathBuf {
            self.claude().join(r"projects\D--Work-demo-app").join(format!("{SID}.jsonl"))
        }

        fn sub_dir(&self) -> PathBuf {
            let dir = self.claude().join(r"projects\D--Work-demo-app").join(SID).join("subagents");
            std::fs::create_dir_all(&dir).unwrap();
            dir
        }

        fn write_session_file(&self) -> PathBuf {
            let path = self.claude().join("sessions").join("4242.json");
            std::fs::write(&path, SESSION_FILE).unwrap();
            path
        }

        fn pipeline(&self) -> Pipeline {
            let adapter = ClaudeAdapter::new(self.home.path(), None, &[]);
            Pipeline::new(Db::open(&self.db_path).unwrap(), vec![Box::new(adapter)]).unwrap()
        }
    }

    /// Lines `from..=to` (1-based) of a fixture.
    fn lines(fixture: &str, from: usize, to: usize) -> String {
        fixture.lines().skip(from - 1).take(to + 1 - from).map(|l| format!("{l}\n")).collect()
    }

    fn append(path: &Path, text: &str) {
        let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap();
        f.write_all(text.as_bytes()).unwrap();
    }

    fn ts(s: &str) -> i64 {
        parse_rfc3339_ms(s).unwrap()
    }

    /// Just after the fixture's last line.
    fn soon() -> i64 {
        ts("2026-11-24T10:00:41Z")
    }

    fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
        p.manager().lock().unwrap().get(key).cloned()
    }

    fn state(p: &Pipeline, key: &str) -> AgentState {
        agent(p, key).unwrap_or_else(|| panic!("no agent {key}")).state
    }

    /// Turns every hook it gets into a session start, so where hooks go shows up as agents.
    struct HookOnly(Harness);

    impl HarnessAdapter for HookOnly {
        fn harness(&self) -> Harness {
            self.0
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
        fn rescan(&mut self, _: &mut SourceCtx, _: &mut Vec<AgentEvent>) {}
        fn on_paths_changed(&mut self, _: &[PathBuf], _: &mut SourceCtx, _: &mut Vec<AgentEvent>) {}
        fn on_process(&mut self, _: &ProcessDiff, _: &mut SourceCtx, _: &mut Vec<AgentEvent>) {}
        fn live_agents(&self) -> Vec<(String, String)> {
            Vec::new()
        }
        fn on_hook(&mut self, msg: &HookMessage, _: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
            let key = format!("{}:s1:hook", self.0.as_str());
            out.push(AgentEvent::new(self.0, "s1", MAIN_AGENT, EventKind::SessionStarted, msg.received_at_ms, EventSource::Hook, key));
        }
    }

    #[test]
    fn config_dirs_are_kept_per_harness() {
        let env = Env::new();
        std::fs::create_dir_all(env.home.path().join(".codex").join("sessions")).unwrap();
        let adapters: Vec<Box<dyn HarnessAdapter>> = vec![
            Box::new(ClaudeAdapter::new(env.home.path(), None, &[])),
            Box::new(crate::adapters::codex::CodexAdapter::new(env.home.path(), None)),
        ];
        let p = Pipeline::new(Db::open(&env.db_path).unwrap(), adapters).unwrap();
        assert_eq!(p.config_dirs_of(Harness::ClaudeCode), [env.claude()]);
        assert_eq!(p.config_dirs_of(Harness::Codex), [env.home.path().join(".codex")]);
    }

    #[test]
    fn hook_messages_reach_only_their_adapter() {
        let adapters: Vec<Box<dyn HarnessAdapter>> = vec![Box::new(HookOnly(Harness::ClaudeCode)), Box::new(HookOnly(Harness::Codex))];
        let mut p = Pipeline::new(Db::open_in_memory().unwrap(), adapters).unwrap();
        let msg = HookMessage { harness: Harness::Codex, received_at_ms: 1_000, payload: serde_json::json!({}) };
        p.on_hook(&msg, &nothing_running(), 1_000);
        assert!(agent(&p, "codex:s1:main").is_some(), "the codex adapter did not get its hook");
        assert!(agent(&p, "claude_code:s1:main").is_none(), "another harness's adapter got the hook");
    }

    #[test]
    fn live_session_appears_with_name_model_workspace() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let a = agent(&p, MAIN_KEY).expect("main agent");
        assert_eq!(a.title.as_deref(), Some("Add login page"));
        assert_eq!(a.model.as_deref(), Some("claude-opus-5-5"));
        assert_eq!(a.workspace.as_deref(), Some(r"D:\Work\demo-app"));
        assert_eq!(a.harness, Harness::ClaudeCode);
        assert_eq!(a.state, AgentState::Completed);
        assert_eq!(p.manager().lock().unwrap().snapshot().len(), 1, "no subagent files, no subagents");
    }

    #[test]
    fn tool_events_drive_states_in_order() {
        let env = Env::new();
        env.write_session_file();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert_eq!(state(&p, MAIN_KEY), AgentState::Processing, "registry file says busy");
        let path = env.main_path();
        let steps = [(1, 2, AgentState::Processing), (3, 5, AgentState::Reading), (6, 7, AgentState::Coding), (8, 8, AgentState::Error), (9, 18, AgentState::Completed)];
        for (from, to, expected) in steps {
            append(&path, &lines(MAIN, from, to));
            p.on_paths(std::slice::from_ref(&path), &running(), soon());
            assert_eq!(state(&p, MAIN_KEY), expected, "after lines {from}..={to}");
        }
    }

    #[test]
    fn subagent_appears_with_parent_and_finishes() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        p.on_paths(std::slice::from_ref(&sub), &running(), soon());
        let s = agent(&p, SUB_KEY).expect("subagent");
        assert_eq!(s.parent_key.as_deref(), Some(MAIN_KEY));
        assert_eq!(s.title.as_deref(), Some("Explore: find auth helpers"));
        assert_eq!(s.agent_type.as_deref(), Some("Explore"));
        assert_eq!(s.model.as_deref(), Some("claude-sonnet-5-5"));
        assert_eq!(s.state, AgentState::Reading);
        assert_ne!(s.color, agent(&p, MAIN_KEY).unwrap().color);

        let meta = env.sub_dir().join("agent-a0sub1.meta.json");
        std::fs::write(&meta, META.replace(r#""finished":false"#, r#""finished":true"#)).unwrap();
        p.on_paths(&[meta], &running(), soon());
        assert_eq!(state(&p, SUB_KEY), AgentState::Completed);
        p.tick(soon() + 4_000);
        assert_eq!(state(&p, SUB_KEY), AgentState::Disconnected);
    }

    #[test]
    fn subagent_seen_before_its_launch_line_is_renamed() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 9));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        p.on_paths(&[sub], &running(), soon());
        assert_eq!(agent(&p, SUB_KEY).unwrap().title.as_deref(), Some("a0sub1"));
        append(&env.main_path(), &lines(MAIN, 10, 10));
        p.on_paths(&[env.main_path()], &running(), soon());
        let s = agent(&p, SUB_KEY).unwrap();
        assert_eq!((s.title.as_deref(), s.agent_type.as_deref()), (Some("Explore: find auth helpers"), Some("Explore")));
    }

    #[test]
    fn finished_subagents_of_a_live_session_are_not_replayed_at_startup() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        append(&env.sub_dir().join("agent-a0sub1.jsonl"), SUB);
        std::fs::write(env.sub_dir().join("agent-a0sub1.meta.json"), META.replace(r#""finished":false"#, r#""finished":true"#)).unwrap();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert!(agent(&p, SUB_KEY).is_none());
        assert!(agent(&p, MAIN_KEY).is_some());
    }

    #[test]
    fn chosen_color_is_saved_and_sent() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        p.take_output();
        let pick = (agent(&p, MAIN_KEY).unwrap().color + 7) % 16;
        p.set_color(MAIN_KEY, pick);
        let out = p.take_output().expect("the change is sent");
        assert_eq!(out.agents.iter().map(|v| (v.key.as_str(), v.color)).collect::<Vec<_>>(), [(MAIN_KEY, pick)]);
        let saved = Db::open(&env.db_path).unwrap().live_agents().unwrap();
        assert_eq!(saved.iter().find(|v| v.key == MAIN_KEY).map(|v| v.color), Some(pick), "saved, so it survives a restart");
    }

    #[test]
    fn prompts_and_failures_from_one_batch_give_notices() {
        let adapters: Vec<Box<dyn HarnessAdapter>> = vec![Box::new(crate::adapters::generic::GenericAdapter::new())];
        let mut p = Pipeline::new(Db::open_in_memory().unwrap(), adapters).unwrap();
        let now = 1_795_600_000_000;
        let msg = |payload: serde_json::Value| HookMessage { harness: Harness::Generic, received_at_ms: now, payload };
        p.on_hook(&msg(serde_json::json!({"tool": "t", "session": "n1", "kind": "permission_requested", "evidence": "observed"})), &nothing_running(), now);
        p.on_hook(&msg(serde_json::json!({"tool": "t", "session": "n2", "kind": "tool_failed", "evidence": "observed", "tool_name": "Bash"})), &nothing_running(), now);
        let out = p.take_output().expect("a batch");
        let states: Vec<(String, AgentState)> = out.agents.iter().map(|v| (v.key.clone(), v.state)).collect();
        let prefs = crate::notify::NotifyPrefs { permission: true, error: true, completed: true };
        let notices = crate::notify::Notifier::default().on_batch(&out.agents, &out.events, &out.removed, prefs, now + 50);
        assert_eq!(notices.iter().map(|n| n.title.as_str()).collect::<Vec<_>>(), ["Needs your approval", "An action failed"], "batch: {states:?}");
    }

    #[test]
    fn catch_up_rounds_with_a_tick_between_them_do_not_notify() {
        // a backlog read in rounds has the 1 s timer tick between them; the tick moves the agent's
        // time to now, but an hour-old failure in a later round is still history
        let adapters: Vec<Box<dyn HarnessAdapter>> = vec![Box::new(crate::adapters::generic::GenericAdapter::new())];
        let mut p = Pipeline::new(Db::open_in_memory().unwrap(), adapters).unwrap();
        let now = 1_795_600_000_000;
        let hour_ago = now - 3_600_000;
        let msg = |at: i64, payload: serde_json::Value| HookMessage { harness: Harness::Generic, received_at_ms: at, payload };
        let prefs = crate::notify::NotifyPrefs { permission: true, error: true, completed: true };
        let mut n = crate::notify::Notifier::default();
        for (i, kind) in ["session_started", "prompt_submitted", "turn_completed"].into_iter().enumerate() {
            p.on_hook(&msg(hour_ago + i as i64 * 1_000, serde_json::json!({"tool": "t", "session": "old", "kind": kind})), &nothing_running(), now);
        }
        let round1 = p.take_output().expect("round 1");
        assert!(n.on_batch(&round1.agents, &round1.events, &round1.removed, prefs, now).is_empty());
        p.tick(now);
        let ticked = p.take_output().expect("the tick ends the hour-old turn");
        assert!(ticked.agents.iter().all(|v| v.updated_at_ms == now), "the tick moved the time: {:?}", ticked.agents);
        assert!(n.on_batch(&ticked.agents, &ticked.events, &ticked.removed, prefs, now).is_empty());
        let failed = serde_json::json!({"tool": "t", "session": "old", "kind": "tool_failed", "tool_name": "Bash"});
        p.on_hook(&msg(hour_ago + 60_000, failed), &nothing_running(), now + 100);
        let round2 = p.take_output().expect("round 2");
        assert_eq!(round2.agents.iter().map(|v| v.state).collect::<Vec<_>>(), [AgentState::Error]);
        let notices = n.on_batch(&round2.agents, &round2.events, &round2.removed, prefs, now + 100);
        assert!(notices.is_empty(), "an hour-old failure notified: {notices:?}");
    }

    #[test]
    fn a_big_live_transcript_is_read_in_bounded_rounds() {
        let env = Env::new();
        env.write_session_file();
        let mut text = lines(MAIN, 1, 3);
        for i in 0..200 {
            let t = format!("2026-11-24T10:01:{:02}.{:03}Z", i / 10, (i % 10) * 100);
            text.push_str(&format!(
                r#"{{"parentUuid":"p{i}","isSidechain":false,"type":"assistant","message":{{"id":"m{i}","type":"message","role":"assistant","model":"claude-opus-5-5","content":[{{"type":"tool_use","id":"toolu_big{i}","name":"Read","input":{{"file_path":"D:\\Work\\demo-app\\f{i}.ts"}}}}],"stop_reason":"tool_use"}},"uuid":"ba{i}","timestamp":"{t}","cwd":"D:\\Work\\demo-app","sessionId":"{SID}"}}"#
            ));
            text.push('\n');
            text.push_str(&format!(
                r#"{{"parentUuid":"ba{i}","isSidechain":false,"type":"user","message":{{"role":"user","content":[{{"tool_use_id":"toolu_big{i}","type":"tool_result","content":"ok"}}]}},"uuid":"bu{i}","timestamp":"{t}","toolUseResult":{{"type":"text"}},"cwd":"D:\\Work\\demo-app","sessionId":"{SID}"}}"#
            ));
            text.push('\n');
        }
        append(&env.main_path(), &text);
        let now = ts("2026-11-24T10:02:00Z");
        let mut p = env.pipeline();
        p.set_read_budget(4 * 1024);
        p.rescan(&running(), now);
        let count = |kind: EventKind| {
            Db::open(&env.db_path).unwrap().recent_events(1_000).unwrap().iter().filter(|e| e.kind == kind).count()
        };
        assert!(count(EventKind::ToolStarted) < 200, "the startup read stopped at the budget");
        for _ in 0..100 {
            p.read_pending(&running(), now);
        }
        assert_eq!(count(EventKind::ToolStarted), 200, "every tool start once");
        assert_eq!(count(EventKind::ToolFinished), 200, "every tool end once");
    }

    #[test]
    fn untimed_meta_line_first_in_file_takes_the_next_lines_time() {
        // the fixture's first line is an untimed permission-mode line
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 2));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let events = Db::open(&env.db_path).unwrap().recent_events(100).unwrap();
        let mode = events.iter().find(|e| e.kind == EventKind::ModeChanged).expect("mode event");
        assert_eq!(mode.ts_ms, ts("2026-11-24T10:00:00.000Z"), "the time of the first timestamped line");
        let started: i64 = rusqlite::Connection::open(&env.db_path)
            .unwrap()
            .query_row("SELECT started_at FROM sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(started, events.iter().map(|e| e.ts_ms).min().unwrap());
        assert!(started > 1_000_000_000_000, "session start {started} is not a real time");
    }

    #[test]
    fn untimed_meta_line_alone_takes_the_read_time() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        {
            let mut p = env.pipeline();
            p.rescan(&running(), soon());
            p.save_cursors();
        }
        // after a restart the transcript context is fresh, and the only new line has no timestamp
        let mut p = env.pipeline();
        p.rescan(&running(), soon() + 1_000);
        append(&env.main_path(), &format!("{}\n", r#"{"type":"ai-title","aiTitle":"Renamed later","sessionId":"11111111-2222-3333-4444-555555555555"}"#));
        let now = soon() + 2_000;
        p.on_paths(&[env.main_path()], &running(), now);
        let renamed = Db::open(&env.db_path)
            .unwrap()
            .recent_events(500)
            .unwrap()
            .into_iter()
            .find(|e| e.agent_name.as_deref() == Some("Renamed later"))
            .expect("rename stored");
        assert_eq!(renamed.ts_ms, now);
    }

    #[test]
    fn restart_does_not_duplicate_events() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let first_count = {
            let mut p = env.pipeline();
            p.rescan(&running(), soon());
            p.take_output();
            p.save_cursors();
            Db::open(&env.db_path).unwrap().recent_events(10_000).unwrap().len()
        };
        assert!(first_count > 5, "{first_count}");
        let mut p = env.pipeline();
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed, "restored from the database");
        p.rescan(&running(), soon() + 1_000);
        let second_count = Db::open(&env.db_path).unwrap().recent_events(10_000).unwrap().len();
        assert_eq!(second_count, first_count);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed, "still running, so not ended by the restart check");
    }

    #[test]
    fn agents_whose_session_ended_while_closed_are_disconnected_on_restart() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        append(&env.sub_dir().join("agent-a0sub1.jsonl"), SUB);
        {
            let mut p = env.pipeline();
            p.rescan(&running(), soon());
            assert!(agent(&p, SUB_KEY).is_some());
            p.save_cursors();
        }
        std::fs::remove_file(registry).unwrap();
        let mut p = env.pipeline();
        p.rescan(&nothing_running(), soon() + 60_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Disconnected);
        assert_eq!(state(&p, SUB_KEY), AgentState::Disconnected);
    }

    #[test]
    fn a_session_that_ended_while_closed_ends_at_its_last_activity() {
        // the end is inferred at the next start, hours later; History must not count those hours
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let last = {
            let mut p = env.pipeline();
            p.rescan(&running(), soon());
            p.save_cursors();
            agent(&p, MAIN_KEY).unwrap().updated_at_ms
        };
        std::fs::remove_file(registry).unwrap();
        let mut p = env.pipeline();
        p.rescan(&nothing_running(), soon() + 3 * 3_600_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Disconnected);
        let sessions = Db::open(&env.db_path).unwrap().list_sessions(10, None).unwrap();
        let row = &sessions[0].row;
        assert_eq!((row.ended_at_ms, row.last_event_at_ms), (Some(last), last), "ended at its last activity, not at the restart");
    }

    #[test]
    fn restored_subagent_that_finished_while_closed_is_ended() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        append(&env.sub_dir().join("agent-a0sub1.jsonl"), SUB);
        {
            let mut p = env.pipeline();
            p.rescan(&running(), soon());
            p.save_cursors();
        }
        let mut p = env.pipeline();
        assert_eq!(state(&p, SUB_KEY), AgentState::Reading, "restored");
        p.rescan(&running(), soon() + 1_000);
        assert_eq!(state(&p, SUB_KEY), AgentState::Reading, "still running: kept");

        std::fs::write(env.sub_dir().join("agent-a0sub1.meta.json"), META.replace(r#""finished":false"#, r#""finished":true"#)).unwrap();
        let mut p = env.pipeline();
        p.rescan(&running(), soon() + 2_000);
        assert_eq!(state(&p, SUB_KEY), AgentState::Completed);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Processing, "the main agent keeps running");
    }

    #[test]
    fn session_end_on_process_exit() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let gone = ProcInfo { pid: 4242, parent_pid: None, harness: Harness::ClaudeCode, start_unix_s: 1_795_491_043, cwd: None, env_config_dir: None, tool: None };
        p.on_process(&ProcessDiff { started: vec![], exited: vec![gone] }, &nothing_running(), soon() + 1_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Disconnected);
    }

    #[test]
    fn rescan_ends_session_when_process_is_gone() {
        let env = Env::new();
        env.write_session_file();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert!(agent(&p, MAIN_KEY).is_some());
        p.rescan(&nothing_running(), soon() + 10_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Disconnected);
    }

    #[test]
    fn stale_session_file_with_dead_pid_is_ignored() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&nothing_running(), soon());
        assert!(p.manager().lock().unwrap().snapshot().is_empty());
    }

    #[test]
    fn historical_transcripts_are_skipped_at_startup() {
        let env = Env::new();
        append(&env.main_path(), &lines(MAIN, 1, 16));
        let mut p = env.pipeline();
        p.rescan(&nothing_running(), soon());
        assert!(p.manager().lock().unwrap().snapshot().is_empty(), "no registry file: history only");
        append(&env.main_path(), &lines(MAIN, 17, 18));
        p.on_paths(&[env.main_path()], &nothing_running(), soon());
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed, "new lines make the session live");
        let events = Db::open(&env.db_path).unwrap().recent_events(100).unwrap();
        let started = events.iter().find(|e| e.kind == EventKind::SessionStarted).expect("session_started");
        assert_eq!(started.evidence, Evidence::Inferred);
        assert!(!events.iter().any(|e| e.kind == EventKind::ToolStarted), "skipped history was not parsed");
    }

    #[test]
    fn catch_up_events_not_emitted_to_feed() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut late = env.pipeline();
        late.rescan(&running(), soon() + 3_600_000);
        let out = late.take_output().expect("agents changed");
        assert!(out.events.is_empty(), "hour-old events are history: {:?}", out.events.len());
        assert!(out.agents.iter().any(|a| a.key == MAIN_KEY));

        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), ts("2026-11-24T10:00:45Z"));
        let out = p.take_output().unwrap();
        let kinds: Vec<EventKind> = out.events.iter().map(|e| e.kind).collect();
        assert!(kinds.contains(&EventKind::TurnCompleted), "{kinds:?}");
        assert!(!kinds.contains(&EventKind::ToolFailed), "45 s old edit failure is history: {kinds:?}");
        assert_eq!(out.seq, 1);
        assert!(p.take_output().is_none(), "nothing new");
    }

    #[test]
    fn rescan_walks_every_transcript_only_every_minute_while_the_watcher_runs() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert_eq!(state(&p, MAIN_KEY), AgentState::Processing, "the turn is still running");
        p.set_watcher_active(true);
        // the watcher missed this append (its batch was lost)
        append(&env.main_path(), &lines(MAIN, 18, 18));
        p.rescan(&running(), soon() + 10_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Processing, "the fallback walk waits for its minute");
        p.rescan(&running(), soon() + crate::adapters::FULL_SCAN_MS + 10_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed, "the minute's full walk read the missed line");

        // no watcher: every rescan still walks, as before
        let env2 = Env::new();
        env2.write_session_file();
        append(&env2.main_path(), &lines(MAIN, 1, 10));
        let mut p = env2.pipeline();
        p.rescan(&running(), soon());
        append(&env2.main_path(), &lines(MAIN, 18, 18));
        p.rescan(&running(), soon() + 10_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed);
    }

    #[test]
    fn new_config_dir_from_process_env_is_added() {
        let env = Env::new();
        let profile = tempfile::tempdir().unwrap();
        for dir in ["sessions", "projects"] {
            std::fs::create_dir_all(profile.path().join(dir)).unwrap();
        }
        std::fs::write(profile.path().join("sessions").join("4242.json"), SESSION_FILE).unwrap();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let started = ProcInfo {
            pid: 4242,
            parent_pid: None,
            harness: Harness::ClaudeCode,
            start_unix_s: 1_795_491_043,
            cwd: None,
            env_config_dir: Some(profile.path().to_path_buf()),
            tool: None,
        };
        p.on_process(&ProcessDiff { started: vec![started], exited: vec![] }, &running(), soon());
        let canon = |p: &Path| std::fs::canonicalize(p).unwrap();
        let mut roots: Vec<PathBuf> = p.take_new_roots().iter().map(|r| canon(r)).collect();
        roots.sort();
        let mut expected = vec![canon(&profile.path().join("projects")), canon(&profile.path().join("sessions"))];
        expected.sort();
        assert_eq!(roots, expected);
        assert!(agent(&p, MAIN_KEY).is_some(), "the new profile's live session is read right away");
    }

    fn meta_running() -> String {
        META.replace(r#","finished":false"#, "")
    }

    fn raw(lines: &[&str]) -> String {
        lines.iter().map(|l| format!("{}\n", l.replace("SID", SID))).collect()
    }

    /// A turn that runs Bash, gets the tool rejected, then is interrupted by the user.
    const INTERRUPTED_TURN: &[&str] = &[
        r#"{"type":"user","message":{"role":"user","content":"Run the build"},"uuid":"u10","timestamp":"2026-11-24T10:01:00.000Z","sessionId":"SID"}"#,
        r#"{"type":"assistant","message":{"model":"claude-opus-5-5","content":[{"type":"tool_use","id":"toolu_bash9","name":"Bash","input":{"command":"npm run build"}}],"stop_reason":"tool_use"},"uuid":"a10","timestamp":"2026-11-24T10:01:01.000Z","sessionId":"SID"}"#,
        r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","content":"rejected","is_error":true,"tool_use_id":"toolu_bash9"}]},"uuid":"u11","timestamp":"2026-11-24T10:01:03.000Z","sessionId":"SID"}"#,
        r#"{"type":"user","message":{"role":"user","content":[{"type":"text","text":"[Request interrupted by user for tool use]"}]},"uuid":"u12","timestamp":"2026-11-24T10:01:03.100Z","sessionId":"SID"}"#,
    ];

    /// The fixture registry file with another status, written at `at`.
    fn registry_status(status: &str, waiting_for: Option<&str>, at: i64) -> String {
        let mut v: serde_json::Value = serde_json::from_str(SESSION_FILE).unwrap();
        v["status"] = status.into();
        v["statusUpdatedAt"] = at.into();
        if let Some(reason) = waiting_for {
            v["waitingFor"] = reason.into();
        }
        v.to_string()
    }

    #[test]
    fn permission_prompt_in_session_file_then_approval() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        append(&env.main_path(), &raw(&INTERRUPTED_TURN[..2]));
        let asked = ts("2026-11-24T10:01:02Z");
        p.on_paths(&[env.main_path()], &running(), asked);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Executing);

        std::fs::write(&registry, registry_status("waiting", Some("permission prompt"), asked)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), asked);
        let a = agent(&p, MAIN_KEY).unwrap();
        assert_eq!((a.state, a.evidence), (AgentState::PermissionRequired, Evidence::Observed));
        assert_eq!(a.tool_name.as_deref(), Some("Bash"), "the command waiting for approval stays visible");

        let approved = asked + 3_000;
        std::fs::write(&registry, registry_status("busy", None, approved)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), approved);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Executing, "approved: the command runs");
    }

    #[test]
    fn permission_prompt_in_the_same_batch_as_its_tool_line() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let asked = ts("2026-11-24T10:01:02Z");
        append(&env.main_path(), &raw(&INTERRUPTED_TURN[..2]));
        std::fs::write(&registry, registry_status("waiting", Some("permission prompt"), asked)).unwrap();
        // one watcher batch; the watcher gives no order, so the registry may come first
        p.on_paths(&[registry.clone(), env.main_path()], &running(), asked);
        let a = agent(&p, MAIN_KEY).unwrap();
        assert_eq!((a.state, a.tool_name.as_deref()), (AgentState::PermissionRequired, Some("Bash")));
    }

    /// Claude writes the registry when the dialog opens but flushes transcript lines on a 100 ms
    /// timer, so the tool line can arrive in the watcher batch after the registry change.
    #[test]
    fn prompt_stays_open_when_its_tool_line_arrives_in_a_later_batch() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        append(&env.main_path(), &raw(&INTERRUPTED_TURN[..1]));
        p.on_paths(&[env.main_path()], &running(), ts("2026-11-24T10:01:00.500Z"));
        let asked = ts("2026-11-24T10:01:02Z");
        std::fs::write(&registry, registry_status("waiting", Some("permission prompt"), asked)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), asked);
        assert_eq!(state(&p, MAIN_KEY), AgentState::PermissionRequired, "batch 1: registry only");
        append(&env.main_path(), &raw(&INTERRUPTED_TURN[1..2]));
        p.on_paths(&[env.main_path()], &running(), asked + 120);
        let a = agent(&p, MAIN_KEY).unwrap();
        assert_eq!((a.state, a.tool_name.as_deref()), (AgentState::PermissionRequired, Some("Bash")), "batch 2: the older tool line keeps the prompt open");
        std::fs::write(&registry, registry_status("busy", None, asked + 3_000)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), asked + 3_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Executing, "approved: the command runs");
    }

    /// The 10 s rescan reads registry files before transcripts and can run between both writes and the watcher batch.
    #[test]
    fn prompt_first_seen_by_the_rescan_stays_open() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let asked = ts("2026-11-24T10:01:02Z");
        append(&env.main_path(), &raw(&INTERRUPTED_TURN[..2]));
        std::fs::write(&registry, registry_status("waiting", Some("permission prompt"), asked)).unwrap();
        p.rescan(&running(), asked + 50);
        p.on_paths(&[registry.clone(), env.main_path()], &running(), asked + 150);
        assert_eq!(state(&p, MAIN_KEY), AgentState::PermissionRequired);
    }

    /// Claude writes status "shell" instead of "idle" while a background Bash task runs.
    #[test]
    fn dialog_closed_while_a_background_shell_runs_ends_waiting() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let opened = soon() + 60_000;
        p.tick(opened);
        std::fs::write(&registry, registry_status("waiting", Some("dialog open"), opened)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), opened);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Waiting);
        std::fs::write(&registry, registry_status("shell", None, opened + 5_000)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), opened + 5_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Idle);
    }

    /// A background subagent asks for permission after the main agent's turn ended.
    #[test]
    fn subagent_prompt_while_parent_waits_for_children() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        append(&env.sub_dir().join("agent-a0sub1.jsonl"), SUB);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let end = r#"{"type":"assistant","message":{"model":"claude-opus-5-5","content":[{"type":"text","text":"Started a background agent."}],"stop_reason":"end_turn"},"uuid":"a9","timestamp":"2026-11-24T10:00:08.000Z","sessionId":"SID"}"#;
        append(&env.main_path(), &raw(&[end]));
        p.on_paths(&[env.main_path()], &running(), ts("2026-11-24T10:00:08.100Z"));
        let now = |p: &Pipeline| agent(p, MAIN_KEY).map(|a| (a.state, a.evidence)).unwrap();
        let mut seen = vec![now(&p)];
        let asked = ts("2026-11-24T10:00:09Z");
        std::fs::write(&registry, registry_status("waiting", Some("permission prompt"), asked)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), asked);
        seen.push(now(&p));
        std::fs::write(&registry, registry_status("busy", None, asked + 3_000)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), asked + 3_000);
        seen.push(now(&p));
        use AgentState::*;
        let expected = vec![(Waiting, Evidence::Inferred), (PermissionRequired, Evidence::Observed), (Waiting, Evidence::Inferred)];
        assert_eq!(seen, expected, "parent waits for its subagent; the subagent asks; approved");
    }

    /// A new session's registry file is seen before the 2 s process scan sees its process; its first
    /// prompt then arrives in one batch with the registry rewrite.
    #[test]
    fn new_session_registry_seen_before_its_process_keeps_registry_start() {
        let env = Env::new();
        let registry = env.write_session_file();
        let mut p = env.pipeline();
        p.rescan(&nothing_running(), soon());
        p.on_paths(std::slice::from_ref(&registry), &nothing_running(), soon());
        append(&env.main_path(), &lines(MAIN, 1, 2));
        std::fs::write(&registry, registry_status("busy", None, ts("2026-11-24T10:00:00.050Z"))).unwrap();
        p.on_paths(&[registry.clone(), env.main_path()], &running(), ts("2026-11-24T10:00:00.200Z"));
        let events = Db::open(&env.db_path).unwrap().recent_events(100).unwrap();
        let started: Vec<Evidence> = events.iter().filter(|e| e.kind == EventKind::SessionStarted).map(|e| e.evidence).collect();
        let title = agent(&p, MAIN_KEY).unwrap().title;
        assert_eq!((started, title.as_deref()), (vec![Evidence::Observed], Some("demo-app-1")), "registry-backed start and title");
    }

    #[test]
    fn dialog_in_session_file_waits_until_idle() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let opened = soon() + 60_000;
        p.tick(opened);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Idle);
        p.take_output();

        std::fs::write(&registry, registry_status("waiting", Some("dialog open"), opened)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), opened);
        let a = agent(&p, MAIN_KEY).unwrap();
        assert_eq!((a.state, a.evidence), (AgentState::Waiting, Evidence::Observed));
        let out = p.take_output().expect("changes to send");
        let waiting = out.events.iter().find(|e| e.kind == EventKind::Waiting).expect("a waiting row for the feed");
        assert_eq!(waiting.target.as_deref(), Some("dialog open"));

        let closed = opened + 5_000;
        std::fs::write(&registry, registry_status("idle", None, closed)).unwrap();
        p.on_paths(std::slice::from_ref(&registry), &running(), closed);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Idle);
    }

    fn exited() -> ProcessDiff {
        let gone = ProcInfo { pid: 4242, parent_pid: None, harness: Harness::ClaudeCode, start_unix_s: 1_795_491_043, cwd: None, env_config_dir: None, tool: None };
        ProcessDiff { started: vec![], exited: vec![gone] }
    }

    #[test]
    fn interrupted_turn_does_not_stay_working() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        append(&env.main_path(), &raw(INTERRUPTED_TURN));
        let now = ts("2026-11-24T10:01:04Z");
        p.on_paths(&[env.main_path()], &running(), now);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed);
        p.tick(now + 60_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Idle);
    }

    #[test]
    fn shutdown_lines_after_process_exit_do_not_revive() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        p.on_process(&exited(), &nothing_running(), soon() + 1_000);
        // the last assistant line (written just before exit) and Claude's shutdown line
        append(&env.main_path(), &lines(MAIN, 18, 18).replace(r#""uuid":"a6""#, r#""uuid":"a7""#));
        append(&env.main_path(), &raw(&[r#"{"type":"cost-state","sessionId":"SID"}"#]));
        std::fs::remove_file(&registry).unwrap();
        p.on_paths(&[registry, env.main_path()], &nothing_running(), soon() + 1_100);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Disconnected);
        p.tick(soon() + 9 * 60_000);
        assert!(agent(&p, MAIN_KEY).is_none_or(|a| a.state == AgentState::Disconnected));
        let events = Db::open(&env.db_path).unwrap().recent_events(1_000).unwrap();
        assert_eq!(events.iter().filter(|e| e.kind == EventKind::SessionStarted).count(), 1);
    }

    #[test]
    fn session_resumed_after_exit_revives_on_newer_lines() {
        let env = Env::new();
        let registry = env.write_session_file();
        append(&env.main_path(), MAIN);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        p.on_process(&exited(), &nothing_running(), soon() + 1_000);
        std::fs::remove_file(&registry).unwrap();
        p.on_paths(&[registry], &nothing_running(), soon() + 1_100);
        append(&env.main_path(), &raw(&[r#"{"type":"user","message":{"role":"user","content":"continue please"},"uuid":"u30","timestamp":"2026-11-24T10:05:00.000Z","sessionId":"SID"}"#]));
        p.on_paths(&[env.main_path()], &nothing_running(), ts("2026-11-24T10:05:01Z"));
        assert!(matches!(state(&p, MAIN_KEY), AgentState::Processing | AgentState::Planning));
    }

    #[test]
    fn running_foreground_subagent_named_from_meta() {
        let env = Env::new();
        env.write_session_file();
        // the parent's Agent call has no result yet: a foreground subagent gets it only when done
        append(&env.main_path(), &lines(MAIN, 1, 9));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        let meta = env.sub_dir().join("agent-a0sub1.meta.json");
        append(&sub, SUB);
        std::fs::write(&meta, meta_running()).unwrap();
        p.on_paths(&[sub, meta], &running(), soon());
        let s = agent(&p, SUB_KEY).unwrap();
        assert_eq!(s.title.as_deref(), Some("Explore: find auth helpers"));
        assert_eq!(s.agent_type.as_deref(), Some("Explore"));
        assert_eq!(s.parent_key.as_deref(), Some(MAIN_KEY));
    }

    #[test]
    fn meta_written_after_start_renames_unnamed_subagent() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 9));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        p.on_paths(&[sub], &running(), soon());
        assert_eq!(agent(&p, SUB_KEY).unwrap().title.as_deref(), Some("a0sub1"));
        let meta = env.sub_dir().join("agent-a0sub1.meta.json");
        std::fs::write(&meta, meta_running()).unwrap();
        p.on_paths(&[meta], &running(), soon());
        let s = agent(&p, SUB_KEY).unwrap();
        assert_eq!((s.title.as_deref(), s.agent_type.as_deref()), (Some("Explore: find auth helpers"), Some("Explore")));
    }

    #[test]
    fn nested_subagent_attaches_to_its_parent_subagent() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 9));
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        let dir = env.sub_dir();
        append(&dir.join("agent-a0sub1.jsonl"), SUB);
        append(&dir.join("agent-a0sub1.jsonl"), &raw(&[r#"{"parentUuid":"s4","isSidechain":true,"agentId":"a0sub1","type":"assistant","message":{"model":"claude-sonnet-5-5","content":[{"type":"tool_use","id":"toolu_nested","name":"Agent","input":{"description":"deeper","subagent_type":"Plan","prompt":"x"}}],"stop_reason":"tool_use"},"uuid":"s5","timestamp":"2026-11-24T10:00:08.000Z","sessionId":"SID"}"#]));
        std::fs::write(dir.join("agent-a0sub1.meta.json"), meta_running()).unwrap();
        append(&dir.join("agent-a0sub2.jsonl"), &raw(&[r#"{"parentUuid":null,"isSidechain":true,"agentId":"a0sub2","type":"user","message":{"role":"user","content":"Go deeper"},"uuid":"t1","timestamp":"2026-11-24T10:00:09.000Z","sessionId":"SID"}"#]));
        std::fs::write(dir.join("agent-a0sub2.meta.json"), r#"{"agentType":"Plan","description":"deeper","toolUseId":"toolu_nested","spawnDepth":2}"#).unwrap();
        let paths = ["agent-a0sub1.jsonl", "agent-a0sub2.jsonl", "agent-a0sub1.meta.json", "agent-a0sub2.meta.json"].map(|n| dir.join(n));
        p.on_paths(&paths, &running(), soon());
        let nested = agent(&p, &format!("claude_code:{SID}:a0sub2")).expect("nested subagent");
        assert_eq!(nested.parent_key.as_deref(), Some(SUB_KEY));
        assert_eq!(nested.depth, 2);
        assert_eq!(nested.title.as_deref(), Some("Plan: deeper"));
    }

    #[test]
    fn quiet_subagent_is_finished_by_inference_and_revives_on_new_lines() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert_eq!(state(&p, SUB_KEY), AgentState::Reading);
        let later = soon() + crate::adapters::claude::QUIET_END_MS + 1_000;
        p.rescan(&running(), later);
        let s = agent(&p, SUB_KEY).unwrap();
        assert_eq!((s.state, s.evidence), (AgentState::Completed, Evidence::Inferred));
        append(&env.main_path(), &lines(MAIN, 17, 18));
        p.on_paths(&[env.main_path()], &running(), later + 1_000);
        assert_eq!(state(&p, MAIN_KEY), AgentState::Completed, "no longer waiting on a stopped subagent");
        append(&sub, &raw(&[r#"{"parentUuid":"s4","isSidechain":true,"agentId":"a0sub1","type":"assistant","message":{"model":"claude-sonnet-5-5","content":[{"type":"tool_use","id":"toolu_sub_late","name":"Grep","input":{"pattern":"x"}}],"stop_reason":"tool_use"},"uuid":"s9","timestamp":"2026-11-24T10:12:00.000Z","sessionId":"SID"}"#]));
        p.on_paths(&[sub], &running(), ts("2026-11-24T10:12:01Z"));
        assert_eq!(state(&p, SUB_KEY), AgentState::Reading, "new lines bring it back (Grep: reading)");
    }

    #[test]
    fn stale_unfinished_subagent_is_not_replayed_at_startup() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        std::fs::write(env.sub_dir().join("agent-a0sub1.meta.json"), meta_running()).unwrap();
        let hour_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3_600);
        std::fs::File::options().write(true).open(&sub).unwrap().set_modified(hour_ago).unwrap();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        assert!(agent(&p, SUB_KEY).is_none(), "quiet for an hour without finishing: not shown as running");
        assert!(agent(&p, MAIN_KEY).is_some());
    }

    #[test]
    fn finished_subagent_cursor_is_not_rewritten() {
        let env = Env::new();
        env.write_session_file();
        append(&env.main_path(), &lines(MAIN, 1, 10));
        let sub = env.sub_dir().join("agent-a0sub1.jsonl");
        append(&sub, SUB);
        std::fs::write(env.sub_dir().join("agent-a0sub1.meta.json"), META.replace(r#""finished":false"#, r#""finished":true"#)).unwrap();
        let mut p = env.pipeline();
        p.rescan(&running(), soon());
        p.tailer.dirty_cursors();
        p.rescan(&running(), soon() + 10_000);
        let dirty: Vec<PathBuf> = p.tailer.dirty_cursors().into_iter().map(|(path, _)| path).collect();
        assert!(!dirty.contains(&sub), "{dirty:?}");
    }

    #[test]
    fn config_dirs_created_after_start_are_watched() {
        let home = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let adapter = ClaudeAdapter::new(home.path(), None, &[]);
        let mut p = Pipeline::new(Db::open(&db_dir.path().join("t.db")).unwrap(), vec![Box::new(adapter)]).unwrap();
        p.rescan(&running(), soon());
        assert!(p.watch_roots().is_empty(), "no Claude data yet");
        let claude = home.path().join(".claude");
        std::fs::create_dir_all(claude.join("sessions")).unwrap();
        std::fs::create_dir_all(claude.join(r"projects\D--Work-demo-app")).unwrap();
        std::fs::write(claude.join("sessions").join("4242.json"), SESSION_FILE).unwrap();
        p.rescan(&running(), soon() + 10_000);
        assert_eq!(p.take_new_roots().len(), 2);
        assert!(agent(&p, MAIN_KEY).is_some(), "the first-ever session is found");
    }
}
