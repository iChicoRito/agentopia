//! Runs the pipeline on its own thread: file watcher, 2 s process scan, 10 s rescan,
//! 1 s timers, 100 ms batches to the UI. Monitoring keeps running while the window is hidden.

use std::collections::HashMap;
use std::panic::AssertUnwindSafe;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicU64;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::mpsc;
use tokio::time::{MissedTickBehavior, interval};

use crate::adapters::antigravity::AntigravityAdapter;
use crate::adapters::claude::ClaudeAdapter;
use crate::adapters::codex::CodexAdapter;
use crate::adapters::deepseek::DeepSeekAdapter;
use crate::adapters::gemini::GeminiAdapter;
use crate::adapters::generic::{self, GenericAdapter};
use crate::adapters::hermes::HermesAdapter;
use crate::adapters::opencode::OpenCodeAdapter;
use crate::adapters::pi::PiAdapter;
use crate::agents::AgentManager;
use crate::desktop;
use crate::events::time::now_ms;
use crate::events::{AgentEvent, AgentView, Harness};
use crate::integrations::install::{self, InstallStatus};
use crate::integrations::installer::{self, HookInfo, HookPaths, HookState};
use crate::integrations::{self, catalog, Integration, Monitoring};
use crate::monitor::pipe_server::{self, HookMessage, PIPE_NAME, READ_TIMEOUT};
use crate::monitor::pipeline::{Output, Pipeline};
use crate::monitor::process::{ProcessQuery, ProcessScanner};
use crate::monitor::watcher;
use crate::notify::{Notice, Notifier, NotifyPrefs};
use crate::settings::{self, AppSettings};
use crate::storage::{Db, Pruned};

/// History is pruned this often (and once right after the startup scan).
const PRUNE_EVERY: Duration = Duration::from_secs(3600);

pub const AGENTS_CHANGED: &str = "agents://changed";
pub const EVENTS_APPENDED: &str = "events://appended";
const MAX_ERRORS: usize = 20;
/// Hook messages waiting for the monitor; more are dropped (the pipe never waits for the monitor).
const HOOK_QUEUE: usize = 1024;
/// `AGENTIC_OFFICE_HOOK_CAPTURE=1` logs the shape (key names, value types) of every hook payload.
const CAPTURE_ENV: &str = "AGENTIC_OFFICE_HOOK_CAPTURE";

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStatus {
    pub config_dirs: Vec<String>,
    pub watched_roots: Vec<String>,
    pub live_processes: usize,
    /// Every known harness: found here or not, and how it is followed.
    pub integrations: Vec<Integration>,
    /// Desktop apps and extra CLIs: installation and process presence only.
    pub products: Vec<catalog::ProductStatus>,
    /// Newest last, at most MAX_ERRORS.
    pub errors: Vec<String>,
    pub started_at_ms: i64,
}

/// Shared with the IPC commands.
#[derive(Clone)]
pub struct RuntimeHandle {
    pub manager: Arc<Mutex<AgentManager>>,
    pub db: Db,
    pub status: Arc<Mutex<MonitorStatus>>,
    pub seq: Arc<AtomicU64>,
    pub hook_paths: HookPaths,
    /// Requests for the monitor thread (settings changed in the window).
    pub control: mpsc::UnboundedSender<Control>,
}

/// What the window asks the monitor thread to change.
#[derive(Debug, Clone, PartialEq)]
pub enum Control {
    /// The user's program names for presence-only agents (already checked).
    SetSignatures(Vec<String>),
    /// Turn following one harness on or off (already saved).
    SetEnabled(Harness, bool),
    /// The Settings screen was saved (retention: prune at once).
    Settings(AppSettings),
    /// The user chose a color (0–15, already checked) for one agent.
    SetColor(String, u8),
}

fn enabled_key(harness: Harness) -> String {
    format!("integration.{}.enabled", harness.as_str())
}

/// Whether the user left this harness on (setting `integration.<harness>.enabled`; on by default).
pub fn saved_enabled(db: &Db, harness: Harness) -> bool {
    db.get_setting(&enabled_key(harness)).ok().flatten().as_deref() != Some("false")
}

