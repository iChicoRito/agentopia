//! Passive monitoring of Command Code's v3 project transcripts. The CLI commits
//! completed turns to disk, so an open process alone cannot establish activity.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Deserialize;
use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{FULL_SCAN_MS, HarnessAdapter, SourceCtx};
use crate::events::time::parse_rfc3339_ms;
use crate::events::{AgentEvent, EventKind, EventSource, Evidence, Harness, MAIN_AGENT, agent_key};
use crate::monitor::process::{ProcessDiff, ProductProcess};

const HEADER_BYTES: u64 = 8 * 1024;
const PRODUCT: &str = "command_code";

#[derive(Deserialize)]
struct Header {
    #[serde(rename = "type")]
    kind: String,
    version: u32,
    id: String,
    cwd: PathBuf,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Entry {
    Message {
        id: String,
        timestamp: String,
        message: Message,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct Message {
    role: String,
    content: Value,
}

struct Live {
    cwd: PathBuf,
    activity_ms: i64,
}

pub struct CommandCodeAdapter {
    root: PathBuf,
    live: HashMap<String, Live>,
    processes: HashSet<(u32, i64)>,
    last_scan_ms: i64,
    watching_root: bool,
    new_root: bool,
}

impl CommandCodeAdapter {
    pub fn new(home: &Path) -> Self {
        let root = home.join(".commandcode").join("projects");
        Self {
            watching_root: root.is_dir(),
            root,
            live: HashMap::new(),
            processes: HashSet::new(),
            last_scan_ms: 0,
            new_root: false,
        }
    }

    fn read(&mut self, path: &Path, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Ok(relative) = path.strip_prefix(&self.root) else {
            return;
        };
        let recent = ctx.now_ms.saturating_sub(QUIET_END_MS);
        if relative.components().count() != 2 || path.extension().is_none_or(|ext| ext != "jsonl") {
            return;
        }
        let Some(modified) = modified_ms(path).filter(|ms| *ms >= recent) else {
            return;
        };
        let Some(header) = read_header(path) else {
            return;
        };
        let products = ctx.procs.product_processes(PRODUCT);
        let Some(started) = product_start(products, &header.cwd) else {
            return;
        };
        if modified < started {
            return;
        }
        let sid = format!("command-code:{}", header.id);
        let Ok(lines) = ctx.tailer.read_new_lines(path) else {
            return;
        };
        let mut events = lines
            .iter()
            .filter_map(|line| parse_message(line, &sid, recent.max(started), ctx.now_ms))
            .peekable();
        let restored = ctx.restored_agents.contains(&agent_key(Harness::Generic, &sid, MAIN_AGENT));
        let Some(activity_ms) = events.peek().map(|e| e.ts_ms).or_else(|| restored.then_some(modified)) else {
            return;
        };
        let session = self.live.entry(sid.clone()).or_insert_with(|| {
            if !restored {
                out.push(AgentEvent {
                    agent_name: Some("Command Code".into()),
                    workspace: Some(header.cwd.to_string_lossy().into_owned()),
                    evidence: Evidence::Inferred,
                    ..AgentEvent::new(
                        Harness::Generic,
                        &sid,
                        MAIN_AGENT,
                        EventKind::SessionStarted,
                        activity_ms,
                        EventSource::SessionFile,
                        format!("{sid}:start:{activity_ms}"),
                    )
                });
            }
            Live {
                cwd: header.cwd,
                activity_ms,
            }
        });
        for event in events {
            session.activity_ms = session.activity_ms.max(event.ts_ms);
            out.push(event);
        }
    }
}

impl HarnessAdapter for CommandCodeAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        self.root.is_dir().then(|| self.root.clone()).into_iter().collect()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_root).then(|| self.root.clone()).into_iter().collect()
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.watch_roots()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = ctx.procs.product_processes(PRODUCT);
        let processes: HashSet<_> = products.iter().map(|p| (p.pid, p.start_unix_s)).collect();
        let root_appeared = !self.watching_root && self.root.is_dir();
        self.watching_root |= root_appeared;
        self.new_root |= root_appeared;
        let now = ctx.now_ms;
        let full =
            root_appeared || self.processes != processes || !ctx.watcher_active || !(0..FULL_SCAN_MS).contains(&(now - self.last_scan_ms));
        self.processes = processes;
        if full && !products.is_empty() {
            self.last_scan_ms = now;
            if let Ok(projects) = self.root.read_dir() {
                for project in projects.flatten().filter(|p| p.file_type().is_ok_and(|t| t.is_dir())) {
                    if let Ok(files) = project.path().read_dir() {
                        for file in files.flatten().filter(|f| f.file_type().is_ok_and(|t| t.is_file())) {
                            self.read(&file.path(), ctx, out);
                        }
                    }
                }
            }
        }
        self.live.retain(|sid, s| {
            let process = product_start(products, &s.cwd).is_some_and(|started| started <= s.activity_ms);
            if process && now - s.activity_ms <= QUIET_END_MS {
                return true;
            }
            out.push(AgentEvent {
                evidence: Evidence::Inferred,
                ..AgentEvent::new(
                    Harness::Generic,
                    sid,
                    MAIN_AGENT,
                    EventKind::SessionEnded,
                    now,
                    EventSource::Process,
                    format!("{sid}:end:{now}"),
                )
            });
            false
        });
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if !ctx.procs.product_processes(PRODUCT).is_empty() {
            for path in paths {
                self.read(path, ctx, out);
            }
        }
    }

