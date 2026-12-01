//! Turns unified events into one consistent view per agent: state, hierarchy, color, timers.

use std::collections::{HashMap, HashSet};

use super::codenames;
use super::colors::{PALETTE_SIZE, pick_color};
use super::fsm::{self, FsmCtx, FsmInput};
use crate::events::classify::baseline_for_subagent_type;
use crate::events::redact::secrets;
use crate::events::{AgentEvent, AgentState, AgentView, EventKind, EventSource, Evidence, agent_key};

/// Agents in disconnected stay visible this long (exit animation, greyed list row).
pub const REMOVE_AFTER_MS: i64 = 30_000;
/// An event this much older than the agent's newest applied event is stored but ignored here.
pub const STALE_MS: i64 = 5_000;
/// Tool calls after a failed command that still count as investigating it.
const DEBUG_WINDOW: u8 = 3;

#[derive(Debug, Default, PartialEq)]
pub struct TickResult {
    pub changed: Vec<String>,
    pub removed: Vec<String>,
}

struct Tracked {
    view: AgentView,
    in_state_since_ms: i64,
    last_event_ms: i64,
    /// Got a title from the harness (not derived from the workspace folder).
    named: bool,
    /// Got an explicit rename (e.g. Claude's ai-title); only renames change the title after that.
    renamed: bool,
    plan_mode: bool,
    finished: bool,
    /// Tool calls since a failed command, while inside DEBUG_WINDOW.
    since_failure: Option<u8>,
    /// While permission_required: the state (and evidence) the agent had when the prompt appeared.
    resume: Option<(AgentState, Evidence)>,
}

#[derive(Default)]
pub struct AgentManager {
    agents: HashMap<String, Tracked>,
    color_cursor: u8,
    /// Codename and colour each agent key had (this run, stored agents, a replayed session), so an agent that
    /// comes back (app restart, resumed session, Follow switched on again, History replay) keeps both.
    identities: HashMap<String, (String, u8)>,
    /// State of the random picks (xorshift).
    rng: u64,
}

impl AgentManager {
    pub fn new() -> Self {
        Self::with_seed(codenames::random_seed())
    }

    /// A manager whose codename picks follow `seed` (tests).
    pub fn with_seed(seed: u64) -> Self {
        Self { rng: seed | 1, ..Self::default() }
    }

    fn next_seed(&mut self) -> u64 {
        let mut x = self.rng | 1;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.rng = x;
        x
    }

    /// Names every agent this manager tracks (live or leaving) uses.
    fn names_in_use(&self) -> HashSet<String> {
        self.agents.values().map(|t| t.view.name.clone()).collect()
    }

    /// Codenames and colours agents had before (key, name, colour); names that are not codenames are ignored.
    pub fn remember(&mut self, identities: impl IntoIterator<Item = (String, String, u8)>) {
        for (key, name, color) in identities {
            if codenames::is_codename(&name) && color < PALETTE_SIZE {
                self.identities.insert(key, (name, color));
            }
        }
    }

    /// Loads agents saved by an earlier run (only those not yet disconnected). A row saved before codenames
    /// existed gets one now; its old name becomes its title.
    pub fn restore(&mut self, views: Vec<AgentView>) {
        if let Some(newest) = views.iter().max_by_key(|v| v.started_at_ms) {
            self.color_cursor = (newest.color + 1) % PALETTE_SIZE;
        }
        let mut taken = self.names_in_use();
        for mut view in views {
            if !codenames::is_codename(&view.name) {
                view.title = view.title.take().or_else(|| Some(view.name.clone()));
                view.name = codenames::pick(&taken, self.next_seed());
            } else if taken.contains(&view.name) {
                view.name = codenames::pick(&taken, self.next_seed());
            }
            // a row saved before this redaction may still carry a secret in its title
            view.title = view.title.as_deref().map(secrets);
            taken.insert(view.name.clone());
            self.identities.insert(view.key.clone(), (view.name.clone(), view.color));
            let since = view.updated_at_ms;
            let tracked = Tracked {
                in_state_since_ms: since,
                last_event_ms: since,
                named: true,
                renamed: false,
                plan_mode: false,
                finished: false,
                since_failure: None,
                resume: None,
                view,
            };
            self.agents.insert(tracked.view.key.clone(), tracked);
        }
    }