pub fn save_enabled(db: &Db, harness: Harness, enabled: bool) -> anyhow::Result<()> {
    db.set_setting(&enabled_key(harness), if enabled { "true" } else { "false" })
}

/// The saved program names for the generic adapter.
pub fn saved_signatures(db: &Db) -> Vec<String> {
    let saved = db.get_setting(generic::SIGNATURES_SETTING).ok().flatten().unwrap_or_default();
    let list: Vec<String> = serde_json::from_str(&saved).unwrap_or_default();
    // checked again: the database is ours, but a bad value must never reach the process scan
    generic::parse_signatures(&list.join(","))
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AgentsChanged<'a> {
    seq: u64,
    agents: &'a [AgentView],
    removed: &'a [String],
}

#[derive(Serialize, Clone)]
struct EventsAppended<'a> {
    events: &'a [AgentEvent],
}

pub fn start(app: AppHandle, db: Db) -> anyhow::Result<RuntimeHandle> {
    let home = app.path().home_dir()?;
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    let extra: Vec<PathBuf> = std::env::var_os("CLAUDE_CONFIG_DIR").map(PathBuf::from).into_iter().collect();
    let claude = ClaudeAdapter::new(&home, appdata.as_deref(), &extra);
    let codex = CodexAdapter::new(&home, std::env::var_os("CODEX_HOME").map(PathBuf::from).as_deref());
    let opencode = OpenCodeAdapter::new(&home);
    let gemini = GeminiAdapter::new(&home);
    let antigravity = AntigravityAdapter::new(&home);
    let deepseek = DeepSeekAdapter::new(&home);
    let command_code = crate::adapters::command_code::CommandCodeAdapter::new(&home);
    let pi = PiAdapter::new(&home);
    let hermes = HermesAdapter::new(&home);
    let adapters: Vec<Box<dyn crate::adapters::HarnessAdapter>> = vec![
        Box::new(claude),
        Box::new(codex),
        Box::new(opencode),
        Box::new(gemini),
        Box::new(antigravity),
        Box::new(deepseek),
        Box::new(command_code),
        Box::new(pi),
        Box::new(hermes),
        Box::new(GenericAdapter::new()),
    ];
    let pipeline = Pipeline::new(db.clone(), adapters)?;
    let (control, controls) = mpsc::unbounded_channel();
    let status = Arc::new(Mutex::new(MonitorStatus { started_at_ms: now_ms(), ..Default::default() }));
    let exe = std::env::current_exe()?;
    let exe_dir = exe.parent().unwrap_or(Path::new("."));
    let hook_paths = HookPaths::new(&home, exe_dir, &app.path().app_local_data_dir()?, &app.path().app_data_dir()?);
    let db_for_status = db.clone();
    let handle = RuntimeHandle {
        manager: pipeline.manager(),
        db,
        status: status.clone(),
        seq: pipeline.seq(),
        hook_paths: hook_paths.clone(),
        control,
    };
    std::thread::Builder::new().name("monitor".into()).spawn(move || {
        match tokio::runtime::Builder::new_current_thread().enable_all().build() {
            Ok(rt) => rt.block_on(run(app, pipeline, status, hook_paths, db_for_status, controls)),
            Err(e) => record_error(&status, format!("monitor could not start: {e}")),
        }
    })?;
    Ok(handle)
}