    fn on_process(&mut self, _: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.rescan(ctx, out);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.live.keys().cloned().map(|sid| (sid, MAIN_AGENT.into())).collect()
    }
}

fn modified_ms(path: &Path) -> Option<i64> {
    i64::try_from(path.metadata().ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis()).ok()
}

fn product_start(products: &[ProductProcess], cwd: &Path) -> Option<i64> {
    products
        .iter()
        .filter(|p| p.cwd.as_deref().is_some_and(|dir| super::codex::same_folder(dir, cwd)))
        .map(|p| p.start_unix_s.saturating_mul(1_000))
        .min()
}

fn structural_id(value: &str) -> bool {
    !value.is_empty() && value.len() <= 128 && value.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}

fn read_header(path: &Path) -> Option<Header> {
    let mut line = String::new();
    BufReader::new(File::open(path).ok()?.take(HEADER_BYTES))
        .read_line(&mut line)
        .ok()?;
    if !line.ends_with('\n') {
        return None;
    }
    let header: Header = serde_json::from_str(&line).ok()?;
    (header.kind == "session"
        && header.version == 3
        && header.cwd.is_absolute()
        && structural_id(&header.id)
        && path.file_stem().is_some_and(|stem| stem == header.id.as_str()))
    .then_some(header)
}

fn parse_message(line: &str, sid: &str, since: i64, now: i64) -> Option<AgentEvent> {
    let Entry::Message { id, timestamp, message } = serde_json::from_str(line).ok()? else {
        return None;
    };
    let ts = parse_rfc3339_ms(&timestamp)?;
    if !(since..=now.saturating_add(5_000)).contains(&ts) || !structural_id(&id) {
        return None;
    }
    let kind = match message.role.as_str() {
        "user" => EventKind::PromptSubmitted,
        "assistant" if is_final_text(&message.content) => EventKind::TurnCompleted,
        _ => return None,
    };
    let mut event = AgentEvent::new(
        Harness::Generic,
        sid,
        MAIN_AGENT,
        kind,
        ts,
        EventSource::Transcript,
        format!("{sid}:{id}"),
    );
    if kind == EventKind::TurnCompleted {
        event.evidence = Evidence::Inferred;
    }
    Some(event)
}