    /// The user's color for one agent: it wins over uniqueness, and new agents avoid it like any
    /// color in use. Returns true when the view changed (false: unknown agent, color out of range, or the same color).
    pub fn set_color(&mut self, key: &str, color: u8) -> bool {
        match self.agents.get_mut(key) {
            Some(t) if color < PALETTE_SIZE && t.view.color != color => {
                t.view.color = color;
                true
            }
            _ => false,
        }
    }

    /// Applies one event; returns the keys of every agent whose view changed.
    pub fn apply(&mut self, ev: &AgentEvent) -> Vec<String> {
        let key = ev.agent_key();
        let created = !self.agents.contains_key(&key);
        if created {
            if matches!(ev.kind, EventKind::SessionEnded | EventKind::SubagentFinished) {
                return Vec::new();
            }
            let tracked = self.create(ev, &key);
            self.agents.insert(key.clone(), tracked);
        }
        let live_children = self.live_children(&key);
        let t = self.agents.get_mut(&key).expect("inserted above");
        let revives = matches!(ev.kind, EventKind::SessionStarted | EventKind::SubagentStarted);
        if t.view.state == AgentState::Disconnected && !revives {
            return Vec::new();
        }
        if !created && ev.ts_ms < t.last_event_ms - STALE_MS {
            return Vec::new();
        }
        let before = t.view.clone();
        t.last_event_ms = t.last_event_ms.max(ev.ts_ms);
        t.view.updated_at_ms = t.view.updated_at_ms.max(ev.ts_ms);
        update_fields(t, ev);
        // Claude writes the registry as a dialog opens but flushes transcript lines about 100 ms later:
        // a line written before the prompt does not end it; its tool becomes the state to resume.
        // Inferred waiting starts at the wall clock (timers), so it is left out.
        let blocked = t.view.state == AgentState::PermissionRequired
            || (t.view.state == AgentState::Waiting && t.view.evidence == Evidence::Observed);
        if blocked && ev.source == EventSource::Transcript && ev.ts_ms < t.in_state_since_ms {
            if t.view.state == AgentState::PermissionRequired
                && ev.kind == EventKind::ToolStarted
                && let Some(state) = ev.state
            {
                t.resume = Some((state, ev.evidence));
            }
            return if t.view != before { vec![key] } else { Vec::new() };
        }

        let ctx = fsm_ctx(t, live_children);
        if let Some(mut next) = fsm::next_state(t.view.state, &FsmInput::Event(ev), &ctx) {
            if ev.kind == EventKind::ToolStarted
                && let Some(n) = t.since_failure {
                    use AgentState::*;
                    if matches!(next.state, Reading | Researching | Executing) {
                        next = fsm::Next { state: Debugging, inferred: true };
                    }
                    t.since_failure = (n + 1 < DEBUG_WINDOW).then_some(n + 1);
                }
            let evidence = if next.inferred { Evidence::Inferred } else { ev.evidence };
            if next.state == AgentState::PermissionRequired && t.view.state != AgentState::PermissionRequired {
                t.resume = resumable(t.view.state).then_some((t.view.state, t.view.evidence));
            }
            set_state(t, next.state, evidence, ev.ts_ms);
        }
        if ev.kind == EventKind::ToolFailed && matches!(ev.state, Some(AgentState::Executing | AgentState::Testing)) {
            t.since_failure = Some(0);
        }

        let mut changed = Vec::new();
        let ended = t.view.state == AgentState::Disconnected && before.state != AgentState::Disconnected;
        if created || t.view != before {
            changed.push(key.clone());
        }
        if ended {
            changed.extend(self.disconnect_descendants(&key, ev.ts_ms));
        }
        changed
    }