async fn run(
    app: AppHandle,
    mut pipeline: Pipeline,
    status: Arc<Mutex<MonitorStatus>>,
    hook_paths: HookPaths,
    db: Db,
    mut controls: mpsc::UnboundedReceiver<Control>,
) {
    let mut scanner = match ProcessScanner::new() {
        Ok(s) => s,
        Err(e) => return record_error(&status, format!("cannot see running programs: {e}")),
    };
    for harness in pipeline_harnesses(&pipeline) {
        if !saved_enabled(&db, harness) {
            pipeline.set_enabled(harness, false, &[], now_ms());
        }
    }
    let mut signatures = saved_signatures(&db);
    scanner.set_generic(signatures.clone());
    let (tx, mut changes) = mpsc::channel::<Vec<PathBuf>>(256);
    let mut watcher = watcher::spawn(&pipeline.watch_roots(), tx)
        .map_err(|e| record_error(&status, format!("cannot watch files for changes, checking them every few seconds instead: {e}")))
        .ok();
    // with the watcher running, a rescan is only the fallback and need not walk every file each time
    pipeline.set_watcher_active(watcher.is_some());
    let (hook_tx, mut hooks) = mpsc::channel::<HookMessage>(HOOK_QUEUE);
    let capture = std::env::var(CAPTURE_ENV).is_ok_and(|v| v == "1");
    match pipe_server::spawn(PIPE_NAME, READ_TIMEOUT, capture, hook_tx) {
        Ok(()) if capture => tracing::info!("hook capture mode on: payload shapes are logged, never values"),
        Ok(()) => {}
        // monitoring stays passive; hook relays find no pipe and exit at once
        Err(e) => record_error(&status, format!("live updates cannot be received (is another Agentopia running?): {e}")),
    }
    // installed hooks run our relay copy: keep it the same as the relay this app ships
    let installed = |t: &installer::HookTarget| installer::hook_info(t, &hook_paths.relay_dst, None).state != HookState::NotInstalled;
    if [Harness::Codex, Harness::OpenCode].into_iter().filter_map(|h| installer::target_for(h, &hook_paths)).any(|t| installed(&t))
        && let Err(e) = installer::refresh_relay(&hook_paths)
    {
        tracing::warn!(error = %crate::monitor::log_path::redact_home(&format!("{e:#}")), "cannot update the hook relay copy");
    }
    // newest hook message per harness since the app started
    let mut last_hook: HashMap<Harness, i64> = HashMap::new();
    // the tray tooltip last set (the live count); set again only when it changes
    let mut tooltip = String::new();

    guard(&status, "startup scan", || {
        let diff = scanner.scan();
        pipeline.on_process(&diff, &scanner, now_ms());
        pipeline.rescan(&scanner, now_ms());
    });
    guard(&status, "status", || update_status(&status, &pipeline, &scanner, &hook_paths, &last_hook, &db, &signatures));
    let roots: Vec<String> = pipeline.watch_roots().iter().map(|p| crate::monitor::log_path::log_path(p)).collect();
    tracing::info!(harnesses = ?pipeline.harnesses(), roots = ?roots, "monitoring started");

    let saved = settings::load(&db);
    let mut retention_days = saved.retention_days;
    let mut prune = None;
    let mut notify_prefs = NotifyPrefs::from(&saved);
    let mut notifier = Notifier::default();
    let mut process_tick = interval(Duration::from_secs(2));
    let mut rescan_tick = interval(Duration::from_secs(10));
    let mut timer_tick = interval(Duration::from_secs(1));
    let mut flush_tick = interval(Duration::from_millis(100));
    // its first tick is at once: the startup prune
    let mut prune_tick = interval(PRUNE_EVERY);
    for tick in [&mut process_tick, &mut rescan_tick, &mut timer_tick, &mut flush_tick, &mut prune_tick] {
        tick.set_missed_tick_behavior(MissedTickBehavior::Skip);
    }
    loop {
        tokio::select! {
            Some(paths) = changes.recv() => {
                guard(&status, "file change", || pipeline.on_paths(&paths, &scanner, now_ms()));
            }
            Some(msg) = hooks.recv() => {
                let now = now_ms();
                tracing::debug!(harness = msg.harness.as_str(), latency_ms = now - msg.received_at_ms, "hook event");
                last_hook.insert(msg.harness, now);
                guard(&status, "hook event", || pipeline.on_hook(&msg, &scanner, now));
            }
            Some(control) = controls.recv() => {
                match control {
                    Control::SetSignatures(list) => {
                        signatures = list;
                        scanner.set_generic(signatures.clone());
                    }
                    Control::SetEnabled(harness, enabled) => pipeline.set_enabled(harness, enabled, &scanner.harness_processes(), now_ms()),
                    Control::SetColor(key, color) => pipeline.set_color(&key, color),
                    Control::Settings(s) => {
                        notify_prefs = NotifyPrefs::from(&s);
                        if retention_days != s.retention_days {
                            retention_days = s.retention_days;
                            prune = Some((now_ms() - i64::from(retention_days) * 86_400_000, Pruned::default()));
                        }
                    }
                }
                // apply at once: the scan starts and ends presence agents of changed names
                guard(&status, "settings", || {
                    let diff = scanner.scan();
                    pipeline.on_process(&diff, &scanner, now_ms());
                    update_status(&status, &pipeline, &scanner, &hook_paths, &last_hook, &db, &signatures);
                });
            }
            _ = process_tick.tick() => guard(&status, "process scan", || {
                let diff = scanner.scan();
                if !diff.started.is_empty() || !diff.exited.is_empty() {
                    pipeline.on_process(&diff, &scanner, now_ms());
                }
            }),
            _ = prune_tick.tick() => {
                prune.get_or_insert_with(|| (now_ms() - i64::from(retention_days) * 86_400_000, Pruned::default()));
            }
            _ = rescan_tick.tick() => {
                guard(&status, "rescan", || pipeline.rescan(&scanner, now_ms()));
                guard(&status, "status", || update_status(&status, &pipeline, &scanner, &hook_paths, &last_hook, &db, &signatures));
            }
            _ = timer_tick.tick() => guard(&status, "timers", || {
                pipeline.tick(now_ms());
                pipeline.save_cursors();
                let text = desktop::tooltip(&pipeline.manager().lock().unwrap_or_else(|e| e.into_inner()).snapshot());
                if text != tooltip {
                    if let Some(tray) = app.tray_by_id(desktop::TRAY_ID) {
                        let _ = tray.set_tooltip(Some(&text));
                    }
                    tooltip = text;
                }
            }),
            _ = flush_tick.tick() => {
                // large unread files are read in budget-sized rounds, one round per tick
                guard(&status, "file read", || pipeline.read_pending(&scanner, now_ms()));
                for root in pipeline.take_new_roots() {
                    if let Some(Err(e)) = watcher.as_mut().map(|w| w.add_root(&root)) {
                        record_error(&status, format!("cannot watch {}: {e}", root.display()));
                    }
                }
                if let Some(out) = pipeline.take_output() {
                    emit(&app, &out);
                    // the notifier sees every batch (to know each agent's last state); notices show only in the background
                    guard(&status, "notifications", || {
                        let notices = notifier.on_batch(&out.agents, &out.events, &out.removed, notify_prefs, now_ms());
                        if !notices.is_empty() {
                            let background = desktop::in_background(&app);
                            tracing::debug!(notices = notices.len(), background, "notices for a batch");
                            if background {
                                for n in notices {
                                    show_notice(&app, &n);
                                }
                            }
                        }
                    });
                }
                if let Some((cutoff, mut pruned)) = prune.take() {
                    guard(&status, "prune", || match db.prune_chunk(cutoff, &mut pruned) {
                        Ok(true) => tracing::info!(events = pruned.events, sessions = pruned.sessions, agents = pruned.agents, days = retention_days, "pruned history"),
                        Ok(false) => prune = Some((cutoff, pruned)),
                        Err(e) => tracing::warn!(error = %e, "cannot prune history"),
                    });
                }
            }
        }
    }
}

