//! DeepSeek Harness adapter: one passive session source for the `dsh` CLI, the `dsh-tui`
//! profile (a third-party TUI that runs the DSH runtime in process), and the DeepSeek Harness
//! desktop app.
//!
//! DSH keeps sessions under `$DSH_HOME/sessions` (default `~/.dsh/sessions`):
//! `<project>/<session id>/session.v4.jsonl.zstd`. The file is a concatenation of independent
//! checksummed Zstandard frames; the first frame holds one `type: "session"` header line, then
//! each append is another frame of JSONL events. With compression disabled the same records are
//! plain JSONL (`session.v4.jsonl`). Only the current v4 format is decoded here; a newer or older
//! version is left alone.
//!
//! A session is live only while a `dsh`, `dsh-tui` or DeepSeek Harness process with the same DSH
//! home (and, for the CLIs, the same working folder) is running and the log was written recently.
//! Liveness and the session start/end are inferred; prompt, turn, tool and approval events are
//! observed. No prompt, tool input, tool output or approval text is ever read into an event.

#[cfg(test)]
mod tests;

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{FULL_SCAN_MS, HarnessAdapter, SourceCtx, quiet_for_ms};
use crate::adapters::codex::same_folder;
use crate::events::classify::classify_tool;
use crate::events::{
    ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT,
};
use crate::monitor::process::{ProcessDiff, ProductProcess};

/// The three DSH surfaces are one session source.
const PRODUCTS: [&str; 3] = ["dsh", "dsh_tui", "deepseek_desktop"];
const SESSIONS: &str = "sessions";
const V4_COMPRESSED: &str = "session.v4.jsonl.zstd";
const V4_PLAIN: &str = "session.v4.jsonl";
/// The most compressed bytes read for one file in one call.
const READ_CHUNK_BYTES: usize = 2 * 1024 * 1024;
/// A complete frame larger than this is skipped rather than decompressed.
const MAX_FRAME_BYTES: usize = 16 * 1024 * 1024;
/// A header frame is one short line; this bounds the search for it.
const MAX_HEADER_BYTES: u64 = 1024 * 1024;
/// One frame may decompress to no more than this.
const MAX_DECOMPRESSED_FRAME_BYTES: usize = 16 * 1024 * 1024;
/// Decompressed records processed for one file in one call; the rest waits for the next call.
const MAX_DECOMPRESSED_PER_CALL: usize = 8 * 1024 * 1024;
/// One JSON record larger than this is skipped without parsing (tool output can be huge).
const MAX_RECORD_BYTES: usize = 2 * 1024 * 1024;
/// Tool ids and names are stored in events and dedupe keys; keep them small and printable.
const MAX_CALL_ID_BYTES: usize = 200;
const MAX_TOOL_NAME_BYTES: usize = 200;
/// One call may scan at most this many bytes looking for the next frame after corrupt data.
const MAX_RESYNC_BYTES: u64 = 16 * 1024 * 1024;
/// Candidates checked inside one read before giving up on finding a following frame.
const MAX_RESYNC_CANDIDATES: usize = 64;
/// The first four bytes of every Zstandard frame.
const ZSTD_MAGIC: [u8; 4] = [0x28, 0xb5, 0x2f, 0xfd];
/// A bounded walk of the sessions tree, even when the history is large. The walk collects more
/// than it uses, then keeps the newest logs.
const MAX_WALK_FILES: usize = 4096;
const MAX_FILES_PER_SCAN: usize = 1024;
const MAX_DEPTH: usize = 4;

#[derive(Debug, Clone)]
struct Header {
    id: String,
    created_at: i64,
    cwd: Option<String>,
    origin: Option<String>,
}

#[derive(Debug, Clone)]
struct OpenCall {
    name: String,
    state: AgentState,
    target: Option<String>,
}

#[derive(Debug, Default)]
struct FileState {
    /// The DSH home this file belongs to (the sessions root's parent).
    home: PathBuf,
    /// End of the last complete frame (or line) handed to the parser.
    offset: u64,
    header: Option<Header>,
    /// `dsh:<header id>`.
    session_id: Option<String>,
    live: bool,
    /// Set by an inferred exit: records older than this never revive the session.
    ended_at_ms: Option<i64>,
    open_calls: HashMap<String, OpenCall>,
    /// Complete frames remain after the bounded read.
    pending: bool,
    /// A plain JSONL line larger than the record bound is being skipped.
    skip_line: bool,
}

pub struct DeepSeekAdapter {
    roots: Vec<PathBuf>,
    new_roots: Vec<PathBuf>,
    files: HashMap<PathBuf, FileState>,
    started: bool,
    last_full_scan_ms: i64,
    /// Product process identities from the last poll; a start/stop forces a file walk even when
    /// the watcher is active.
    product_ids: Vec<(u32, i64)>,
}

