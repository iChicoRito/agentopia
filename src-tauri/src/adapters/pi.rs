//! Pi and OMP session files: one passive adapter for both products.
//!
//! Pi writes `~/.pi/agent/sessions/--<encoded cwd>--/<time>_<id>.jsonl`; OMP is a Pi fork and
//! writes `~/.omp/agent/sessions/<project>/<time>_<id>.jsonl`. Both are append-only JSONL trees.
//! Pi's first line is the `session` header. OMP puts a fixed-width `title` line before the same
//! header. Messages carry structured `toolCall` blocks and `toolResult` messages; no prompt,
//! reply, argument or result text is kept here.
//!
//! Neither product writes a live registry. A session is live only while a product process running
//! in the same folder is writing a recent file (inferred), and ends when that product is gone or
//! the file stays quiet. OMP's `omp session lease` command is the product's own liveness check,
//! but its result is not in the session file and is not consulted here.

use std::collections::{BinaryHeap, HashMap};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};

use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{quiet_for_ms, HarnessAdapter, SourceCtx, FULL_SCAN_MS};
use crate::events::classify::classify_tool;
use crate::events::time::parse_rfc3339_ms;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::{ProcessDiff, ProductProcess};

/// A header must be one short line; OMP's title slot makes two lines.
const MAX_HEADER_BYTES: u64 = 64 * 1024;
/// The walk is a fallback for missed watcher events. Keep one pass bounded even on a large history.
const MAX_FILES_PER_SCAN: usize = 512;
/// The walk visits every directory but retains only the newest candidates, so a session being
/// written now is not hidden behind a long history in filesystem order.
const MAX_WALK_FILES: usize = 4096;
/// A junction or symlink cycle must not recurse without end.
const MAX_WALK_DEPTH: usize = 6;
/// A file first seen is live only when it was written within this window; otherwise it is an old
/// session whose folder still has a running product. Quiet sessions end after QUIET_END_MS.
const INITIAL_FRESH_MS: i64 = 2 * 60_000;
/// Bound model-provided ids and tool names: they reach dedupe keys and stored text.
const MAX_TOOL_ID_CHARS: usize = 128;
const MAX_TOOL_NAME_CHARS: usize = 64;
/// One assistant line cannot flood the feed with an unbounded number of tool calls.
const MAX_TOOL_CALLS_PER_ENTRY: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Flavor {
    Pi,
    Omp,
}

impl Flavor {
    pub fn product(self) -> &'static str {
        match self {
            Flavor::Pi => "pi",
            Flavor::Omp => "omp",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Flavor::Pi => "Pi",
            Flavor::Omp => "OMP",
        }
    }

    fn session_prefix(self) -> &'static str {
        self.product()
    }

    fn default_root(self, home: &Path) -> PathBuf {
        match self {
            Flavor::Pi => home.join(".pi").join("agent").join("sessions"),
            Flavor::Omp => home.join(".omp").join("agent").join("sessions"),
        }
    }
}

/// The process scan's product record, re-exported for this adapter's tests and Hermes.
pub type LiveProduct = ProductProcess;

#[derive(Debug, Clone, PartialEq)]
struct Call {
    name: String,
    state: AgentState,
    target: Option<String>,
}

#[derive(Debug, Clone)]
struct FileCtx {
    /// Prefixed with the product: `pi:<id>` or `omp:<id>`.
    session_id: String,
    agent_id: String,
    workspace: Option<String>,
    model: Option<String>,
    title: Option<String>,
    calls: HashMap<String, Call>,
}

#[derive(Debug)]
struct Session {
    flavor: Flavor,
    live: bool,
    /// Set by an exit: lines written before it never bring the session back.
    ended_at_ms: Option<i64>,
    last_activity_ms: i64,
    workspace: Option<String>,
}

pub struct PiAdapter {
    started: bool,
    roots: Vec<(Flavor, PathBuf)>,
    new_roots: Vec<PathBuf>,
    files: HashMap<PathBuf, FileCtx>,
    sessions: HashMap<String, Session>,
    last_full_scan_ms: i64,
    /// Product count from the last poll; a change forces the file walk.
    product_count: usize,
}