fn pipeline_harnesses(pipeline: &Pipeline) -> Vec<Harness> {
    pipeline.harnesses().into_iter().filter_map(Harness::parse).collect()
}

fn show_notice(app: &AppHandle, n: &Notice) {
    use tauri_plugin_notification::NotificationExt;
    match app.notification().builder().title(&n.title).body(&n.body).show() {
        Ok(()) => tracing::info!(kind = %n.title, key = %n.key, "notification shown"),
        Err(e) => tracing::warn!(error = %e, "cannot show a notification"),
    }
}

/// A bug in one step must not stop monitoring: the panic is logged and the loop goes on.
fn guard(status: &Mutex<MonitorStatus>, what: &str, f: impl FnOnce()) {
    if std::panic::catch_unwind(AssertUnwindSafe(f)).is_err() {
        record_error(status, format!("{what} failed; the log has the details"));
    }
}

fn record_error(status: &Mutex<MonitorStatus>, message: String) {
    // the log copy hides the user's home folder; the message shown in the window stays as it is
    tracing::error!("{}", crate::monitor::log_path::redact_home(&message));
    let mut s = status.lock().unwrap_or_else(|e| e.into_inner());
    s.errors.push(message);
    let extra = s.errors.len().saturating_sub(MAX_ERRORS);
    s.errors.drain(..extra);
}

