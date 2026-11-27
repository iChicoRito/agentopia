//! Polls running processes for coding harnesses: discovery and liveness, never activity.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

use crate::adapters::codex::same_folder;
use crate::adapters::signatures::{is_candidate_name, match_generic, match_signature};
use crate::events::Harness;

/// Ancestors checked when collapsing wrapper/helper processes.
const MAX_ANCESTORS: usize = 16;

/// A harness process as last seen.
#[derive(Debug, Clone, PartialEq)]
pub struct ProcInfo {
    pub pid: u32,
    pub parent_pid: Option<u32>,
    pub harness: Harness,
    pub start_unix_s: i64,
    pub cwd: Option<PathBuf>,
    /// `CLAUDE_CONFIG_DIR` / `CODEX_HOME` from the process environment, when set.
    pub env_config_dir: Option<PathBuf>,
    /// For a generic process: the user's signature (program name) it matched.
    pub tool: Option<String>,
}

#[derive(Debug, Default, PartialEq)]
pub struct ProcessDiff {
    pub started: Vec<ProcInfo>,
    pub exited: Vec<ProcInfo>,
}

pub trait ProcessQuery {
    /// Is `pid` running, and (when given) did it start at `start_unix_s` (±2 s)? Guards against PID reuse.
    fn alive(&self, pid: u32, start_unix_s: Option<i64>) -> bool;
}

/// Drops duplicate harness matches for wrappers and helpers.
pub fn collapse_children(found: Vec<ProcInfo>, parent_of: impl Fn(u32) -> Option<u32>) -> Vec<ProcInfo> {
    let by_pid: HashMap<_, _> = found.iter().map(|p| (p.pid, p)).collect();
    found
        .iter()
        .filter(|p| {
            let mut seen = HashSet::from([p.pid]);
            let mut current = p.parent_pid;
            for _ in 0..MAX_ANCESTORS {
                let Some(pid) = current.filter(|pid| seen.insert(*pid)) else { break };
                // A nested Codex run can provide the only evidence of activity in another workspace.
                if by_pid.get(&pid).is_some_and(|ancestor| {
                    ancestor.harness == p.harness
                        && (p.harness != Harness::Codex
                            || p.cwd.as_deref().is_none_or(|cwd| ancestor.cwd.as_deref().is_some_and(|dir| same_folder(dir, cwd))))
                }) {
                    return false;
                }
                current = parent_of(pid);
            }
            true
        })
        .cloned()
        .collect()
}

pub struct ProcessScanner {
    sys: System,
    /// Every process from the last scan: pid -> start time.
    starts: HashMap<u32, i64>,
    /// Harness processes from the last scan, keyed by (pid, start time).
    harness: HashMap<(u32, i64), ProcInfo>,
    /// The user's program names for the generic adapter.
    generic: Vec<String>,
}

impl ProcessScanner {
    pub fn new() -> anyhow::Result<Self> {
        Ok(ProcessScanner { sys: System::new()?, starts: HashMap::new(), harness: HashMap::new(), generic: Vec::new() })
    }

    /// The user's program names (already checked by `adapters::generic::parse_signatures`); the next scan uses them.
    pub fn set_generic(&mut self, signatures: Vec<String>) {
        self.generic = signatures;
    }

    /// Refreshes the process table; reports harness processes that started or exited since last scan.
    pub fn scan(&mut self) -> ProcessDiff {
        // pass 1: every process, cheap fields only (pid, parent, name, start time)
        self.sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().without_tasks());
        self.starts = self.sys.processes().iter().map(|(pid, p)| (pid.as_u32(), p.start_time() as i64)).collect();

        // pass 2: command line, folder and environment for likely harnesses only
        let candidates: Vec<Pid> = self
            .sys
            .processes()
            .iter()
            .filter(|(_, p)| {
                let name = p.name().to_string_lossy();
                is_candidate_name(&name) || match_generic(&name, &self.generic).is_some()
            })
            .map(|(pid, _)| *pid)
            .collect();
        let detail = ProcessRefreshKind::nothing()
            .without_tasks()
            .with_exe(UpdateKind::OnlyIfNotSet)
            .with_cmd(UpdateKind::OnlyIfNotSet)
            .with_cwd(UpdateKind::OnlyIfNotSet)
            .with_environ(UpdateKind::OnlyIfNotSet);
        self.sys.refresh_processes_specifics(ProcessesToUpdate::Some(&candidates), false, detail);

        let found: Vec<ProcInfo> = candidates
            .iter()
            .filter_map(|pid| {
                let p = self.sys.process(*pid)?;
                let cmd: Vec<String> = p.cmd().iter().map(|a| a.to_string_lossy().into_owned()).collect();
                let name = p.name().to_string_lossy();
                let tool = match_generic(&name, &self.generic);
                let harness = match_signature(&name, p.exe(), &cmd).or_else(|| tool.as_ref().map(|_| Harness::Generic))?;
                Some(ProcInfo {
                    pid: pid.as_u32(),
                    parent_pid: p.parent().map(Pid::as_u32),
                    harness,
                    start_unix_s: p.start_time() as i64,
                    cwd: p.cwd().map(PathBuf::from),
                    env_config_dir: config_dir_env(harness, p.environ()),
                    tool: tool.filter(|_| harness == Harness::Generic),
                })
            })
            .collect();
        let sys = &self.sys;
        let found = collapse_children(found, |pid| sys.process(Pid::from_u32(pid))?.parent().map(Pid::as_u32));