impl DeepSeekAdapter {
    pub fn new(home: &Path) -> Self {
        DeepSeekAdapter {
            roots: vec![home.join(".dsh").join(SESSIONS)],
            new_roots: Vec::new(),
            files: HashMap::new(),
            started: false,
            last_full_scan_ms: 0,
            product_ids: Vec::new(),
        }
    }

    /// Products from the latest scan, with the key that matched. Cloned so the adapter can mutate
    /// its own state while checking them.
    fn products(ctx: &SourceCtx) -> Vec<(&'static str, ProductProcess)> {
        PRODUCTS
            .iter()
            .flat_map(|key| {
                ctx.procs
                    .product_processes(key)
                    .iter()
                    .cloned()
                    .map(move |p| (*key, p))
            })
            .collect()
    }

    /// A process's DSH home can differ from `~/.dsh` (`DSH_HOME`); learn its sessions root and
    /// report whether a new root must be walked now.
    fn learn_roots(&mut self, products: &[(&str, ProductProcess)]) -> bool {
        let mut learned = false;
        for (_, p) in products {
            let Some(config) = &p.config_dir else {
                continue;
            };
            let root = config.join(SESSIONS);
            if !self.roots.iter().any(|r| same_folder(r, &root)) {
                self.roots.push(root.clone());
                self.new_roots.push(root);
                learned = true;
            }
        }
        learned
    }

    /// Reads one log. A history file is skipped to the end (its header is parsed only when the
    /// file first grows); a live file is read from the last complete frame, so appends are picked
    /// up once.
    fn read_file(
        &mut self,
        path: &Path,
        home: &Path,
        products: &[(&str, ProductProcess)],
        now_ms: i64,
        out: &mut Vec<AgentEvent>,
    ) {
        let Ok(size) = std::fs::metadata(path).map(|m| m.len()) else {
            return;
        };
        let state = self
            .files
            .entry(path.to_path_buf())
            .or_insert_with(|| FileState {
                home: home.to_path_buf(),
                ..Default::default()
            });
        if size < state.offset {
            // The log was replaced or truncated: its old cursor no longer means anything.
            *state = FileState {
                home: home.to_path_buf(),
                ..Default::default()
            };
        }
        if state.header.is_none() && !self.started && quiet_for_ms(path) > QUIET_END_MS {
            // At startup an old log is history: do not even read its header unless it grows.
            state.offset = size;
            state.pending = false;
            return;
        }
        if state.header.is_none() {
            // A file skipped as history already has its cursor at the old end. Reading its header
            // later must not move that cursor back and replay the old log on the first append.
            let skipped_to = state.offset;
            let Some((header, header_len)) = read_header(path) else {
                // A torn header is retried when the file grows; an unreadable one is left alone.
                if size < MAX_HEADER_BYTES {
                    return;
                }
                state.offset = size;
                return;
            };
            state.session_id = Some(format!("dsh:{}", header.id));
            state.header = Some(header);
            state.offset = skipped_to.max(header_len);
        }
        let header = state.header.clone().expect("set above");
        if header.origin.is_some() {
            // Subagent and side conversations are separate child sessions; the parent scope owns
            // them, and this adapter follows the main session only.
            state.offset = size;
            state.pending = false;
            return;
        }

        let fresh = quiet_for_ms(path) <= QUIET_END_MS;
        let matching = fresh && matches_product(&header, home, products);
        if !self.started && !matching {
            // History: never replayed, but its header is remembered so a later append can start it.
            state.offset = size;
            state.pending = false;
            return;
        }
        if !matching && !state.live {
            state.offset = size;
            state.pending = false;
            return;
        }
        if !state.live {
            state.live = true;
            let revived = state.ended_at_ms.take();
            let ts = revived.map_or_else(|| sane_ts(header.created_at, now_ms), |_| now_ms);
            let sid = state.session_id.clone().expect("set with the header");
            out.push(AgentEvent {
                agent_name: Some("DeepSeek Harness".to_string()),
                workspace: header.cwd.clone(),
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::Generic,
                    &sid,
                    MAIN_AGENT,
                    EventKind::SessionStarted,
                    ts,
                    EventSource::SessionFile,
                    format!("deepseek:{sid}:main:started"),
                )
            });
        }

