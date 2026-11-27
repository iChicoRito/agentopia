//! Session history: a replay of one session's stored events through a fresh state machine. It never
//! touches the live pipeline, the database or notifications.

use serde::Serialize;

use crate::agents::AgentManager;
use crate::events::{AgentEvent, AgentView};

/// After an event, timers run once per replayed second for this long (the manager's longest timer
/// is the 30 s removal of a disconnected agent); then the clock jumps to the next event.
const TIMER_WINDOW_MS: i64 = 31_000;

/// One step of a replay, shaped like the live `agents://changed` batch plus the events behind it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayFrame {
    pub t_ms: i64,
    pub agents: Vec<AgentView>,
    pub removed: Vec<String>,
    pub events: Vec<AgentEvent>,
}

/// Replays `events` (in arrival order) through a fresh `AgentManager`. A frame's time is the newest
/// event time so far, so it never goes back. Agents keep the codename and colour stored for them
/// (`identities`: key, name, colour); others get fresh ones.
pub fn timeline(events: &[AgentEvent], identities: Vec<(String, String, u8)>) -> Vec<ReplayFrame> {
    let mut manager = AgentManager::new();
    manager.remember(identities);
    let mut frames = Vec::new();
    let mut clock: Option<i64> = None;
    for ev in events {
        let t = clock.map_or(ev.ts_ms, |c| c.max(ev.ts_ms));
        if let Some(c) = clock {
            run_timers(&mut manager, &mut frames, c, t);
        }
        clock = Some(t);
        let changed = manager.apply(ev);
        push(&mut frames, &manager, t, changed, Vec::new(), Some(ev.clone()));
    }
    if let Some(c) = clock {
        run_timers(&mut manager, &mut frames, c, c + TIMER_WINDOW_MS + 1);
    }
    frames
}

/// Ticks once per second after `from`, before `until`, for at most the timer window.
fn run_timers(manager: &mut AgentManager, frames: &mut Vec<ReplayFrame>, from: i64, until: i64) {
    let mut t = from + 1_000;
    while t < until && t - from <= TIMER_WINDOW_MS {
        let r = manager.tick(t);
        push(frames, manager, t, r.changed, r.removed, None);
        t += 1_000;
    }
}

/// Adds a frame, or merges into the last one when it has the same time.
fn push(frames: &mut Vec<ReplayFrame>, manager: &AgentManager, t: i64, changed: Vec<String>, removed: Vec<String>, event: Option<AgentEvent>) {
    if changed.is_empty() && removed.is_empty() && event.is_none() {
        return;
    }
    let views: Vec<AgentView> = changed.iter().filter_map(|k| manager.get(k).cloned()).collect();
    if let Some(last) = frames.last_mut().filter(|f| f.t_ms == t) {
        for v in views {
            last.agents.retain(|a| a.key != v.key);
            last.agents.push(v);
        }
        last.removed.extend(removed);
        last.events.extend(event);
    } else {
        frames.push(ReplayFrame { t_ms: t, agents: views, removed, events: event.into_iter().collect() });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{AgentState, EventKind, EventSource, MAIN_AGENT, Harness};

    const T: i64 = 1_795_000_000_000;
    const MAIN: &str = "claude_code:s1:main";

    fn ev(kind: EventKind, ts: i64, key: &str) -> AgentEvent {
        AgentEvent::new(Harness::ClaudeCode, "s1", MAIN_AGENT, kind, ts, EventSource::Transcript, key.to_string())
    }

    /// (frame time, state) of the main agent in every frame that changed it.
    fn main_states(frames: &[ReplayFrame]) -> Vec<(i64, AgentState)> {
        frames.iter().flat_map(|f| f.agents.iter().filter(|a| a.key == MAIN).map(|a| (f.t_ms - T, a.state))).collect()
    }

    fn timeline_of(events: &[AgentEvent]) -> Vec<ReplayFrame> {
        timeline(events, Vec::new())
    }

    #[test]
    fn a_replay_keeps_the_stored_codename_and_colour() {
        let key = crate::events::agent_key(crate::events::Harness::ClaudeCode, "s1", crate::events::MAIN_AGENT);
        let frames = timeline(&[ev(EventKind::SessionStarted, T, "k1")], vec![(key, "Lyra".into(), 7)]);
        let v = &frames[0].agents[0];
        assert_eq!((v.name.as_str(), v.color), ("Lyra", 7));
    }

    #[test]
    fn timeline_replays_states_in_order() {
        let read = AgentEvent { state: Some(AgentState::Reading), tool_name: Some("Read".into()), ..ev(EventKind::ToolStarted, T + 1_000, "k2") };
        let frames = timeline_of(&[ev(EventKind::SessionStarted, T, "k1"), read, ev(EventKind::TurnCompleted, T + 2_000, "k3")]);
        assert_eq!(
            main_states(&frames),
            [(0, AgentState::Discovered), (1_000, AgentState::Reading), (2_000, AgentState::Completed), (6_000, AgentState::Idle)],
            "the 4 s completed → idle timer runs as a tick frame"
        );
        assert_eq!(frames[0].events.len(), 1, "each event rides with its frame (for the replay feed)");
    }

    #[test]
    fn timeline_removes_disconnected_agents_after_30s() {
        let frames = timeline_of(&[ev(EventKind::SessionStarted, T, "k1"), ev(EventKind::SessionEnded, T + 1_000, "k2")]);
        let removed: Vec<i64> = frames.iter().filter(|f| f.removed.iter().any(|k| k == MAIN)).map(|f| f.t_ms - T).collect();
        assert_eq!(removed, [31_000]);
    }

    /// Hand-run: History and replay over this PC's real database (our own data folder).
    #[test]
    #[ignore]
    fn replays_real_sessions_from_our_database() {
        let appdata = std::env::var("APPDATA").expect("APPDATA");
        let db = crate::storage::Db::open(&std::path::Path::new(&appdata).join("com.agenticoffice.desktop").join("agentic-office.db")).unwrap();
        let sessions = db.list_sessions(300, None).unwrap();
        assert!(sessions.iter().all(|s| s.row.started_at_ms > 1_000_000_000_000), "no session starts at time 0");
        for s in sessions.iter().take(5) {
            println!("{} {:?} start {} end {:?} events {} agents {}", s.row.key, s.row.title, s.row.started_at_ms, s.row.ended_at_ms, s.events, s.agents);
        }
        let biggest = sessions.iter().max_by_key(|s| s.events).expect("a session");
        let events = db.session_events(&biggest.row.key, 10_000).unwrap();
        let started = std::time::Instant::now();
        let frames = timeline_of(&events);
        println!("replay of {} ({} events): {} frames in {:?}", biggest.row.key, events.len(), frames.len(), started.elapsed());
        assert!(frames.windows(2).all(|w| w[0].t_ms <= w[1].t_ms));
        assert_eq!(frames.iter().map(|f| f.events.len()).sum::<usize>(), events.len(), "every event is in a frame");
    }

    #[test]
    fn timeline_time_never_goes_back() {
        // arrival order: an older event arrives last (a late line); the clock holds at the newest time
        let frames = timeline_of(&[ev(EventKind::SessionStarted, T, "k1"), ev(EventKind::PromptSubmitted, T + 2_000, "k2"), ev(EventKind::ModeChanged, T + 1_000, "k3")]);
        assert!(frames.windows(2).all(|w| w[0].t_ms <= w[1].t_ms), "frame times go forward");
        let late = frames.iter().find(|f| f.events.iter().any(|e| e.dedupe_key == "k3")).expect("the late event has a frame");
        assert_eq!(late.t_ms, T + 2_000);
    }
}