impl PiAdapter {
    pub fn new(home: &Path) -> Self {
        let roots = [Flavor::Pi, Flavor::Omp]
            .into_iter()
            .map(|flavor| (flavor, flavor.default_root(home)))
            .collect();
        PiAdapter {
            started: false,
            roots,
            new_roots: Vec::new(),
            files: HashMap::new(),
            sessions: HashMap::new(),
            last_full_scan_ms: 0,
            product_count: 0,
        }
    }

    fn root_for(flavor: Flavor, config_dir: &Path) -> PathBuf {
        if config_dir.file_name().is_some_and(|name| name == "sessions") {
            return config_dir.to_path_buf();
        }
        match flavor {
            // PI_CODING_AGENT_DIR is the agent directory (`~/.pi/agent`).
            Flavor::Pi => config_dir.join("sessions"),
            // PI_CONFIG_DIR is the state root (`~/.omp`), but also accept an agent directory.
            Flavor::Omp if config_dir.file_name().is_some_and(|name| name == "agent") => config_dir.join("sessions"),
            Flavor::Omp => config_dir.join("agent").join("sessions"),
        }
    }

    /// Adds a watched root once; returns true when it is new.
    fn add_root(&mut self, flavor: Flavor, root: PathBuf) -> bool {
        if self.roots.iter().any(|(_, existing)| existing == &root) {
            return false;
        }
        if root.is_dir() {
            self.new_roots.push(root.clone());
        }
        self.roots.push((flavor, root));
        true
    }

    fn install_product_roots(&mut self, products: &[(Flavor, LiveProduct)]) {
        for (flavor, p) in products {
            if let Some(dir) = &p.config_dir {
                self.add_root(*flavor, Self::root_for(*flavor, dir));
            }
        }
    }

    fn roots_for(&self, flavor: Flavor) -> Vec<PathBuf> {
        self.roots.iter().filter(|(f, _)| *f == flavor).map(|(_, root)| root.clone()).collect()
    }

    fn files_for(&self, flavor: Flavor) -> Vec<PathBuf> {
        // Keep the newest MAX_WALK_FILES while walking every directory, then read only the newest
        // MAX_FILES_PER_SCAN. A session written now cannot be pushed out by old filesystem order.
        let mut newest = BinaryHeap::new();
        for root in self.roots_for(flavor) {
            collect_jsonl(&root, &mut newest, 0);
        }
        let mut files: Vec<(u64, PathBuf)> = newest.into_iter().collect();
        files.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
        files.truncate(MAX_FILES_PER_SCAN);
        files.into_iter().map(|(_, path)| path).collect()
    }

    /// The products of one flavor that are running now.
    fn products_for(products: &[(Flavor, LiveProduct)], flavor: Flavor) -> impl Iterator<Item = &LiveProduct> {
        products.iter().filter(move |(f, _)| *f == flavor).map(|(_, p)| p)
    }

    fn compatible(products: &[(Flavor, LiveProduct)], flavor: Flavor, workspace: Option<&str>) -> bool {
        let Some(workspace) = workspace else { return false };
        Self::products_for(products, flavor).any(|p| match &p.cwd {
            // A process whose folder is known must be in the session's folder.
            Some(cwd) => super::codex::same_folder(cwd, Path::new(workspace)),
            // Some wrappers do not expose a folder; the product is still the only thing that can own
            // a recent file, so do not invent a second requirement.
            None => true,
        })
    }