        let pending = if is_compressed(path) {
            read_compressed(path, state, now_ms, out)
        } else {
            read_plain(path, state, now_ms, out)
        };
        state.pending = pending;
    }

    /// Ends sessions whose process is gone or whose log has stayed quiet.
    fn end_not_live(
        &mut self,
        products: &[(&str, ProductProcess)],
        now_ms: i64,
        out: &mut Vec<AgentEvent>,
    ) {
        let ended: Vec<PathBuf> = self
            .files
            .iter()
            .filter(|(path, state)| {
                state.live
                    && !(quiet_for_ms(path) <= QUIET_END_MS
                        && state
                            .header
                            .as_ref()
                            .is_some_and(|h| matches_product(h, &state.home, products)))
            })
            .map(|(path, _)| path.clone())
            .collect();
        for path in ended {
            let Some(state) = self.files.get_mut(&path) else {
                continue;
            };
            let Some(sid) = state.session_id.clone() else {
                continue;
            };
            let workspace = state.header.as_ref().and_then(|h| h.cwd.clone());
            state.live = false;
            state.ended_at_ms = Some(now_ms);
            for (call_id, call) in state.open_calls.drain() {
                out.push(AgentEvent {
                    state: Some(call.state),
                    status: Some(ActivityStatus::Failed),
                    tool_name: Some(call.name),
                    target: call.target,
                    workspace: workspace.clone(),
                    evidence: Evidence::Inferred,
                    ..AgentEvent::new(
                        Harness::Generic,
                        &sid,
                        MAIN_AGENT,
                        EventKind::ToolFailed,
                        now_ms,
                        EventSource::Process,
                        format!("deepseek:{sid}:main:tool:{call_id}:failed"),
                    )
                });
            }
            out.push(AgentEvent {
                workspace,
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::Generic,
                    &sid,
                    MAIN_AGENT,
                    EventKind::SessionEnded,
                    now_ms,
                    EventSource::Process,
                    format!("deepseek:{sid}:main:ended:{now_ms}"),
                )
            });
        }
    }

    fn home_for(&self, path: &Path) -> Option<PathBuf> {
        self.roots
            .iter()
            .find(|root| under(path, root))
            .and_then(|root| root.parent().map(Path::to_path_buf))
    }

    /// One poll with the products from the latest scan. A product start/stop forces the file walk
    /// even while the watcher is active; otherwise a recent session that existed before the start
    /// would wait for the once-a-minute fallback.
    fn poll_products(
        &mut self,
        ctx: &mut SourceCtx,
        products: &[(&'static str, ProductProcess)],
        out: &mut Vec<AgentEvent>,
    ) {
        let ids: Vec<(u32, i64)> = products
            .iter()
            .map(|(_, product)| (product.pid, product.start_unix_s))
            .collect();
        let products_changed = ids != self.product_ids;
        self.product_ids = ids;
        let learned = self.learn_roots(products);
        let full = products_changed
            || learned
            || !self.started
            || !ctx.watcher_active
            || ctx.now_ms < self.last_full_scan_ms
            || ctx.now_ms - self.last_full_scan_ms >= FULL_SCAN_MS;
        if full {
            self.last_full_scan_ms = ctx.now_ms;
            for (path, home) in collect_session_files(&self.roots) {
                self.read_file(&path, &home, products, ctx.now_ms, out);
            }
        } else {
            let pending: Vec<(PathBuf, PathBuf)> = self
                .files
                .iter()
                .filter(|(_, state)| state.pending)
                .map(|(path, state)| (path.clone(), state.home.clone()))
                .collect();
            for (path, home) in pending {
                self.read_file(&path, &home, products, ctx.now_ms, out);
            }
        }
        self.end_not_live(products, ctx.now_ms, out);
        self.started = true;
    }
}

impl HarnessAdapter for DeepSeekAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        self.roots
            .iter()
            .filter(|root| root.is_dir())
            .cloned()
            .collect()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_roots)
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.roots
            .iter()
            .filter_map(|root| root.parent())
            .filter(|home| home.is_dir())
            .map(Path::to_path_buf)
            .collect()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = Self::products(ctx);
        self.poll_products(ctx, &products, out);
    }

    fn on_paths_changed(
        &mut self,
        paths: &[PathBuf],
        ctx: &mut SourceCtx,
        out: &mut Vec<AgentEvent>,
    ) {
        let products = Self::products(ctx);
        for path in paths {
            if !is_v4(path) {
                continue;
            }
            let Some(home) = self.home_for(path) else {
                continue;
            };
            self.read_file(path, &home, &products, ctx.now_ms, out);
        }
    }

    fn on_process(&mut self, _diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        // A product process is not a `Harness` process, so the diff says nothing about DSH. Poll
        // the latest product scan instead; `poll_products` notices a product start/stop.
        self.rescan(ctx, out);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.files
            .values()
            .filter(|state| state.live)
            .filter_map(|state| {
                state
                    .session_id
                    .clone()
                    .map(|sid| (sid, MAIN_AGENT.to_string()))
            })
            .collect()
    }
}