fn is_final_text(content: &Value) -> bool {
    content.as_str().is_some_and(|s| !s.is_empty())
        || content
            .as_array()
            .is_some_and(|parts| parts.iter().any(|part| part["type"] == "text") && parts.iter().all(|part| part["type"] != "tool-call"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::monitor::process::ProcessQuery;
    use crate::monitor::tailer::Tailer;
    use serde_json::json;
    use std::fs::FileTimes;
    use std::time::Duration;

    struct Products(Vec<ProductProcess>);

    impl ProcessQuery for Products {
        fn alive(&self, _: u32, _: Option<i64>) -> bool {
            false
        }

        fn product_processes(&self, id: &str) -> &[ProductProcess] {
            assert_eq!(id, PRODUCT);
            &self.0
        }
    }

    #[test]
    fn current_cli_messages_start_one_session_and_exit_ends_it() {
        let fixture = tempfile::tempdir().unwrap();
        let mut adapter = CommandCodeAdapter::new(fixture.path());
        let cwd = fixture.path().join("workspace");
        let project = adapter.root.join("workspace");
        std::fs::create_dir_all(&project).unwrap();
        let path = project.join("session-1.jsonl");
        let stamp = "2026-07-01T12:00:00.000Z";
        let now = parse_rfc3339_ms(stamp).unwrap();
        let rows = [
            json!({"type": "session", "version": 3, "id": "session-1", "timestamp": stamp, "cwd": cwd}),
            json!({"type": "message", "id": "old", "parentId": null, "timestamp": "2026-07-01T11:59:00.000Z", "message": {"role": "user", "content": "fixture old text"}}),
            json!({"type": "message", "id": "prompt", "parentId": "old", "timestamp": stamp, "message": {"role": "user", "content": "fixture prompt"}}),
            json!({"type": "message", "id": "tool", "parentId": "prompt", "timestamp": stamp, "message": {"role": "assistant", "content": [{"type": "text", "text": "fixture interim"}, {"type": "tool-call", "toolName": "fixture"}]}}),
            json!({"type": "message", "id": "answer", "parentId": "tool", "timestamp": stamp, "message": {"role": "assistant", "content": [{"type": "text", "text": "fixture answer"}]}}),
        ];
        let lines = rows.iter().map(Value::to_string).collect::<Vec<_>>().join("\n");
        std::fs::write(&path, format!("{lines}\n")).unwrap();
        let modified = UNIX_EPOCH + Duration::from_millis(now as u64);
        File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_times(FileTimes::new().set_modified(modified))
            .unwrap();
        let absent = Products(vec![]);
        let present = Products(vec![ProductProcess {
            pid: 7,
            start_unix_s: now / 1_000 - 5,
            cwd: Some(cwd),
            config_dir: None,
        }]);
        let restored_agents = HashSet::new();
        let mut tailer = Tailer::new(HashMap::new());
        let mut ctx = SourceCtx {
            tailer: &mut tailer,
            procs: &absent,
            now_ms: now,
            restored_agents: &restored_agents,
            watcher_active: true,
        };
        let mut events = Vec::new();
        adapter.rescan(&mut ctx, &mut events);
        assert!(events.is_empty());
        ctx.procs = &present;
        adapter.rescan(&mut ctx, &mut events);
        assert_eq!(
            events.iter().map(|event| event.kind).collect::<Vec<_>>(),
            [EventKind::SessionStarted, EventKind::PromptSubmitted, EventKind::TurnCompleted]
        );
        assert_eq!(adapter.live_agents(), [("command-code:session-1".into(), MAIN_AGENT.into())]);
        assert!(!serde_json::to_string(&events).unwrap().contains("fixture prompt"));
        events.clear();
        adapter.on_paths_changed(&[path], &mut ctx, &mut events);
        assert!(events.is_empty());
        ctx.procs = &absent;
        adapter.rescan(&mut ctx, &mut events);
        assert_eq!(events[0].kind, EventKind::SessionEnded);
        assert!(adapter.live_agents().is_empty());
    }
}