fn update_status(
    status: &Mutex<MonitorStatus>,
    pipeline: &Pipeline,
    scanner: &ProcessScanner,
    hook_paths: &HookPaths,
    last_hook: &HashMap<Harness, i64>,
    db: &Db,
    signatures: &[String],
) {
    let config_dirs = pipeline.config_dirs();
    let processes = scanner.harness_processes();
    let monitored = pipeline.harnesses();
    let claude_dirs = pipeline.config_dirs_of(Harness::ClaudeCode);
    let path_var = std::env::var_os("PATH");
    let path_var = path_var.as_deref();
    let env = |key: &str| std::env::var_os(key);
    let dirs = integrations::install_dirs(&hook_paths.home, env);
    let codex_standalone = integrations::codex_standalone_dir(env);
    let mut found = integrations::detect(&hook_paths.home, path_var, &dirs, &claude_dirs, codex_standalone.as_deref());
    // other tools: "found" lists the user's program names
    found.push(integrations::Detected {
        harness: Harness::Generic,
        program: None,
        dirs: signatures.iter().map(PathBuf::from).collect(),
        evidence: Vec::new(),
        looked_in: Vec::new(),
    });
    let integrations = found
        .into_iter()
        .map(|d| {
            let found: Vec<String> = d.program.iter().chain(d.dirs.iter()).map(|p| p.display().to_string()).collect();
            let help = install::harness_install(d.harness);
            let named = d.harness != Harness::Generic;
            Integration {
                harness: d.harness,
                // a named harness row is a CLI; Other tools has no product type
                kind: named.then_some(catalog::ProductKind::Cli),
                status: named.then(|| install::status_of(&d.evidence)),
                programs: help.map(|h| h.programs).unwrap_or(&[]),
                commands: help.map(|h| h.commands).unwrap_or(&[]),
                guide_url: help.and_then(|h| h.guide_url),
                note: help.and_then(|h| h.note),
                // hooks are offered only for a harness that is installed here
                hooks: installer::target_for(d.harness, hook_paths)
                    .filter(|_| !found.is_empty())
                    .map(|t| installer::hook_info(&t, &hook_paths.relay_dst, last_hook.get(&d.harness).copied())),
                program: d.program.as_ref().map(|p| p.display().to_string()),
                evidence: d.evidence,
                looked_in: d.looked_in,
                found,
                monitoring: if monitored.contains(&d.harness.as_str()) { Monitoring::Passive } else { Monitoring::NotSupported },
                running: processes.iter().filter(|p| p.harness == d.harness).count(),
                enabled: pipeline.is_enabled(d.harness),
                last_event_ms: db.last_event_ms(d.harness).unwrap_or_else(|e| {
                    tracing::warn!(error = %e, "cannot read the last event time");
                    None
                }),
            }
        })
        .collect();
    let build = catalog::windows_build();
    let products = catalog::detect(&hook_paths.home, path_var, &dirs, |k| std::env::var_os(k))
        .into_iter()
        .filter_map(|d| {
            let spec = catalog::spec(d.id)?;
            let running = scanner.product_processes(spec.id).len();
            Some(product_status(spec, d, running, build))
        })
        .collect();
    let mut s = status.lock().unwrap_or_else(|e| e.into_inner());
    s.config_dirs = config_dirs.iter().map(|p| p.display().to_string()).collect();
    s.watched_roots = pipeline.watch_roots().iter().map(|p| p.display().to_string()).collect();
    s.live_processes = processes.len();
    s.integrations = integrations;
    s.products = products;
}