    /// Reads one session file. History and files of a dead product are skipped, never replayed.
    fn session_file(
        &mut self,
        path: &Path,
        flavor: Flavor,
        products: &[(Flavor, LiveProduct)],
        ctx: &mut SourceCtx,
        out: &mut Vec<AgentEvent>,
    ) {
        let first_sight = !self.files.contains_key(path);
        if first_sight {
            if quiet_for_ms(path) > INITIAL_FRESH_MS {
                return; // an old session whose folder still has a product is not this product's turn
            }
            let Some(f) = identity(path, flavor) else { return };
            if !Self::compatible(products, flavor, f.workspace.as_deref()) {
                return; // a recent file with no running product in its folder: history or a wrapper
            }
            self.files.insert(path.to_path_buf(), f);
        }

        let lines = match ctx.tailer.read_new_lines(path) {
            Ok(lines) => lines,
            Err(e) => {
                tracing::debug!(error = %e, path = %crate::monitor::log_path::log_path(path), "cannot read Pi/OMP session");
                return;
            }
        };
        if lines.is_empty() {
            return;
        }

        let Some(f) = self.files.get(path).cloned() else { return };
        if !Self::compatible(products, flavor, f.workspace.as_deref()) {
            return; // no running product in this folder: do not read its lines
        }
        let mut events = Vec::new();
        for line in &lines {
            events.extend(parse_line(self.files.get_mut(path).expect("known file"), line, ctx.now_ms));
        }
        if first_sight {
            // A new file can be an old transcript that just received one new line. The tailer starts
            // at zero for a new data directory, so drop the old parsed lines before they reach the UI.
            let cutoff = ctx.now_ms - QUIET_END_MS;
            events.retain(|event| event.ts_ms >= cutoff);
        }
        if events.is_empty() {
            return;
        }

        let sid = f.session_id.clone();
        let last = events.iter().map(|e| e.ts_ms).max().unwrap_or(ctx.now_ms);
        // A file can look fresh because it was copied or migrated: the structured event times
        // still say it is history.
        if !self.sessions.contains_key(&sid) && last < ctx.now_ms - QUIET_END_MS {
            return;
        }
        let ended = self.sessions.get(&sid).and_then(|s| s.ended_at_ms);
        if ended.is_some_and(|end| last <= end) {
            return; // a late line from before the observed exit never revives
        }
        let first = !self.sessions.get(&sid).is_some_and(|s| s.live);
        let s = self.sessions.entry(sid.clone()).or_insert_with(|| Session {
            flavor,
            live: false,
            ended_at_ms: None,
            last_activity_ms: 0,
            workspace: None,
        });
        s.last_activity_ms = ctx.now_ms;
        s.workspace = f.workspace.clone();
        if first {
            s.live = true;
            s.ended_at_ms = None;
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                agent_name: Some(f.title.clone().unwrap_or_else(|| flavor.label().to_string())),
                workspace: f.workspace.clone(),
                ..event(&f, EventKind::SessionStarted, format!("started:{}", ctx.now_ms), events[0].ts_ms)
            });
        }
        out.extend(events);
    }

    fn end_live(
        &mut self,
        pick: impl Fn(&Session) -> bool,
        source: EventSource,
        blocks_older: bool,
        now_ms: i64,
        out: &mut Vec<AgentEvent>,
    ) {
        for (sid, s) in self.sessions.iter_mut().filter(|(_, s)| s.live && pick(s)) {
            s.live = false;
            s.ended_at_ms = blocks_older.then_some(now_ms);
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..AgentEvent::new(Harness::Generic, sid, MAIN_AGENT, EventKind::SessionEnded, now_ms, source, format!("{sid}:main:ended:{now_ms}"))
            });
        }
    }

    /// The adapter's work for one pass, with the running products already labeled by flavor.
    /// Tests call this directly; the `HarnessAdapter` impl supplies the product scan.
    pub fn poll_with_products(
        &mut self,
        ctx: &mut SourceCtx,
        products: &[(Flavor, LiveProduct)],
        out: &mut Vec<AgentEvent>,
    ) {
        self.install_product_roots(products);
        self.product_count = products.len();
        let full = !self.started
            || !ctx.watcher_active
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            for flavor in [Flavor::Pi, Flavor::Omp] {
                for path in self.files_for(flavor) {
                    self.session_file(&path, flavor, products, ctx, out);
                }
            }
        }

        let now = ctx.now_ms;
        let live: Vec<(String, Flavor, Option<String>, i64)> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live)
            .map(|(sid, s)| (sid.clone(), s.flavor, s.workspace.clone(), s.last_activity_ms))
            .collect();
        for (_sid, flavor, workspace, last_activity_ms) in live {
            let product = Self::compatible(products, flavor, workspace.as_deref());
            let quiet = now - last_activity_ms > QUIET_END_MS;
            if !product {
                self.end_live(|s| s.flavor == flavor && s.workspace == workspace, EventSource::Process, true, now, out);
            } else if quiet {
                self.end_live(|s| s.flavor == flavor && s.workspace == workspace, EventSource::Transcript, false, now, out);
            }
        }
        self.started = true;
    }

    pub fn watch_roots(&self) -> Vec<PathBuf> {
        self.roots.iter().map(|(_, root)| root.clone()).filter(|root| root.is_dir()).collect()
    }

    pub fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_roots)
    }

    pub fn config_dirs(&self) -> Vec<PathBuf> {
        self.watch_roots()
    }

    pub fn live_agents(&self) -> Vec<(String, String)> {
        self.sessions.iter().filter(|(_, s)| s.live).map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string())).collect()
    }
}