fn is_compressed(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext == "zstd")
}

fn is_v4(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name == V4_COMPRESSED || name == V4_PLAIN)
}

fn under(path: &Path, root: &Path) -> bool {
    let p = path.to_string_lossy().replace('/', "\\").to_lowercase();
    let r = root
        .to_string_lossy()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_lowercase();
    p.starts_with(&format!("{r}\\"))
}

fn sane_ts(ts: i64, now_ms: i64) -> i64 {
    if ts > 0 && ts <= now_ms + 5_000 {
        ts
    } else {
        now_ms
    }
}

/// Harness-provided tool metadata is stored in events and dedupe keys. Keep it small and free of
/// control characters; an invalid value is dropped rather than truncated into a different name.
fn safe_meta(value: &str, max: usize) -> Option<&str> {
    (!value.is_empty() && value.len() <= max && !value.chars().any(|c| c.is_control()))
        .then_some(value)
}

fn matches_product(header: &Header, home: &Path, products: &[(&str, ProductProcess)]) -> bool {
    let cwd = header.cwd.as_deref().map(Path::new);
    products.iter().any(|(key, process)| {
        let same_home = process
            .config_dir
            .as_deref()
            .is_some_and(|dir| same_folder(dir, home));
        if !same_home {
            return false;
        }
        // The desktop app runs from its install folder, not the workspace folder; its DSH home is
        // the shared session source. The CLIs join a session by their working folder.
        *key == "deepseek_desktop"
            || match (process.cwd.as_deref(), cwd) {
                (Some(process_cwd), Some(session_cwd)) => same_folder(process_cwd, session_cwd),
                _ => true,
            }
    })
}

/// The first frame's header and its length in bytes, or None when the file is not a complete v4
/// header yet.
fn read_header(path: &Path) -> Option<(Header, u64)> {
    let size = std::fs::metadata(path).ok()?.len();
    if is_compressed(path) {
        let mut want = size.min(64 * 1024) as usize;
        loop {
            let buf = read_at(path, 0, want)?;
            if let Ok(frame_len) = zstd::zstd_safe::find_frame_compressed_size(&buf)
                && frame_len <= buf.len()
            {
                let decoded = decode_frame(&buf[..frame_len])?;
                let line = std::str::from_utf8(&decoded).ok()?.lines().next()?;
                return Some((parse_header(line)?, frame_len as u64));
            }
            if want as u64 >= size || want as u64 >= MAX_HEADER_BYTES {
                return None;
            }
            want = size.min((want * 2) as u64) as usize;
        }
    }
    let buf = read_at(path, 0, size.min(MAX_HEADER_BYTES) as usize)?;
    let end = buf.iter().position(|b| *b == b'\n')?;
    let line = std::str::from_utf8(&buf[..end])
        .ok()?
        .trim_end_matches('\r');
    Some((parse_header(line)?, end as u64 + 1))
}

#[derive(Debug, Deserialize)]
struct HeaderLine {
    #[serde(rename = "type")]
    kind: Option<String>,
    version: Option<u64>,
    id: Option<String>,
    #[serde(rename = "createdAt")]
    created_at: Option<i64>,
    cwd: Option<String>,
    origin: Option<String>,
    #[serde(rename = "isSeeded")]
    is_seeded: Option<bool>,
    #[serde(rename = "delegationDepth")]
    delegation_depth: Option<u64>,
}

fn parse_header(line: &str) -> Option<Header> {
    let line: HeaderLine = serde_json::from_str(line).ok()?;
    if line.kind.as_deref() != Some("session") || line.version != Some(4) {
        return None;
    }
    let id = line.id?.trim().to_string();
    if id.is_empty() || id.len() > 200 {
        return None;
    }
    let created_at = line.created_at.filter(|ts| *ts >= 0)?;
    if line.is_seeded.is_none() || line.delegation_depth.is_none() {
        return None;
    }
    Some(Header {
        id,
        created_at,
        cwd: line.cwd.filter(|cwd| !cwd.is_empty()),
        origin: line.origin,
    })
}

#[derive(Debug, Default, Deserialize)]
struct Record {
    #[serde(rename = "type")]
    kind: Option<String>,
    seq: Option<u64>,
    time: Option<i64>,
    data: Option<RecordData>,
}

