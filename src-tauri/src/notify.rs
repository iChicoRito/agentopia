//! Desktop notifications: which agent changes deserve one. Pure; the runtime shows them while the
//! window is in the background.

use std::collections::{HashMap, HashSet};

use crate::events::{AgentEvent, AgentState, AgentView, Evidence};

/// The gap between two notices of one kind: per agent for a permission prompt (it blocks that
/// agent), for the whole app for failures and finished turns (many agents at once give one).
pub const NOTIFY_GAP_MS: i64 = 10_000;

/// Which kinds the user wants (Settings).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NotifyPrefs {
    pub permission: bool,
    pub error: bool,
    pub completed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Notice {
    pub key: String,
    pub title: String,
    pub body: String,
}

#[derive(Default)]
pub struct Notifier {
    last_state: HashMap<String, AgentState>,
    /// When each kind last notified: keyed by agent for prompts, by `None` for the app-wide kinds.
    last_sent: HashMap<(Option<String>, AgentState), i64>,
}

impl Notifier {
    /// The notices for one UI batch: `changed` are the agents whose view changed, `events` the
    /// batch's fresh events (at most 30 s old), `removed` the agents gone from the snapshot.
    pub fn on_batch(&mut self, changed: &[AgentView], events: &[AgentEvent], removed: &[String], prefs: NotifyPrefs, now_ms: i64) -> Vec<Notice> {
        for key in removed {
            self.last_state.remove(key);
        }
        self.last_sent.retain(|(agent, _), _| agent.as_ref().is_none_or(|a| !removed.contains(a)));
        // history (startup catch-up, agents restored from the last run) brings no fresh event; a timer
        // tick moves an agent's time to now, but never into a state that notifies
        let fresh: HashSet<String> = events.iter().map(AgentEvent::agent_key).collect();
        let mut notices = Vec::new();
        for v in changed {
            if self.last_state.insert(v.key.clone(), v.state) == Some(v.state) {
                continue; // something else changed (tool, name); the state did not
            }
            let (title, with_tool) = match v.state {
                AgentState::PermissionRequired if prefs.permission => ("Needs your approval", true),
                AgentState::Error if prefs.error => ("An action failed", true),
                // subagent completions are many and visible in the office; a main agent's turn end matters
                AgentState::Completed if prefs.completed && v.depth == 0 => ("Finished its reply", false),
                _ => continue,
            };
            if !fresh.contains(&v.key) {
                continue;
            }
            let gap_key = ((v.state == AgentState::PermissionRequired).then(|| v.key.clone()), v.state);
            if self.last_sent.get(&gap_key).is_some_and(|&sent| now_ms - sent < NOTIFY_GAP_MS) {
                continue;
            }
            self.last_sent.insert(gap_key, now_ms);
            // the codename, app and action only: no command, path, title or prompt in Windows' notification list
            let mut body = format!("{} · {}", v.name, v.harness.label());
            if let Some(tool) = v.tool_name.as_deref().filter(|_| with_tool) {
                body.push_str(" · ");
                body.push_str(tool);
            }
            if v.evidence == Evidence::Inferred {
                body.push_str(" · estimated");
            }
            notices.push(Notice { key: v.key.clone(), title: title.to_string(), body });
        }
        notices
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{EventKind, EventSource, Harness, agent_key};

    const ALL: NotifyPrefs = NotifyPrefs { permission: true, error: true, completed: true };
    const NOW: i64 = 1_000_000;

    fn key(id: &str) -> String {
        agent_key(Harness::ClaudeCode, "s1", id)
    }

    fn view(id: &str, state: AgentState, updated_at_ms: i64) -> AgentView {
        AgentView {
            key: key(id),
            harness: Harness::ClaudeCode,
            session_id: "s1".into(),
            agent_id: id.into(),
            parent_key: None,
            depth: 0,
            name: format!("agent {id}"),
            title: None,
            agent_type: None,
            model: None,
            workspace: None,
            state,
            evidence: Evidence::Observed,
            tool_name: Some("Bash".into()),
            target: Some("rm -rf secret-path".into()),
            color: 0,
            started_at_ms: 1,
            updated_at_ms,
        }
    }

    /// One fresh event for each of these agents, as a batch from the pipeline carries.
    fn fresh(ids: &[&str]) -> Vec<AgentEvent> {
        ids.iter()
            .map(|id| AgentEvent::new(Harness::ClaudeCode, "s1", id, EventKind::ToolStarted, NOW, EventSource::Hook, format!("k-{id}")))
            .collect()
    }

    #[test]
    fn permission_prompt_notifies_once_per_10s() {
        let mut n = Notifier::default();
        let a = fresh(&["a"]);
        assert!(n.on_batch(&[view("a", AgentState::Coding, NOW)], &a, &[], ALL, NOW).is_empty());
        let first = n.on_batch(&[view("a", AgentState::PermissionRequired, NOW)], &a, &[], ALL, NOW);
        assert_eq!(first, vec![Notice { key: key("a"), title: "Needs your approval".into(), body: "agent a · Claude Code · Bash".into() }]);
        assert!(!first[0].body.contains("secret-path"), "no command, path or prompt in a notification");
        n.on_batch(&[view("a", AgentState::Executing, NOW + 1_000)], &a, &[], ALL, NOW + 1_000);
        assert!(n.on_batch(&[view("a", AgentState::PermissionRequired, NOW + 2_000)], &a, &[], ALL, NOW + 2_000).is_empty(), "within 10 s");
        n.on_batch(&[view("a", AgentState::Executing, NOW + 3_000)], &a, &[], ALL, NOW + 3_000);
        assert_eq!(n.on_batch(&[view("a", AgentState::PermissionRequired, NOW + 11_000)], &a, &[], ALL, NOW + 11_000).len(), 1, "after 10 s");
    }

    #[test]
    fn notices_never_carry_titles_or_targets() {
        // the harness's title and the redacted command stay out of Windows' notification list
        let mut n = Notifier::default();
        let v = AgentView {
            title: Some("Fix sk-proj-1234567890".into()),
            target: Some("export TOKEN=abc123".into()),
            ..view("a", AgentState::PermissionRequired, NOW)
        };
        let body = n.on_batch(&[v], &fresh(&["a"]), &[], ALL, NOW)[0].body.clone();
        assert!(!body.contains("sk-proj") && !body.contains("abc123") && !body.contains("Fix"), "{body}");
    }

    #[test]
    fn history_and_restored_states_do_not_notify() {
        let mut n = Notifier::default();
        // a catch-up event from 31 s ago, and an agent restored from the last run in error: the batch
        // has no fresh event of theirs
        let views = [view("a", AgentState::PermissionRequired, NOW - 31_000), view("b", AgentState::Error, NOW - 600_000)];
        let old = n.on_batch(&views, &fresh(&["c"]), &[], ALL, NOW);
        assert!(old.is_empty(), "{old:?}");
    }

    #[test]
    fn completed_notifies_only_main_agents() {
        let mut n = Notifier::default();
        let sub = AgentView { depth: 1, parent_key: Some(key("main")), ..view("sub", AgentState::Completed, NOW) };
        let got = n.on_batch(&[view("main", AgentState::Completed, NOW), sub], &fresh(&["main", "sub"]), &[], ALL, NOW);
        let main = key("main");
        assert_eq!(got.iter().map(|g| (g.key.as_str(), g.title.as_str(), g.body.as_str())).collect::<Vec<_>>(), [(main.as_str(), "Finished its reply", "agent main · Claude Code")]);
    }

    #[test]
    fn turned_off_kinds_stay_silent() {
        let mut n = Notifier::default();
        let off = NotifyPrefs { permission: false, error: false, completed: false };
        let views = [view("a", AgentState::PermissionRequired, NOW), view("b", AgentState::Error, NOW), view("c", AgentState::Completed, NOW)];
        let events = fresh(&["a", "b", "c"]);
        assert!(n.on_batch(&views, &events, &[], off, NOW).is_empty());
        let only_errors = NotifyPrefs { error: true, ..off };
        let mut n = Notifier::default();
        assert_eq!(n.on_batch(&views, &events, &[], only_errors, NOW).iter().map(|g| g.title.as_str()).collect::<Vec<_>>(), ["An action failed"]);
    }

    #[test]
    fn fresh_first_sight_in_permission_notifies() {
        let mut n = Notifier::default();
        assert_eq!(n.on_batch(&[view("new", AgentState::PermissionRequired, NOW - 500)], &fresh(&["new"]), &[], ALL, NOW).len(), 1);
    }

    #[test]
    fn inferred_states_say_so() {
        let mut n = Notifier::default();
        let v = AgentView { evidence: Evidence::Inferred, tool_name: None, ..view("a", AgentState::Completed, NOW) };
        assert_eq!(n.on_batch(&[v], &fresh(&["a"]), &[], ALL, NOW)[0].body, "agent a · Claude Code · estimated");
    }

    #[test]
    fn removed_agents_are_forgotten() {
        let mut n = Notifier::default();
        n.on_batch(&[view("a", AgentState::PermissionRequired, NOW)], &fresh(&["a"]), &[], ALL, NOW);
        assert!(n.last_state.contains_key(&key("a")) && !n.last_sent.is_empty(), "the agent is remembered while live");
        n.on_batch(&[], &[], &[key("a")], ALL, NOW + 1);
        assert!(n.last_state.is_empty() && n.last_sent.is_empty(), "no memory kept for agents that are gone");
    }

    #[test]
    fn a_permission_prompt_right_after_a_failure_notice_still_notifies() {
        // the agent stays blocked on the prompt, so no later notice would come
        let mut n = Notifier::default();
        let a = fresh(&["a"]);
        assert_eq!(n.on_batch(&[view("a", AgentState::Error, NOW)], &a, &[], ALL, NOW).len(), 1);
        n.on_batch(&[view("a", AgentState::Executing, NOW + 4_000)], &a, &[], ALL, NOW + 4_000);
        let prompt = n.on_batch(&[view("a", AgentState::PermissionRequired, NOW + 5_000)], &a, &[], ALL, NOW + 5_000);
        assert_eq!(prompt.iter().map(|g| g.title.as_str()).collect::<Vec<_>>(), ["Needs your approval"]);
    }

    #[test]
    fn many_agents_at_once_give_one_failure_and_one_finished_notice() {
        let mut n = Notifier::default();
        let names: Vec<String> = (0..30).map(|i| format!("a{i}")).collect();
        let ids: Vec<&str> = names.iter().map(String::as_str).collect();
        let events = fresh(&ids);
        let all_in = |state: AgentState, at: i64| ids.iter().map(|id| view(id, state, at)).collect::<Vec<_>>();
        let failed = n.on_batch(&all_in(AgentState::Error, NOW), &events, &[], ALL, NOW);
        assert_eq!(failed.len(), 1, "30 failures at once: {failed:?}");
        n.on_batch(&all_in(AgentState::Executing, NOW + 1_000), &events, &[], ALL, NOW + 1_000);
        assert!(n.on_batch(&all_in(AgentState::Error, NOW + 5_000), &events, &[], ALL, NOW + 5_000).is_empty(), "within 10 s of the last failure notice");
        assert_eq!(n.on_batch(&all_in(AgentState::Completed, NOW + 6_000), &events, &[], ALL, NOW + 6_000).len(), 1, "30 main agents finishing at once");
        // a prompt blocks its agent: each one asking gets its own notice
        let asking: Vec<AgentView> = ids[..3].iter().map(|id| view(id, AgentState::PermissionRequired, NOW + 7_000)).collect();
        assert_eq!(n.on_batch(&asking, &events, &[], ALL, NOW + 7_000).len(), 3);
    }
}