/// Process products for the adapter. The product scan owns discovery; this function only labels
/// the two products this adapter reads.
fn live_products(ctx: &SourceCtx) -> Vec<(Flavor, LiveProduct)> {
    let pi = ctx.procs.product_processes("pi").iter().cloned().map(|p| (Flavor::Pi, p));
    let omp = ctx.procs.product_processes("omp").iter().cloned().map(|p| (Flavor::Omp, p));
    pi.chain(omp).collect()
}

impl HarnessAdapter for PiAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        PiAdapter::watch_roots(self)
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        PiAdapter::take_new_roots(self)
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        PiAdapter::config_dirs(self)
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = live_products(ctx);
        self.poll_with_products(ctx, &products, out);
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = live_products(ctx);
        for path in paths {
            let Some(flavor) = self.roots.iter().find(|(_, root)| path.starts_with(root)).map(|(flavor, _)| *flavor) else {
                continue;
            };
            if path.extension().is_some_and(|ext| ext == "jsonl") {
                self.session_file(path, flavor, &products, ctx, out);
            }
        }
    }

    fn on_process(&mut self, _diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        // Product presence can change without a file event; the poll ends sessions whose product
        // is gone and picks up sessions from a product that just started.
        let products = live_products(ctx);
        if products.len() != self.product_count {
            self.last_full_scan_ms = 0;
        }
        self.poll_with_products(ctx, &products, out);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        PiAdapter::live_agents(self)
    }
}

/// Collects `.jsonl` files into a bounded newest-first set. `quiet_for_ms` is the age, so the
/// largest value is the oldest file and is dropped when the candidate set is full.
fn collect_jsonl(dir: &Path, out: &mut BinaryHeap<(u64, PathBuf)>, depth: usize) {
    if depth > MAX_WALK_DEPTH {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let Ok(file_type) = entry.file_type() else { continue };
        if file_type.is_symlink() {
            continue; // a link cycle must not recurse
        }
        let path = entry.path();
        if file_type.is_dir() {
            collect_jsonl(&path, out, depth + 1);
        } else if path.extension().is_some_and(|ext| ext == "jsonl") {
            out.push((quiet_for_ms(&path).max(0) as u64, path));
            if out.len() > MAX_WALK_FILES {
                let _ = out.pop(); // the oldest candidate
            }
        }
    }
}