/// One product row: the detection verdict and its evidence, with process presence kept apart.
fn product_status(spec: &catalog::ProductSpec, detected: catalog::DetectedProduct, running: usize, build: Option<u64>) -> catalog::ProductStatus {
    let status = detected.status;
    catalog::ProductStatus {
        id: spec.id.to_string(),
        name: spec.name.to_string(),
        kind: spec.kind,
        status,
        evidence: detected.evidence,
        looked_in: detected.looked_in,
        programs: spec.programs,
        commands: spec.commands,
        downloads: catalog::downloads_for(spec, build),
        guide_url: spec.guide_url,
        note: spec.note,
        // installation evidence only: a running process is its own field, never detection
        installed: status == InstallStatus::Detected,
        found: detected.found,
        program: detected.program,
        running,
        harness: spec.harness,
    }
}

fn emit(app: &AppHandle, out: &Output) {
    let changed = AgentsChanged { seq: out.seq, agents: &out.agents, removed: &out.removed };
    if let Err(e) = app.emit(AGENTS_CHANGED, changed) {
        tracing::warn!(error = %e, "cannot send agent changes to the window");
    }
    if !out.events.is_empty()
        && let Err(e) = app.emit(EVENTS_APPENDED, EventsAppended { events: &out.events }) {
            tracing::warn!(error = %e, "cannot send events to the window");
        }
}

/// Shows a Follow change in the shared status at once (the monitor applies it a moment later).
pub fn replace_enabled(status: &Mutex<MonitorStatus>, harness: Harness, enabled: bool) {
    let mut s = status.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(row) = s.integrations.iter_mut().find(|i| i.harness == harness) {
        row.enabled = enabled;
    }
}