#[derive(Debug, Default, Deserialize)]
struct RecordData {
    source: Option<Source>,
    #[serde(rename = "callId")]
    call_id: Option<String>,
    name: Option<String>,
    message: Option<ResultMessage>,
    reason: Option<Reason>,
    #[serde(rename = "toolName")]
    tool_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Source {
    kind: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ResultMessage {
    #[serde(rename = "toolCallId")]
    tool_call_id: Option<String>,
    #[serde(rename = "isError")]
    is_error: Option<bool>,
}

/// `turn/end` carries `reason: { kind }`; `approval/asked` uses `reason` as a string. Both are
/// accepted, and a string reason is ignored without being held.
#[derive(Debug)]
struct Reason {
    kind: Option<String>,
}

impl<'de> Deserialize<'de> for Reason {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        struct ReasonVisitor;

        impl<'de> serde::de::Visitor<'de> for ReasonVisitor {
            type Value = Reason;

            fn expecting(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
                formatter.write_str("a turn-end reason object")
            }

            fn visit_map<A>(self, mut map: A) -> Result<Reason, A::Error>
            where
                A: serde::de::MapAccess<'de>,
            {
                let mut kind = None;
                while let Some(key) = map.next_key::<String>()? {
                    if key == "kind" {
                        kind = map.next_value::<Option<String>>()?;
                    } else {
                        let _ = map.next_value::<serde::de::IgnoredAny>()?;
                    }
                }
                Ok(Reason { kind })
            }

            fn visit_str<E>(self, _: &str) -> Result<Reason, E>
            where
                E: serde::de::Error,
            {
                Ok(Reason { kind: None })
            }

            fn visit_unit<E>(self) -> Result<Reason, E>
            where
                E: serde::de::Error,
            {
                Ok(Reason { kind: None })
            }
        }

        deserializer.deserialize_any(ReasonVisitor)
    }
}

fn decode_frame(frame: &[u8]) -> Option<Vec<u8>> {
    let capacity = match zstd::zstd_safe::get_frame_content_size(frame) {
        Ok(Some(size)) => usize::try_from(size)
            .ok()
            .filter(|size| *size <= MAX_DECOMPRESSED_FRAME_BYTES)?,
        Ok(None) => MAX_DECOMPRESSED_FRAME_BYTES,
        Err(_) => return None,
    };
    if capacity == 0 {
        return Some(Vec::new());
    }
    zstd::bulk::decompress(frame, capacity).ok()
}

/// Reads complete appended frames. Returns true when a complete frame is still waiting (the
/// per-call budget ran out); a torn tail waits for the next write. Corrupt bytes are skipped only
/// at a complete following frame, and the search for it is bounded per call.
fn read_compressed(
    path: &Path,
    state: &mut FileState,
    now_ms: i64,
    out: &mut Vec<AgentEvent>,
) -> bool {
    let mut budget = MAX_DECOMPRESSED_PER_CALL;
    let mut resync_left = MAX_RESYNC_BYTES;
    loop {
        if budget == 0 {
            return true;
        }
        let Ok(size) = std::fs::metadata(path).map(|m| m.len()) else {
            return false;
        };
        if state.offset >= size {
            return false;
        }
        let remaining = size - state.offset;
        let mut buf = match read_at(
            path,
            state.offset,
            remaining.min(READ_CHUNK_BYTES as u64) as usize,
        ) {
            Some(buf) if !buf.is_empty() => buf,
            _ => return false,
        };
        loop {
            match zstd::zstd_safe::find_frame_compressed_size(&buf) {
                Ok(frame_len) if frame_len <= buf.len() => {
                    if frame_len == 0 {
                        return false;
                    }
                    if frame_len > MAX_FRAME_BYTES {
                        if let Some(pos) = next_frame_candidate(&buf[..frame_len]) {
                            if move_to_candidate(state, pos, &mut resync_left) {
                                return true;
                            }
                            break;
                        }
                        tracing::warn!(path = %crate::monitor::log_path::log_path(path), bytes = frame_len, "skipping oversized DeepSeek frame");
                        state.offset += frame_len as u64;
                        buf.drain(..frame_len);
                        continue;
                    }
                    let Some(decoded) = decode_frame(&buf[..frame_len]) else {
                        if let Some(pos) = next_frame_candidate(&buf[..frame_len]) {
                            if move_to_candidate(state, pos, &mut resync_left) {
                                return true;
                            }
                            break;
                        }
                        tracing::warn!(path = %crate::monitor::log_path::log_path(path), "skipping a DeepSeek frame that cannot be decoded");
                        state.offset += frame_len as u64;
                        buf.drain(..frame_len);
                        continue;
                    };
                    budget = budget.saturating_sub(decoded.len());
                    process_bytes(&decoded, state, now_ms, out);
                    state.offset += frame_len as u64;
                    buf.drain(..frame_len);
                    if budget == 0 {
                        break;
                    }
                }
                Ok(frame_len) => {
                    if frame_len == 0 {
                        return false;
                    }
                    if frame_len as u64 > remaining {
                        // A torn tail or a corrupt declared length. A complete later frame is
                        // the only safe resync target; otherwise wait for the append.
                        if let Some(pos) = next_frame_candidate(&buf) {
                            if move_to_candidate(state, pos, &mut resync_left) {
                                return true;
                            }
                            break;
                        }
                        return false;
                    }
                    if frame_len > MAX_FRAME_BYTES {
                        if let Some(pos) = next_frame_candidate(&buf) {
                            if move_to_candidate(state, pos, &mut resync_left) {
                                return true;
                            }
                            break;
                        }
                        tracing::warn!(path = %crate::monitor::log_path::log_path(path), bytes = frame_len, "skipping oversized DeepSeek frame");
                        state.offset += frame_len as u64;
                        break;
                    }
                    match read_at(path, state.offset, frame_len) {
                        Some(full) if full.len() >= frame_len => buf = full,
                        _ => return false,
                    }
                }
                Err(_) => {
                    // A corrupt frame, or a frame header that needs more bytes. A complete
                    // following frame is the only safe resync target; otherwise read more or wait
                    // for an append, so a genuinely torn frame still retries.
                    if let Some(pos) = next_frame_candidate(&buf) {
                        tracing::warn!(path = %crate::monitor::log_path::log_path(path), bytes = pos, "resynchronising past corrupt DeepSeek bytes");
                        if move_to_candidate(state, pos, &mut resync_left) {
                            return true;
                        }
                        break;
                    }
                    if buf.len() as u64 >= remaining {
                        return false;
                    }
                    if buf.len() < MAX_FRAME_BYTES {
                        let want = remaining
                            .min((buf.len() as u64 * 2).max(READ_CHUNK_BYTES as u64))
                            .min(MAX_FRAME_BYTES as u64)
                            as usize;
                        match read_at(path, state.offset, want) {
                            Some(more) if more.len() > buf.len() => {
                                buf = more;
                                continue;
                            }
                            _ => return false,
                        }
                    }
                    // Bounded recovery: no complete following frame is visible within the read
                    // bound. Advance with a 3-byte overlap so a magic split across reads is not
                    // lost, and resume on the next call if the scan budget ran out.
                    let advance = buf.len().saturating_sub(3).max(1) as u64;
                    tracing::warn!(path = %crate::monitor::log_path::log_path(path), bytes = advance, "skipping bytes without a complete DeepSeek frame");
                    state.offset += advance;
                    resync_left = resync_left.saturating_sub(advance);
                    if resync_left == 0 {
                        return true;
                    }
                    break;
                }
            }
        }
    }
}

/// Moves the cursor to a candidate frame and reports whether the per-call resync budget is now
/// exhausted (the caller then returns a pending read instead of scanning on).
fn move_to_candidate(state: &mut FileState, pos: usize, resync_left: &mut u64) -> bool {
    state.offset += pos as u64;
    *resync_left = resync_left.saturating_sub(pos as u64);
    *resync_left == 0
}

/// The first byte after `buf[0]` that starts a complete Zstandard frame header. A false magic
/// inside compressed data is rejected by the frame-header check.
fn next_frame_candidate(buf: &[u8]) -> Option<usize> {
    let mut from = 1;
    let mut checked = 0;
    while from + 4 <= buf.len() {
        let Some(rel) = buf[from..]
            .windows(4)
            .position(|window| window == ZSTD_MAGIC.as_slice())
        else {
            break;
        };
        let pos = from + rel;
        checked += 1;
        if checked > MAX_RESYNC_CANDIDATES {
            break;
        }
        if matches!(
            zstd::zstd_safe::get_frame_header(&buf[pos..]),
            Ok(zstd::zstd_safe::FrameHeaderStatus::Complete(_))
        ) {
            return Some(pos);
        }
        from = pos + 1;
    }
    None
}

/// Reads complete plain JSONL lines. Returns true when more complete data remains.
fn read_plain(path: &Path, state: &mut FileState, now_ms: i64, out: &mut Vec<AgentEvent>) -> bool {
    let mut budget = MAX_DECOMPRESSED_PER_CALL;
    loop {
        if budget == 0 {
            return true;
        }
        let Ok(size) = std::fs::metadata(path).map(|m| m.len()) else {
            return false;
        };
        if state.offset >= size {
            return false;
        }
        let remaining = size - state.offset;
        let want = remaining.min(MAX_RECORD_BYTES as u64 + READ_CHUNK_BYTES as u64) as usize;
        let Some(buf) = read_at(path, state.offset, want) else {
            return false;
        };
        if buf.is_empty() {
            return false;
        }
        if state.skip_line {
            let Some(end) = buf.iter().position(|b| *b == b'\n') else {
                if buf.len() as u64 >= remaining {
                    return false;
                }
                state.offset += buf.len() as u64;
                continue;
            };
            state.offset += end as u64 + 1;
            state.skip_line = false;
            continue;
        }

        let mut consumed = 0;
        let mut complete = false;
        for line in buf.split_inclusive(|b| *b == b'\n') {
            let Some(record) = line.strip_suffix(b"\n") else {
                break;
            };
            let record = record.strip_suffix(b"\r").unwrap_or(record);
            if record.len() > MAX_RECORD_BYTES {
                consumed += line.len();
                complete = true;
                continue;
            }
            if record.len() > budget {
                state.offset += consumed as u64;
                return true;
            }
            budget -= record.len();
            if let Ok(text) = std::str::from_utf8(record)
                && !text.is_empty()
            {
                process_line(text, state, now_ms, out);
            }
            consumed += line.len();
            complete = true;
        }
        state.offset += consumed as u64;
        if !complete {
            // The line is longer than one bounded read: drop it up to its newline.
            if buf.len() as u64 >= remaining {
                return false;
            }
            state.skip_line = true;
            state.offset += buf.len() as u64;
        }
    }
}

fn process_bytes(bytes: &[u8], state: &mut FileState, now_ms: i64, out: &mut Vec<AgentEvent>) {
    for line in bytes.split(|b| *b == b'\n') {
        if line.len() > MAX_RECORD_BYTES {
            continue;
        }
        if let Ok(text) = std::str::from_utf8(line) {
            let text = text.trim_end_matches('\r');
            if !text.is_empty() {
                process_line(text, state, now_ms, out);
            }
        }
    }
}

/// Turns one verified v4 record into an event. Unknown records are ignored. No content field is
/// part of any struct here, so prompt/tool text is skipped rather than held.
fn process_line(line: &str, state: &mut FileState, now_ms: i64, out: &mut Vec<AgentEvent>) {
    let Ok(record) = serde_json::from_str::<Record>(line) else {
        return;
    };
    let (Some(kind), Some(seq)) = (record.kind, record.seq) else {
        return;
    };
    let ts = record
        .time
        .filter(|ts| *ts > 0 && *ts <= now_ms + 5_000)
        .unwrap_or(now_ms);
    if state.ended_at_ms.is_some_and(|end| ts <= end) {
        return;
    }
    let Some(sid) = state.session_id.clone() else {
        return;
    };
    let data = record.data.unwrap_or_default();
    let key = |suffix: String| format!("deepseek:{sid}:main:{suffix}");
    match kind.as_str() {
        "user/message" => {
            // Synthetic context (AGENTS.md, notices, goals) is not a human prompt.
            if data.source.and_then(|source| source.kind).as_deref() != Some("user") {
                return;
            }
            out.push(event_base(
                state,
                EventKind::PromptSubmitted,
                ts,
                key(format!("prompt:{seq}")),
                EventSource::Transcript,
                Evidence::Observed,
            ));
        }
        "tool/call" => {
            let Some(call_id) = data
                .call_id
                .as_deref()
                .and_then(|id| safe_meta(id, MAX_CALL_ID_BYTES))
            else {
                return;
            };
            let Some(name) = data
                .name
                .as_deref()
                .and_then(|name| safe_meta(name, MAX_TOOL_NAME_BYTES))
            else {
                return;
            };
            let classified = classify_tool(name, &Value::Null);
            state.open_calls.insert(
                call_id.to_string(),
                OpenCall {
                    name: name.to_string(),
                    state: classified.state,
                    target: classified.target.clone(),
                },
            );
            out.push(AgentEvent {
                state: Some(classified.state),
                evidence: classified.evidence,
                status: Some(ActivityStatus::Started),
                tool_name: Some(name.to_string()),
                target: classified.target,
                ..event_base(
                    state,
                    EventKind::ToolStarted,
                    ts,
                    key(format!("tool:{call_id}:start")),
                    EventSource::Transcript,
                    Evidence::Observed,
                )
            });
        }
        "tool/result" => {
            let Some(message) = data.message else { return };
            let Some(call_id) = message
                .tool_call_id
                .as_deref()
                .and_then(|id| safe_meta(id, MAX_CALL_ID_BYTES))
            else {
                return;
            };
            let call = state.open_calls.remove(call_id);
            // A missing `isError` is not success: the file only says the tool finished.
            let (event_kind, status) = match message.is_error {
                Some(true) => (EventKind::ToolFailed, Some(ActivityStatus::Failed)),
                Some(false) => (EventKind::ToolFinished, Some(ActivityStatus::Succeeded)),
                None => (EventKind::ToolFinished, None),
            };
            out.push(AgentEvent {
                state: call.as_ref().map(|call| call.state),
                evidence: Evidence::Observed,
                status,
                tool_name: call.as_ref().map(|call| call.name.clone()),
                target: call.and_then(|call| call.target),
                ..event_base(
                    state,
                    event_kind,
                    ts,
                    key(format!("tool:{call_id}:end")),
                    EventSource::Transcript,
                    Evidence::Observed,
                )
            });
        }
        "turn/end" => {
            let reason = data
                .reason
                .and_then(|reason| reason.kind)
                .unwrap_or_default();
            let (event_kind, evidence, agent_state) = match reason.as_str() {
                "completed" => (
                    EventKind::TurnCompleted,
                    Evidence::Observed,
                    Some(AgentState::Completed),
                ),
                // The unified vocabulary has no separate failed-turn kind. A failed turn with no
                // tool is the existing failure signal, with no tool name attached.
                "error" => (
                    EventKind::ToolFailed,
                    Evidence::Observed,
                    Some(AgentState::Error),
                ),
                _ => (EventKind::TurnCompleted, Evidence::Inferred, None),
            };
            out.push(AgentEvent {
                state: agent_state,
                evidence,
                ..event_base(
                    state,
                    event_kind,
                    ts,
                    key(format!("turn:{seq}")),
                    EventSource::Transcript,
                    evidence,
                )
            });
        }
        "approval/asked" => {
            let tool_name = data
                .tool_name
                .as_deref()
                .and_then(|name| safe_meta(name, MAX_TOOL_NAME_BYTES))
                .map(str::to_owned);
            out.push(AgentEvent {
                tool_name,
                evidence: Evidence::Observed,
                ..event_base(
                    state,
                    EventKind::PermissionRequested,
                    ts,
                    key(format!("approval:{seq}")),
                    EventSource::Transcript,
                    Evidence::Observed,
                )
            });
        }
        _ => {}
    }
}

fn event_base(
    state: &FileState,
    kind: EventKind,
    ts_ms: i64,
    dedupe_key: String,
    source: EventSource,
    evidence: Evidence,
) -> AgentEvent {
    let sid = state.session_id.as_deref().unwrap_or_default();
    AgentEvent {
        workspace: state.header.as_ref().and_then(|header| header.cwd.clone()),
        evidence,
        ..AgentEvent::new(
            Harness::Generic,
            sid,
            MAIN_AGENT,
            kind,
            ts_ms,
            source,
            dedupe_key,
        )
    }
}

fn read_at(path: &Path, offset: u64, len: usize) -> Option<Vec<u8>> {
    let mut file = File::open(path).ok()?;
    file.seek(SeekFrom::Start(offset)).ok()?;
    let mut buf = vec![0; len];
    let mut read = 0;
    while read < len {
        let count = file.read(&mut buf[read..]).ok()?;
        if count == 0 {
            break;
        }
        read += count;
    }
    buf.truncate(read);
    Some(buf)
}

fn collect_session_files(roots: &[PathBuf]) -> Vec<(PathBuf, PathBuf)> {
    let mut files = Vec::new();
    for root in roots {
        let home = root
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| root.clone());
        collect_dir(root, &home, 0, &mut files);
    }
    // A live session is fresh, so keep the newest logs when a long history hits the walk bound.
    let mut ranked: Vec<(i64, PathBuf, PathBuf)> = files
        .into_iter()
        .map(|(path, home)| {
            let modified = std::fs::metadata(&path)
                .and_then(|meta| meta.modified())
                .ok()
                .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |age| age.as_millis() as i64);
            (modified, path, home)
        })
        .collect();
    ranked.sort_by(|left, right| right.0.cmp(&left.0).then_with(|| left.1.cmp(&right.1)));
    ranked.truncate(MAX_FILES_PER_SCAN);
    ranked
        .into_iter()
        .map(|(_, path, home)| (path, home))
        .collect()
}

fn collect_dir(dir: &Path, home: &Path, depth: usize, out: &mut Vec<(PathBuf, PathBuf)>) {
    if depth > MAX_DEPTH || out.len() >= MAX_WALK_FILES {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= MAX_WALK_FILES {
            return;
        }
        let path = entry.path();
        if path.is_dir() {
            collect_dir(&path, home, depth + 1, out);
        } else if is_v4(&path) {
            out.push((path, home.to_path_buf()));
        }
    }
}