    pub fn tick(&mut self, now_ms: i64) -> TickResult {
        let mut result = TickResult::default();
        let keys: Vec<String> = self.agents.keys().cloned().collect();
        for key in keys {
            let live_children = self.live_children(&key);
            let t = self.agents.get_mut(&key).expect("key from map");
            let in_state_ms = now_ms - t.in_state_since_ms;
            if t.view.state == AgentState::Disconnected {
                if in_state_ms >= REMOVE_AFTER_MS {
                    result.removed.push(key);
                }
                continue;
            }
            let ctx = fsm_ctx(t, live_children);
            if let Some(next) = fsm::next_state(t.view.state, &FsmInput::Elapsed { in_state_ms }, &ctx) {
                let evidence = if next.inferred { Evidence::Inferred } else { t.view.evidence };
                set_state(t, next.state, evidence, now_ms);
                t.view.updated_at_ms = t.view.updated_at_ms.max(now_ms);
                result.changed.push(key);
            }
        }
        for key in &result.removed {
            self.agents.remove(key);
        }
        result.changed.sort();
        result.removed.sort();
        result
    }

    pub fn get(&self, key: &str) -> Option<&AgentView> {
        self.agents.get(key).map(|t| &t.view)
    }

    /// All known agents, oldest first.
    pub fn snapshot(&self) -> Vec<AgentView> {
        let mut views: Vec<AgentView> = self.agents.values().map(|t| t.view.clone()).collect();
        views.sort_by(|a, b| a.started_at_ms.cmp(&b.started_at_ms).then_with(|| a.key.cmp(&b.key)));
        views
    }

    fn create(&mut self, ev: &AgentEvent, key: &str) -> Tracked {
        let parent_key = ev.parent_agent_id.as_deref().map(|p| agent_key(ev.harness, &ev.session_id, p));
        let depth = match &parent_key {
            Some(p) => self.agents.get(p).map_or(1, |parent| parent.view.depth.saturating_add(1)),
            None => 0,
        };
        let in_use: Vec<u8> = self
            .agents
            .values()
            .filter(|t| t.view.state != AgentState::Disconnected)
            .map(|t| t.view.color)
            .collect();
        // Codename and colour: the ones this key had before, else a random free codename and the next free colour.
        let names = self.names_in_use();
        let (name, color) = match self.identities.get(key) {
            Some((name, color)) if !names.contains(name) => (name.clone(), *color),
            _ => (codenames::pick(&names, self.next_seed()), pick_color(&in_use, &mut self.color_cursor)),
        };
        self.identities.insert(key.to_string(), (name.clone(), color));
        let named = ev.agent_name.is_some();
        let title = Some(ev.agent_name.as_deref().map(secrets).unwrap_or_else(|| default_name(ev, parent_key.is_some())));
        Tracked {
            view: AgentView {
                key: key.to_string(),
                harness: ev.harness,
                session_id: ev.session_id.clone(),
                agent_id: ev.agent_id.clone(),
                parent_key,
                depth,
                name,
                title,
                agent_type: ev.agent_type.clone(),
                model: ev.model.clone(),
                workspace: ev.workspace.clone(),
                state: AgentState::Discovered,
                evidence: ev.evidence,
                tool_name: None,
                target: None,
                color,
                started_at_ms: ev.ts_ms,
                updated_at_ms: ev.ts_ms,
            },
            in_state_since_ms: ev.ts_ms,
            last_event_ms: ev.ts_ms,
            named,
            renamed: false,
            plan_mode: false,
            finished: false,
            since_failure: None,
            resume: None,
        }
    }

    fn live_children(&self, key: &str) -> usize {
        self.agents
            .values()
            .filter(|t| {
                t.view.parent_key.as_deref() == Some(key)
                    && t.view.state != AgentState::Disconnected
                    && !t.finished
            })
            .count()
    }

    /// A parent's session ended, so every agent below it is gone too.
    fn disconnect_descendants(&mut self, key: &str, ts_ms: i64) -> Vec<String> {
        let mut changed = Vec::new();
        let mut frontier = vec![key.to_string()];
        while let Some(parent) = frontier.pop() {
            let children: Vec<String> = self
                .agents
                .values()
                .filter(|t| {
                    t.view.parent_key.as_deref() == Some(parent.as_str()) && t.view.state != AgentState::Disconnected
                })
                .map(|t| t.view.key.clone())
                .collect();
            for child in children {
                if let Some(t) = self.agents.get_mut(&child) {
                    set_state(t, AgentState::Disconnected, Evidence::Observed, ts_ms);
                    t.view.updated_at_ms = t.view.updated_at_ms.max(ts_ms);
                }
                changed.push(child.clone());
                frontier.push(child);
            }
        }
        changed
    }
}