/// Puts a harness's hook state into the shared status at once (after an install or remove), so the
/// screen does not wait for the next 10 s refresh. `info` gets the last hook time already known.
pub fn replace_hook_info(status: &Mutex<MonitorStatus>, harness: Harness, info: impl FnOnce(Option<i64>) -> HookInfo) {
    let mut s = status.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(row) = s.integrations.iter_mut().find(|i| i.harness == harness) {
        row.hooks = Some(info(row.hooks.as_ref().and_then(|h| h.last_hook_ms)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::integrations::Monitoring;

    fn hooks(state: HookState, last_hook_ms: Option<i64>) -> HookInfo {
        HookInfo { file: "h.json".into(), state, missing: Vec::new(), relay_present: true, last_hook_ms }
    }

    fn row(harness: Harness, hooks: Option<HookInfo>) -> Integration {
        let named = harness != Harness::Generic;
        Integration {
            harness,
            kind: named.then_some(catalog::ProductKind::Cli),
            status: named.then_some(InstallStatus::NotDetected),
            evidence: Vec::new(),
            looked_in: Vec::new(),
            programs: install::harness_install(harness).map(|h| h.programs).unwrap_or(&[]),
            commands: &[],
            guide_url: None,
            note: None,
            found: Vec::new(),
            program: None,
            monitoring: Monitoring::Passive,
            running: 0,
            last_event_ms: None,
            hooks,
            enabled: true,
        }
    }

    #[test]
    fn applied_hook_change_shows_at_once_and_keeps_the_last_hook_time() {
        let status = Mutex::new(MonitorStatus {
            integrations: vec![row(Harness::ClaudeCode, None), row(Harness::Codex, Some(hooks(HookState::NotInstalled, Some(7))))],
            ..Default::default()
        });
        replace_hook_info(&status, Harness::Codex, |last| hooks(HookState::Installed, last));
        let s = status.lock().unwrap();
        assert_eq!(s.integrations[1].hooks, Some(hooks(HookState::Installed, Some(7))));
        assert_eq!(s.integrations[0].hooks, None, "another harness's row changed");
    }

    #[test]
    fn a_follow_change_shows_at_once() {
        let status = Mutex::new(MonitorStatus {
            integrations: vec![row(Harness::Codex, None), row(Harness::OpenCode, None)],
            ..Default::default()
        });
        replace_enabled(&status, Harness::OpenCode, false);
        let s = status.lock().unwrap();
        assert!(!s.integrations[1].enabled);
        assert!(s.integrations[0].enabled, "another harness's row changed");
    }

    #[test]
    fn an_integration_row_serializes_with_the_documented_shape() {
        let value = serde_json::to_value(row(Harness::Codex, None)).unwrap();
        assert_eq!(value["harness"], "codex");
        assert_eq!(value["kind"], "cli");
        assert_eq!(value["status"], "not_detected");
        assert_eq!(value["evidence"], serde_json::json!([]));
        assert_eq!(value["lookedIn"], serde_json::json!([]));
        assert_eq!(value["programs"], serde_json::json!(["codex"]), "the names the row is invoked as");
        assert_eq!(value["commands"], serde_json::json!([]));
        assert_eq!(value["guideUrl"], serde_json::Value::Null);
        assert_eq!(value["note"], serde_json::Value::Null);
        assert_eq!(value["monitoring"], "passive");
        assert_eq!(value["hooks"], serde_json::Value::Null);
        assert_eq!(value["enabled"], true);

        let other = serde_json::to_value(row(Harness::Generic, None)).unwrap();
        assert_eq!(other["kind"], serde_json::Value::Null, "Other tools has no product type");
        assert_eq!(other["status"], serde_json::Value::Null, "Other tools has no install status");
        assert_eq!(other["evidence"], serde_json::json!([]));
        assert_eq!(other["programs"], serde_json::json!([]), "Other tools names no executable");
        assert_eq!(other["commands"], serde_json::json!([]));
    }

    #[test]
    fn a_running_process_alone_is_not_detection_and_keeps_its_count() {
        let spec = catalog::spec("dsh").expect("catalog product");
        let detected = catalog::DetectedProduct {
            id: "dsh",
            status: InstallStatus::NotDetected,
            evidence: Vec::new(),
            looked_in: vec!["PATH".into()],
            found: Vec::new(),
            program: None,
        };
        let product = product_status(spec, detected, 2, None);
        assert_eq!(product.status, InstallStatus::NotDetected);
        assert!(!product.installed, "a running process is not installation evidence");
        assert_eq!(product.running, 2);
        assert!(product.downloads.is_empty(), "a CLI row carries no download");
    }

    #[test]
    fn files_found_only_is_its_own_verdict() {
        let spec = catalog::spec("claude_desktop").expect("catalog product");
        let detected = catalog::DetectedProduct {
            id: "claude_desktop",
            status: InstallStatus::FilesFoundOnly,
            evidence: vec![crate::integrations::install::Evidence {
                path: "C:\\Users\\u\\.claude".into(),
                kind: crate::integrations::install::EvidenceKind::Config,
            }],
            looked_in: Vec::new(),
            found: vec!["C:\\Users\\u\\.claude".into()],
            program: None,
        };
        let product = product_status(spec, detected, 0, Some(22631));
        assert_eq!(product.status, InstallStatus::FilesFoundOnly);
        assert!(!product.installed);
        assert_eq!(product.evidence.len(), 1);
    }

    #[test]
    fn enabled_state_survives_restart() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.db");
        let db = Db::open(&path).unwrap();
        assert!(saved_enabled(&db, Harness::Codex), "on by default");
        save_enabled(&db, Harness::Codex, false).unwrap();
        drop(db);
        let db = Db::open(&path).unwrap();
        assert!(!saved_enabled(&db, Harness::Codex));
        assert!(saved_enabled(&db, Harness::OpenCode), "only that harness");
    }
}
