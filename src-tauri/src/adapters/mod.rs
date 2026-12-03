//! Harness adapters: each turns one coding harness's files and processes into unified events.
//! Nothing outside an adapter knows a harness-specific format.

pub mod antigravity;
pub mod claude;
pub mod codex;
pub mod command_code;
pub mod deepseek;
pub mod gemini;
pub mod generic;
pub mod hermes;
pub mod opencode;
pub mod pi;
pub mod signatures;

use std::collections::HashSet;
use std::path::PathBuf;

use crate::events::{AgentEvent, Harness};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::process::{ProcessDiff, ProcessQuery};
use crate::monitor::tailer::Tailer;

/// A full pass over every file the adapter can see, at most this often while the file watcher is
/// active: the watcher delivers changes in real time, and the pass is only the fallback for the
/// events it misses. Without a watcher every rescan keeps walking everything (the old behavior).
pub const FULL_SCAN_MS: i64 = 60_000;

/// What the runtime lends an adapter for one call.
pub struct SourceCtx<'a> {
    pub tailer: &'a mut Tailer,
    pub procs: &'a dyn ProcessQuery,
    pub now_ms: i64,
    /// Active agent keys saved by the last app run, available until startup recovery finishes.
    pub restored_agents: &'a HashSet<String>,
    /// The file watcher is delivering changes: a rescan need not walk every file each time.
    pub watcher_active: bool,
}

pub trait HarnessAdapter: Send {
    fn harness(&self) -> Harness;
    /// Folders to watch for changes.
    fn watch_roots(&self) -> Vec<PathBuf>;
    /// Folders found since the last call (for example a new Orca profile); the runtime watches them too.
    fn take_new_roots(&mut self) -> Vec<PathBuf>;
    /// Config folders in use, for the status screen.
    fn config_dirs(&self) -> Vec<PathBuf>;
    /// Full pass over everything the adapter can see. The first call is startup recovery:
    /// sessions already running are picked up, finished history is skipped.
    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>);
    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>);
    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>);
    /// (session id, agent id) of every agent this adapter knows is running right now.
    fn live_agents(&self) -> Vec<(String, String)>;
    /// A hook event from this harness, delivered by the relay over the named pipe.
    /// Harnesses that have no hooks ignore it.
    fn on_hook(&mut self, _msg: &HookMessage, _ctx: &mut SourceCtx, _out: &mut Vec<AgentEvent>) {}
}

/// How long ago the file last changed, by the wall clock (0 when unknown).
pub fn quiet_for_ms(path: &std::path::Path) -> i64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.elapsed().ok())
        .map_or(0, |d| d.as_millis() as i64)
}