fn update_fields(t: &mut Tracked, ev: &AgentEvent) {
    let v = &mut t.view;
    if let Some(model) = &ev.model {
        v.model = Some(model.clone());
    }
    if let Some(agent_type) = &ev.agent_type {
        v.agent_type = Some(agent_type.clone());
    }
    if let Some(ws) = &ev.workspace
        && v.workspace.as_deref() != Some(ws.as_str()) {
            v.workspace = Some(ws.clone());
            if !t.named && v.parent_key.is_none() {
                v.title = folder_name(ws).or_else(|| v.title.clone());
            }
        }
    // The harness's names only change the title: the codename stays for the whole session.
    if let Some(name) = &ev.agent_name {
        let title = secrets(name);
        if ev.kind == EventKind::AgentRenamed {
            v.title = Some(title);
            t.renamed = true;
        } else if !t.renamed {
            v.title = Some(title);
        }
        t.named = true;
    }
    match ev.kind {
        EventKind::ToolStarted => {
            v.tool_name = ev.tool_name.clone();
            v.target = ev.target.clone();
        }
        EventKind::PromptSubmitted | EventKind::TurnCompleted | EventKind::SessionEnded => {
            v.tool_name = None;
            v.target = None;
        }
        EventKind::ModeChanged => t.plan_mode = ev.state == Some(AgentState::Planning),
        EventKind::SubagentFinished => t.finished = true,
        EventKind::SessionStarted | EventKind::SubagentStarted => t.finished = false,
        _ => {}
    }
}

fn fsm_ctx(t: &Tracked, live_children: usize) -> FsmCtx {
    FsmCtx {
        is_subagent: t.view.parent_key.is_some(),
        baseline: baseline(&t.view),
        plan_mode: t.plan_mode,
        live_children,
        finished: t.finished,
        resume: t.resume.map(|(state, evidence)| fsm::Next { state, inferred: evidence == Evidence::Inferred }),
    }
}

/// States an approved permission prompt can return to: the agent was doing something.
fn resumable(state: AgentState) -> bool {
    use AgentState::*;
    !matches!(state, Discovered | Idle | Completed | Waiting | PermissionRequired | Error | Disconnected)
}

fn set_state(t: &mut Tracked, state: AgentState, evidence: Evidence, ts_ms: i64) {
    if t.view.state != state {
        t.in_state_since_ms = ts_ms;
    }
    if state != AgentState::PermissionRequired {
        t.resume = None;
    }
    t.view.state = state;
    t.view.evidence = evidence;
}

fn baseline(view: &AgentView) -> Option<AgentState> {
    baseline_for_subagent_type(view.agent_type.as_deref()?).map(|c| c.state)
}

/// Title of an agent whose harness gave it none: a subagent's type or id, a main agent's folder or app.
fn default_name(ev: &AgentEvent, is_subagent: bool) -> String {
    if is_subagent {
        return ev.agent_type.clone().unwrap_or_else(|| ev.agent_id.clone());
    }
    ev.workspace
        .as_deref()
        .and_then(folder_name)
        .unwrap_or_else(|| ev.harness.as_str().to_string())
}