        let now: HashMap<(u32, i64), ProcInfo> = found.into_iter().map(|p| ((p.pid, p.start_unix_s), p)).collect();
        let started = now.iter().filter(|(k, _)| !self.harness.contains_key(k)).map(|(_, p)| p.clone()).collect();
        let exited = self.harness.iter().filter(|(k, _)| !now.contains_key(k)).map(|(_, p)| p.clone()).collect();
        self.harness = now;
        ProcessDiff { started, exited }
    }

    pub fn harness_processes(&self) -> Vec<ProcInfo> {
        self.harness.values().cloned().collect()
    }
}

impl ProcessQuery for ProcessScanner {
    fn alive(&self, pid: u32, start_unix_s: Option<i64>) -> bool {
        match (self.starts.get(&pid), start_unix_s) {
            (Some(actual), Some(expected)) => (actual - expected).abs() <= 2,
            (Some(_), None) => true,
            (None, _) => false,
        }
    }
}

/// The config-dir variable each harness honors, read from a process environment.
fn config_dir_env(harness: Harness, environ: &[std::ffi::OsString]) -> Option<PathBuf> {
    let key = match harness {
        Harness::ClaudeCode => "CLAUDE_CONFIG_DIR=",
        Harness::Codex => "CODEX_HOME=",
        _ => return None,
    };
    environ.iter().find_map(|kv| {
        let kv = kv.to_string_lossy();
        // Windows variable names are case-insensitive
        let value = kv.get(..key.len()).filter(|k| k.eq_ignore_ascii_case(key)).map(|_| &kv[key.len()..])?;
        (!value.is_empty()).then(|| PathBuf::from(value))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_config_dir_from_environment() {
        let env = ["PATH=C:\\x".into(), "claude_config_dir=C:\\orca\\home".into()];
        assert_eq!(config_dir_env(Harness::ClaudeCode, &env), Some(PathBuf::from("C:\\orca\\home")));
        assert_eq!(config_dir_env(Harness::Codex, &env), None);
    }

    fn proc(pid: u32, parent: u32, harness: Harness) -> ProcInfo {
        ProcInfo { pid, parent_pid: Some(parent), harness, start_unix_s: 0, cwd: None, env_config_dir: None, tool: None }
    }

    #[test]
    fn child_of_same_harness_is_collapsed() {
        // 10 node wrapper -> 11 codex.exe ; 20 claude -> 21 cmd.exe (not a match) -> 22 claude helper ;
        // 30 claude (separate session) ; 40 opencode under 30 (different harness, kept)
        let parents = HashMap::from([(11, 10), (21, 20), (22, 21), (40, 30), (10, 1), (20, 1), (30, 1)]);
        let found = vec![
            proc(10, 1, Harness::Codex),
            proc(11, 10, Harness::Codex),
            proc(20, 1, Harness::ClaudeCode),
            proc(22, 21, Harness::ClaudeCode),
            proc(30, 1, Harness::ClaudeCode),
            proc(40, 30, Harness::OpenCode),
        ];
        let mut kept: Vec<u32> = collapse_children(found, |p| parents.get(&p).copied()).iter().map(|p| p.pid).collect();
        kept.sort();
        assert_eq!(kept, vec![10, 20, 30, 40]);
    }

    #[test]
    fn collapse_survives_parent_cycles() {
        let parents = HashMap::from([(1, 2), (2, 1)]);
        let kept = collapse_children(vec![proc(1, 2, Harness::Codex)], |p| parents.get(&p).copied());
        assert_eq!(kept.len(), 1);
    }

    #[test]
    fn alive_rejects_reused_pid() {
        let mut scanner = ProcessScanner::new().unwrap();
        scanner.scan();
        let me = std::process::id();
        assert!(scanner.alive(me, None), "the test process itself is running");
        let start = scanner.starts[&me];
        assert!(scanner.alive(me, Some(start + 1)), "within 2 s");
        assert!(!scanner.alive(me, Some(start - 3_600)), "same pid, other start time = reused pid");
        assert!(!scanner.alive(u32::MAX - 7, None));
    }

    /// Run by hand: `cargo test lists_real_harness_processes -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn lists_real_harness_processes() {
        let mut scanner = ProcessScanner::new().unwrap();
        let t = std::time::Instant::now();
        let diff = scanner.scan();
        let first = t.elapsed();
        let t = std::time::Instant::now();
        scanner.scan();
        println!("first scan {first:?}, second scan {:?}", t.elapsed());
        for p in diff.started {
            println!("{:?} pid={} parent={:?} cwd={:?} config={:?}", p.harness, p.pid, p.parent_pid, p.cwd, p.env_config_dir);
        }
    }
}