/// Session identity from the header. Pi: first line is `session`. OMP: a `title` line first, then
/// the `session` header. Anything else is not a session file we understand.
fn identity(path: &Path, flavor: Flavor) -> Option<FileCtx> {
    let file = std::fs::File::open(path).ok()?;
    let mut reader = BufReader::new(file.take(MAX_HEADER_BYTES));
    let mut title = None;
    for _ in 0..2 {
        let mut line = String::new();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        let v: Value = serde_json::from_str(line.trim()).ok()?;
        match v.get("type").and_then(Value::as_str)? {
            // OMP writes a fixed 256-byte title record before the header.
            "title" if flavor == Flavor::Omp => {
                title = v.get("title").and_then(Value::as_str).filter(|t| !t.trim().is_empty()).map(str::to_owned);
            }
            "session" => {
                let id = v.get("id")?.as_str().filter(|id| !id.is_empty())?;
                let version = v.get("version").and_then(Value::as_u64).unwrap_or(1);
                if !(1..=3).contains(&version) {
                    return None;
                }
                let workspace = v.get("cwd").and_then(Value::as_str).filter(|c| !c.is_empty()).map(str::to_owned);
                let title = title.or_else(|| v.get("title").and_then(Value::as_str).map(str::to_owned));
                return Some(FileCtx {
                    session_id: format!("{}:{id}", flavor.session_prefix()),
                    agent_id: MAIN_AGENT.to_string(),
                    workspace,
                    model: None,
                    title,
                    calls: HashMap::new(),
                });
            }
            _ => return None,
        }
    }
    None
}