/// Last path segment, splitting on both separators so Windows paths work everywhere.
fn folder_name(path: &str) -> Option<String> {
    let name = path.trim_end_matches(['\\', '/']).rsplit(['\\', '/']).next()?;
    (!name.is_empty()).then(|| name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{EventSource, Harness, MAIN_AGENT};
    use AgentState::*;
    use EventKind as K;

    const MAIN: &str = "claude_code:s1:main";

    fn ev(kind: EventKind, ts: i64) -> AgentEvent {
        AgentEvent::new(Harness::ClaudeCode, "s1", MAIN_AGENT, kind, ts, EventSource::Transcript, format!("k{ts}"))
    }

    fn tool(state: AgentState, ts: i64) -> AgentEvent {
        AgentEvent { state: Some(state), tool_name: Some("Tool".into()), ..ev(K::ToolStarted, ts) }
    }

    fn sub(id: &str, kind: EventKind, ts: i64) -> AgentEvent {
        AgentEvent {
            agent_id: id.into(),
            parent_agent_id: Some(MAIN_AGENT.into()),
            ..ev(kind, ts)
        }
    }

    fn state(m: &AgentManager, key: &str) -> AgentState {
        m.get(key).expect("agent exists").state
    }

    #[test]
    fn first_event_creates_agent_with_workspace_name() {
        let mut m = AgentManager::new();
        let changed = m.apply(&AgentEvent {
            workspace: Some(r"D:\Projects\Agentic Office".into()),
            model: Some("claude-opus-5-5".into()),
            ..ev(K::SessionStarted, 1_000)
        });
        assert_eq!(changed, vec![MAIN.to_string()]);
        let v = m.get(MAIN).unwrap();
        assert_eq!(v.state, Discovered);
        assert_eq!(v.title.as_deref(), Some("Agentic Office"));
        assert!(codenames::is_codename(&v.name), "{}", v.name);
        assert_eq!(v.model.as_deref(), Some("claude-opus-5-5"));
        assert_eq!((v.depth, v.parent_key.as_deref()), (0, None));
        assert_eq!(v.started_at_ms, 1_000);
    }

    #[test]
    fn unknown_agent_end_event_is_ignored() {
        let mut m = AgentManager::new();
        assert!(m.apply(&ev(K::SessionEnded, 1)).is_empty());
        assert!(m.apply(&sub("a1", K::SubagentFinished, 1)).is_empty());
        assert!(m.snapshot().is_empty());
    }

    #[test]
    fn tool_events_set_state_tool_and_target() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 1));
        m.apply(&AgentEvent { target: Some("src/a.rs".into()), ..tool(Coding, 2) });
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.state, v.tool_name.as_deref(), v.target.as_deref()), (Coding, Some("Tool"), Some("src/a.rs")));
        assert_eq!(v.updated_at_ms, 2);
    }

    #[test]
    fn disconnected_ignores_work_events() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 1));
        m.apply(&ev(K::SessionEnded, 2));
        assert!(m.apply(&tool(Coding, 3)).is_empty());
        assert_eq!(state(&m, MAIN), Disconnected);
    }

    #[test]
    fn session_started_revives_disconnected() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 1));
        m.apply(&ev(K::SessionEnded, 2));
        m.apply(&ev(K::SessionStarted, 3));
        assert_eq!(state(&m, MAIN), Discovered);
    }

    #[test]
    fn completed_returns_to_idle_after_4s() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&tool(Coding, 500));
        m.apply(&ev(K::TurnCompleted, 1_000));
        assert_eq!(state(&m, MAIN), Completed);
        assert!(m.tick(4_999).changed.is_empty());
        assert_eq!(m.tick(5_000).changed, vec![MAIN.to_string()]);
        assert_eq!(state(&m, MAIN), Idle);
    }

    #[test]
    fn error_falls_back_to_processing_after_5s() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&tool(Executing, 100));
        m.apply(&ev(K::ToolFailed, 1_000));
        assert_eq!(state(&m, MAIN), Error);
        m.tick(5_999);
        assert_eq!(state(&m, MAIN), Error);
        m.tick(6_000);
        assert_eq!(state(&m, MAIN), Processing);
    }

    #[test]
    fn stale_events_do_not_change_state() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 1_000));
        m.apply(&tool(Coding, 10_000));
        assert!(m.apply(&tool(Reading, 4_000)).is_empty(), "6 s older than newest event");
        assert_eq!(state(&m, MAIN), Coding);
        m.apply(&tool(Reading, 6_000));
        assert_eq!(state(&m, MAIN), Reading, "4 s older is still applied");
    }

    #[test]
    fn subagent_gets_parent_key_and_depth() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        let started = AgentEvent {
            agent_name: Some("Explore: find auth".into()),
            agent_type: Some("Explore".into()),
            ..sub("a1", K::SubagentStarted, 100)
        };
        m.apply(&started);
        let key = agent_key(Harness::ClaudeCode, "s1", "a1");
        let v = m.get(&key).unwrap().clone();
        assert_eq!(v.parent_key.as_deref(), Some(MAIN));
        assert_eq!(v.depth, 1);
        assert_eq!(v.title.as_deref(), Some("Explore: find auth"));
        assert_eq!(v.agent_type.as_deref(), Some("Explore"));
        assert_eq!(v.state, Discovered);
        m.tick(2_100);
        let v = m.get(&key).unwrap();
        assert_eq!((v.state, v.evidence), (Reading, Evidence::Inferred), "baseline from Explore type (it searches the code)");
    }

    #[test]
    fn colors_unique_among_live_agents() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        for i in 0..15 {
            m.apply(&sub(&format!("a{i}"), K::SubagentStarted, 1 + i));
        }
        let mut colors: Vec<u8> = m.snapshot().iter().map(|v| v.color).collect();
        colors.sort();
        colors.dedup();
        assert_eq!(colors.len(), 16);
    }

    #[test]
    fn set_color_changes_only_that_agent() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&sub("a1", K::SubagentStarted, 1));
        let sub_key = "claude_code:s1:a1";
        let sub_color = m.get(sub_key).unwrap().color;
        let pick = (m.get(MAIN).unwrap().color + 5) % 16;
        assert!(m.set_color(MAIN, pick));
        assert_eq!(m.get(MAIN).unwrap().color, pick);
        assert_eq!(m.get(sub_key).unwrap().color, sub_color, "another agent kept its color");
        assert!(!m.set_color(MAIN, pick), "the same color again changes nothing");
        // new agents avoid the chosen color like any color in use
        for i in 2..16 {
            m.apply(&sub(&format!("a{i}"), K::SubagentStarted, i as i64));
        }
        assert_eq!(m.snapshot().iter().filter(|v| v.color == pick).count(), 1);
    }

    #[test]
    fn out_of_range_color_is_refused() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        let before = m.get(MAIN).unwrap().color;
        assert!(!m.set_color(MAIN, 16));
        assert!(!m.set_color("claude_code:s1:nobody", 3), "unknown agent");
        assert_eq!(m.get(MAIN).unwrap().color, before);
    }

    #[test]
    fn color_stable_across_state_changes() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        let color = m.get(MAIN).unwrap().color;
        m.apply(&tool(Reading, 1));
        m.apply(&ev(K::ToolFailed, 2));
        m.apply(&ev(K::TurnCompleted, 3));
        m.tick(100_000);
        assert_eq!(m.get(MAIN).unwrap().color, color);
    }

    #[test]
    fn parent_waits_while_children_run() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&tool(Delegating, 10));
        m.apply(&sub("a1", K::SubagentStarted, 20));
        m.apply(&ev(K::TurnCompleted, 30));
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.state, v.evidence), (Waiting, Evidence::Inferred));
    }

    #[test]
    fn approved_permission_resumes_the_tool_state() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&AgentEvent { evidence: Evidence::Inferred, ..tool(Reviewing, 10) });
        m.apply(&ev(K::PermissionRequested, 20));
        assert_eq!(state(&m, MAIN), PermissionRequired);
        m.apply(&AgentEvent { state: Some(Processing), ..ev(K::StatusChanged, 30) });
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.state, v.evidence), (Reviewing, Evidence::Inferred));
    }

    #[test]
    fn permission_prompt_while_idle_resumes_to_processing() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.tick(5_000);
        assert_eq!(state(&m, MAIN), Idle);
        m.apply(&ev(K::PermissionRequested, 6_000));
        m.apply(&AgentEvent { state: Some(Processing), ..ev(K::StatusChanged, 7_000) });
        assert_eq!(state(&m, MAIN), Processing);
    }

    #[test]
    fn failed_command_then_read_is_debugging_inferred() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&tool(Testing, 1));
        m.apply(&AgentEvent { state: Some(Testing), ..ev(K::ToolFailed, 2) });
        m.apply(&tool(Reading, 3));
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.state, v.evidence), (Debugging, Evidence::Inferred));
        m.apply(&tool(Researching, 4));
        m.apply(&tool(Executing, 5));
        assert_eq!(state(&m, MAIN), Debugging, "still within 3 tool calls");
        m.apply(&tool(Reading, 6));
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.state, v.evidence), (Reading, Evidence::Observed), "heuristic expired");
    }

    #[test]
    fn failed_edit_does_not_trigger_debugging() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&AgentEvent { state: Some(Coding), ..ev(K::ToolFailed, 1) });
        m.apply(&tool(Reading, 2));
        assert_eq!(state(&m, MAIN), Reading);
    }

    #[test]
    fn disconnected_agent_removed_after_30s() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&ev(K::SessionEnded, 1_000));
        assert!(m.tick(30_999).removed.is_empty());
        assert_eq!(m.tick(31_000).removed, vec![MAIN.to_string()]);
        assert!(m.snapshot().is_empty());
    }

    #[test]
    fn session_end_disconnects_children() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&sub("a1", K::SubagentStarted, 10));
        let mut changed = m.apply(&ev(K::SessionEnded, 20));
        changed.sort();
        let child = agent_key(Harness::ClaudeCode, "s1", "a1");
        assert_eq!(changed, vec![child.clone(), MAIN.to_string()]);
        assert_eq!(state(&m, &child), Disconnected);
    }

    #[test]
    fn finished_subagent_completes_then_leaves() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&sub("a1", K::SubagentStarted, 10));
        let child = agent_key(Harness::ClaudeCode, "s1", "a1");
        m.apply(&sub("a1", K::SubagentFinished, 1_000));
        assert_eq!(state(&m, &child), Completed);
        m.tick(5_000);
        assert_eq!(state(&m, &child), Disconnected);
    }

    #[test]
    fn plan_mode_turns_processing_into_planning() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        m.apply(&AgentEvent { state: Some(Planning), ..ev(K::ModeChanged, 1) });
        m.apply(&ev(K::PromptSubmitted, 2));
        assert_eq!(state(&m, MAIN), Planning);
        m.apply(&tool(Reading, 3));
        assert_eq!(state(&m, MAIN), Reading);
        m.apply(&ev(K::ToolFinished, 4));
        assert_eq!(state(&m, MAIN), Planning);
        m.apply(&ev(K::ModeChanged, 5));
        assert_eq!(state(&m, MAIN), Processing);
    }

    #[test]
    fn rename_wins_over_default_name() {
        let mut m = AgentManager::new();
        m.apply(&AgentEvent { agent_name: Some("agentic-office-45".into()), ..ev(K::SessionStarted, 0) });
        assert_eq!(m.get(MAIN).unwrap().title.as_deref(), Some("agentic-office-45"));
        let codename = m.get(MAIN).unwrap().name.clone();
        m.apply(&AgentEvent { agent_name: Some("Build the office".into()), ..ev(K::AgentRenamed, 1) });
        m.apply(&AgentEvent { agent_name: Some("agentic-office-45".into()), ..ev(K::StatusChanged, 2) });
        assert_eq!(m.get(MAIN).unwrap().title.as_deref(), Some("Build the office"));
        assert_eq!(m.get(MAIN).unwrap().name, codename, "a rename changes the title, never the codename");
    }

    #[test]
    fn a_harness_title_keeps_its_words_but_loses_its_secret() {
        let mut m = AgentManager::new();
        m.apply(&AgentEvent { agent_name: Some("Wire up OPENAI_API_KEY=sk-proj-1234567890".into()), ..ev(K::SessionStarted, 0) });
        let title = m.get(MAIN).unwrap().title.clone().unwrap();
        assert!(!title.contains("sk-proj-1234567890"), "the secret was stored: {title}");
        assert!(title.contains("Wire up OPENAI_API_KEY"), "the harmless words stay: {title}");
        m.apply(&AgentEvent { agent_name: Some("Build the login page".into()), ..ev(K::AgentRenamed, 1) });
        assert_eq!(m.get(MAIN).unwrap().title.as_deref(), Some("Build the login page"), "an ordinary title is unchanged");
    }

    #[test]
    fn a_restored_title_is_masked_too() {
        let mut first = AgentManager::new();
        first.apply(&ev(K::SessionStarted, 0));
        let mut saved = first.snapshot();
        saved[0].title = Some("deploy with ghp_abcdefghijklmnop1234".into());
        let mut m = AgentManager::new();
        m.restore(saved);
        let title = m.get(MAIN).unwrap().title.clone().unwrap();
        assert!(!title.contains("ghp_abcdefghijklmnop1234"), "an old stored title kept its secret: {title}");
    }

    #[test]
    fn every_agent_gets_a_unique_codename_and_keeps_it() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        for i in 0..5 {
            m.apply(&sub(&format!("a{i}"), K::SubagentStarted, 10 + i));
        }
        let names: Vec<String> = m.snapshot().into_iter().map(|v| v.name).collect();
        assert_eq!(names.len(), 6);
        assert!(names.iter().all(|n| codenames::CODENAMES.contains(&n.as_str())), "{names:?}");
        assert_eq!(names.iter().collect::<HashSet<_>>().len(), 6, "unique: {names:?}");
        let before = m.get(MAIN).unwrap().name.clone();
        m.apply(&tool(Coding, 100));
        m.apply(&AgentEvent { workspace: Some("D:/elsewhere/demo".into()), model: Some("gpt-5.5".into()), ..ev(K::StatusChanged, 101) });
        assert_eq!(m.get(MAIN).unwrap().name, before, "kept through states, folder and model changes");
    }

    #[test]
    fn the_seed_picks_the_name() {
        let first = |seed| {
            let mut m = AgentManager::with_seed(seed);
            m.apply(&ev(K::SessionStarted, 0));
            m.get(MAIN).unwrap().name.clone()
        };
        assert_eq!(first(42), first(42));
        assert!((1..20).map(first).collect::<HashSet<_>>().len() > 3, "random across seeds");
    }

    #[test]
    fn the_51st_live_agent_gets_a_numbered_repeat() {
        let mut m = AgentManager::new();
        m.apply(&ev(K::SessionStarted, 0));
        for i in 0..50 {
            m.apply(&sub(&format!("a{i}"), K::SubagentStarted, 10 + i));
        }
        let names: HashSet<String> = m.snapshot().into_iter().map(|v| v.name).collect();
        assert_eq!(names.len(), 51);
        let repeats: Vec<&String> = names.iter().filter(|n| n.ends_with(" 2")).collect();
        assert_eq!(repeats.len(), 1, "{repeats:?}");
        assert!(codenames::is_codename(repeats[0]));
    }

    #[test]
    fn a_remembered_agent_gets_its_codename_and_colour_back() {
        let mut m = AgentManager::new();
        m.remember([(MAIN.to_string(), "Vega".to_string(), 5), ("x".to_string(), "not a codename".to_string(), 1)]);
        m.apply(&ev(K::SessionStarted, 0));
        let v = m.get(MAIN).unwrap();
        assert_eq!((v.name.as_str(), v.color), ("Vega", 5));
        // gone after the 30 s, then the same session comes back: same identity
        m.apply(&ev(K::SessionEnded, 10));
        m.tick(10 + REMOVE_AFTER_MS + 1);
        assert!(m.get(MAIN).is_none());
        m.apply(&ev(K::SessionStarted, 50_000));
        assert_eq!(m.get(MAIN).unwrap().name, "Vega");
    }

    #[test]
    fn restore_gives_old_rows_a_codename_and_keeps_their_name_as_title() {
        let mut first = AgentManager::new();
        first.apply(&ev(K::SessionStarted, 0));
        let mut old = first.snapshot();
        old[0].name = "demo-app-1".into();
        old[0].title = None;
        let mut m = AgentManager::new();
        m.restore(old);
        let v = m.get(MAIN).unwrap();
        assert!(codenames::is_codename(&v.name), "{}", v.name);
        assert_eq!(v.title.as_deref(), Some("demo-app-1"));
    }

    #[test]
    fn restore_keeps_views_and_colors() {
        let mut first = AgentManager::new();
        first.apply(&ev(K::SessionStarted, 0));
        first.apply(&tool(Coding, 10));
        let saved = first.snapshot();
        let mut m = AgentManager::new();
        m.restore(saved.clone());
        assert_eq!(m.snapshot(), saved);
        m.apply(&sub("a1", K::SubagentStarted, 20));
        let child = m.get(&agent_key(Harness::ClaudeCode, "s1", "a1")).unwrap();
        assert_ne!(child.color, saved[0].color, "new agents avoid restored colors");
    }
}