/// A stable 32-bit FNV-1a hash, used only to keep truncated ids and names apart in dedupe keys.
fn fnv1a(text: &str) -> u32 {
    let mut hash = 0x811c_9dc5_u32;
    for byte in text.as_bytes() {
        hash ^= u32::from(*byte);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    hash
}

/// A model-provided id safe for a stored key: control characters removed, at most 128 characters,
/// with a hash suffix when it was changed so two long or malformed ids do not collapse.
fn safe_id(raw: &str) -> String {
    let filtered: String = raw.chars().filter(|c| !c.is_control()).collect();
    let text: String = filtered.chars().take(MAX_TOOL_ID_CHARS).collect();
    if text.as_str() != raw {
        format!("{text}:{:08x}", fnv1a(raw))
    } else {
        text
    }
}

/// A tool name safe to store: letters, digits, `.`, `_` and `-`, at most 64 characters.
fn safe_tool_name(raw: &str) -> String {
    let name: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .take(MAX_TOOL_NAME_CHARS)
        .collect();
    if name.is_empty() { "tool".to_string() } else { name }
}

fn event(f: &FileCtx, kind: EventKind, key: String, ts_ms: i64) -> AgentEvent {
    AgentEvent {
        model: f.model.clone(),
        workspace: f.workspace.clone(),
        ..AgentEvent::new(
            Harness::Generic,
            &f.session_id,
            &f.agent_id,
            kind,
            ts_ms,
            EventSource::Transcript,
            format!("{}:{}:{}", f.session_id, f.agent_id, key),
        )
    }
}

/// Events of one JSONL line. Only structured fields are read; message text and tool arguments are
/// never stored (the classifier may derive a redacted target from arguments).
fn parse_line(f: &mut FileCtx, line: &str, now_ms: i64) -> Vec<AgentEvent> {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Vec::new() };
    let Some(kind) = v.get("type").and_then(Value::as_str) else { return Vec::new() };
    if kind == "session_info" {
        let Some(name) = v.get("name").and_then(Value::as_str).filter(|n| !n.trim().is_empty()) else { return Vec::new() };
        f.title = Some(name.to_string());
        let ts = v.get("timestamp").and_then(Value::as_str).and_then(parse_rfc3339_ms).unwrap_or(now_ms);
        // Two renames at the same millisecond are different events: the name hash keeps their keys
        // apart, while the same line read twice still shares one key.
        return vec![AgentEvent {
            agent_name: Some(name.to_string()),
            ..event(f, EventKind::AgentRenamed, format!("session-info:{}:{}:{:08x}", f.session_id, ts, fnv1a(name)), ts)
        }];
    }
    if kind != "message" {
        return Vec::new();
    }
    let Some(raw_entry_id) = v.get("id").and_then(Value::as_str).filter(|id| !id.is_empty()) else { return Vec::new() };
    let entry_id = safe_id(raw_entry_id);
    let msg = v.get("message").unwrap_or(&Value::Null);
    let Some(role) = msg.get("role").and_then(Value::as_str) else { return Vec::new() };
    let ts = v
        .get("timestamp")
        .and_then(Value::as_str)
        .and_then(parse_rfc3339_ms)
        .or_else(|| msg.get("timestamp").and_then(Value::as_i64))
        .unwrap_or(now_ms);
    let mut out = Vec::new();
    match role {
        "user" => out.push(event(f, EventKind::PromptSubmitted, format!("entry:{entry_id}:prompt"), ts)),
        "assistant" => {
            if let Some(model) = msg.get("model").and_then(Value::as_str).filter(|m| !m.is_empty()) {
                f.model = Some(model.to_string());
            }
            let mut calls = 0usize;
            if let Some(content) = msg.get("content").and_then(Value::as_array) {
                for block in content {
                    if calls >= MAX_TOOL_CALLS_PER_ENTRY {
                        break;
                    }
                    if block.get("type").and_then(Value::as_str) != Some("toolCall") {
                        continue;
                    }
                    let (Some(raw_id), Some(raw_name)) = (
                        block.get("id").and_then(Value::as_str).filter(|id| !id.is_empty()),
                        block.get("name").and_then(Value::as_str).filter(|name| !name.is_empty()),
                    ) else {
                        continue;
                    };
                    let id = safe_id(raw_id);
                    let name = safe_tool_name(raw_name);
                    let args = block.get("arguments").unwrap_or(&Value::Null);
                    let c = classify_tool(&name, args);
                    f.calls.insert(id.clone(), Call { name: name.clone(), state: c.state, target: c.target.clone() });
                    calls += 1;
                    out.push(AgentEvent {
                        state: Some(c.state),
                        evidence: c.evidence,
                        status: Some(ActivityStatus::Started),
                        tool_name: Some(name),
                        target: c.target,
                        ..event(f, EventKind::ToolStarted, format!("call:{id}:start"), ts)
                    });
                }
            }
            let terminal = matches!(msg.get("stopReason").and_then(Value::as_str), Some("stop" | "length" | "error" | "aborted"));
            if msg.get("endTurn").and_then(Value::as_bool) == Some(true) || (calls == 0 && terminal) {
                out.push(AgentEvent {
                    evidence: Evidence::Inferred,
                    ..event(f, EventKind::TurnCompleted, format!("entry:{entry_id}:end"), ts)
                });
            }
        }
        "toolResult" => {
            let Some(raw_id) = msg.get("toolCallId").and_then(Value::as_str).filter(|id| !id.is_empty()) else { return Vec::new() };
            let id = safe_id(raw_id);
            let call = f.calls.get(&id).cloned();
            let name = msg
                .get("toolName")
                .and_then(Value::as_str)
                .filter(|name| !name.is_empty())
                .map(safe_tool_name)
                .or_else(|| call.as_ref().map(|c| c.name.clone()));
            let Some(name) = name else { return Vec::new() };
            let state = call.as_ref().map_or_else(|| classify_tool(&name, &Value::Null).state, |c| c.state);
            // `isError` is the only success/failure field Pi/OMP document. If it is absent, do not
            // claim success: the tool finished, and that is all the file says.
            let (kind, status) = match msg.get("isError").and_then(Value::as_bool) {
                Some(true) => (EventKind::ToolFailed, Some(ActivityStatus::Failed)),
                Some(false) => (EventKind::ToolFinished, Some(ActivityStatus::Succeeded)),
                None => (EventKind::ToolFinished, None),
            };
            out.push(AgentEvent {
                state: Some(state),
                status,
                tool_name: Some(name),
                target: call.and_then(|c| c.target),
                ..event(f, kind, format!("call:{id}:end"), ts)
            });
        }
        _ => {}
    }
    out
}

#[cfg(test)]
mod tests;
