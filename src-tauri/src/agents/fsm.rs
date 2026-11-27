//! Pure state machine for one agent. Same inputs always give the same answer.

use crate::events::{AgentEvent, AgentState, EventKind};

pub enum FsmInput<'a> {
    Event(&'a AgentEvent),
    /// Periodic tick: how long the agent has been in its current state.
    Elapsed { in_state_ms: i64 },
}

/// Facts about the agent the transition rules need besides its state.
#[derive(Debug, Clone, Copy, Default)]
pub struct FsmCtx {
    pub is_subagent: bool,
    /// Inferred starting activity from the subagent's declared type.
    pub baseline: Option<AgentState>,
    pub plan_mode: bool,
    /// Own subagents that have not finished or disconnected.
    pub live_children: usize,
    /// The harness reported this subagent's assignment as finished.
    pub finished: bool,
    /// The state (and evidence) to go back to when a permission prompt is approved.
    pub resume: Option<Next>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Next {
    pub state: AgentState,
    /// True when the machine itself guessed this state (evidence becomes inferred).
    pub inferred: bool,
}

pub const DISCOVERED_MS: i64 = 2_000;
pub const COMPLETED_MS: i64 = 4_000;
pub const ERROR_MS: i64 = 5_000;

/// The state `current` moves to for `input`, or None when the input does not change it.
pub fn next_state(current: AgentState, input: &FsmInput, ctx: &FsmCtx) -> Option<Next> {
    use AgentState::*;
    let observed = |state| Some(Next { state, inferred: false });
    let inferred = |state| Some(Next { state, inferred: true });
    // working on something we can't name; in plan mode that is planning
    let busy = if ctx.plan_mode { Planning } else { Processing };

    match input {
        FsmInput::Event(ev) => {
            if current == Disconnected {
                return match ev.kind {
                    EventKind::SessionStarted | EventKind::SubagentStarted => observed(Discovered),
                    _ => None,
                };
            }
            match ev.kind {
                EventKind::SessionStarted | EventKind::SubagentStarted | EventKind::AgentRenamed => None,
                EventKind::SessionEnded => observed(Disconnected),
                EventKind::PromptSubmitted => observed(busy),
                EventKind::ToolStarted => observed(match ev.state {
                    None | Some(Processing) => busy,
                    Some(state) => state,
                }),
                EventKind::ToolFinished => match current {
                    Idle | Completed | Discovered => None,
                    _ => observed(busy),
                },
                EventKind::ToolFailed => observed(Error),
                EventKind::PermissionRequested => observed(PermissionRequired),
                EventKind::ModeChanged => match (ctx.plan_mode, current) {
                    (true, Processing) => observed(Planning),
                    (false, Planning) => observed(Processing),
                    _ => None,
                },
                EventKind::StatusChanged => match (ev.state, current) {
                    // approved: the tool that asked now runs
                    (Some(Processing), PermissionRequired) if ctx.resume.is_some() => ctx.resume,
                    // "busy" also covers running subagents: a parent with live children is waiting for them
                    (Some(Processing), PermissionRequired | Waiting) if ctx.live_children > 0 => inferred(Waiting),
                    (Some(Processing), Discovered | Idle | Completed | Waiting | PermissionRequired) => observed(busy),
                    (Some(Idle), Waiting | PermissionRequired) => observed(Idle),
                    _ => None,
                },
                EventKind::TurnCompleted if ctx.live_children > 0 => inferred(Waiting),
                EventKind::TurnCompleted => observed(Completed),
                EventKind::Waiting => observed(Waiting),
                EventKind::SubagentFinished => observed(Completed),
            }
        }
        FsmInput::Elapsed { in_state_ms } => match current {
            Discovered if *in_state_ms >= DISCOVERED_MS => {
                if ctx.is_subagent {
                    inferred(ctx.baseline.unwrap_or(Processing))
                } else {
                    observed(Idle)
                }
            }
            Completed if *in_state_ms >= COMPLETED_MS => {
                if ctx.finished {
                    observed(Disconnected)
                } else if ctx.live_children > 0 {
                    inferred(Waiting)
                } else {
                    observed(Idle)
                }
            }
            Error if *in_state_ms >= ERROR_MS => observed(busy),
            _ => None,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{EventSource, Harness, MAIN_AGENT};
    use AgentState::*;
    use EventKind as K;

    fn ev(kind: EventKind, state: Option<AgentState>) -> AgentEvent {
        AgentEvent {
            state,
            ..AgentEvent::new(Harness::ClaudeCode, "s", MAIN_AGENT, kind, 0, EventSource::Transcript, "k".into())
        }
    }

    fn observed(state: AgentState) -> Option<Next> {
        Some(Next { state, inferred: false })
    }

    fn inferred(state: AgentState) -> Option<Next> {
        Some(Next { state, inferred: true })
    }

    #[test]
    fn fsm_follows_transition_table() {
        let main = FsmCtx::default();
        let plan = FsmCtx { plan_mode: true, ..main };
        let parent = FsmCtx { live_children: 1, ..main };
        let resume_exec = FsmCtx { resume: Some(Next { state: Executing, inferred: false }), ..main };
        let resume_review = FsmCtx { resume: Some(Next { state: Reviewing, inferred: true }), ..main };
        let cases: Vec<(AgentState, AgentEvent, FsmCtx, Option<Next>)> = vec![
            (Waiting, ev(K::PermissionRequested, None), main, observed(PermissionRequired)),
            (PermissionRequired, ev(K::StatusChanged, Some(Processing)), parent, inferred(Waiting)),
            (Waiting, ev(K::StatusChanged, Some(Processing)), parent, inferred(Waiting)),
            (PermissionRequired, ev(K::StatusChanged, Some(Processing)), main, observed(Processing)),
            (PermissionRequired, ev(K::StatusChanged, Some(Processing)), resume_exec, observed(Executing)),
            (PermissionRequired, ev(K::StatusChanged, Some(Processing)), resume_review, inferred(Reviewing)),
            (Waiting, ev(K::StatusChanged, Some(Idle)), main, observed(Idle)),
            (PermissionRequired, ev(K::StatusChanged, Some(Idle)), main, observed(Idle)),
            (Coding, ev(K::StatusChanged, Some(Idle)), main, None),
            (Disconnected, ev(K::SessionStarted, None), main, observed(Discovered)),
            (Disconnected, ev(K::SubagentStarted, None), main, observed(Discovered)),
            (Coding, ev(K::SessionStarted, None), main, None),
            (Idle, ev(K::PromptSubmitted, None), main, observed(Processing)),
            (Idle, ev(K::PromptSubmitted, None), plan, observed(Planning)),
            (Processing, ev(K::ToolStarted, Some(Reading)), main, observed(Reading)),
            (Processing, ev(K::ToolStarted, Some(Processing)), plan, observed(Planning)),
            (Processing, ev(K::ToolStarted, None), main, observed(Processing)),
            (Reading, ev(K::ToolFinished, None), main, observed(Processing)),
            (Waiting, ev(K::ToolFinished, None), main, observed(Processing)),
            (Idle, ev(K::ToolFinished, None), main, None),
            (Completed, ev(K::ToolFinished, None), main, None),
            (Coding, ev(K::ToolFailed, None), main, observed(Error)),
            (Executing, ev(K::PermissionRequested, None), main, observed(PermissionRequired)),
            (Processing, ev(K::ModeChanged, Some(Planning)), plan, observed(Planning)),
            (Planning, ev(K::ModeChanged, None), main, observed(Processing)),
            (Idle, ev(K::ModeChanged, Some(Planning)), plan, None),
            (Idle, ev(K::StatusChanged, Some(Processing)), main, observed(Processing)),
            (Waiting, ev(K::StatusChanged, Some(Processing)), main, observed(Processing)),
            (Coding, ev(K::StatusChanged, Some(Processing)), main, None),
            (Idle, ev(K::StatusChanged, None), main, None),
            (Coding, ev(K::AgentRenamed, None), main, None),
            (Coding, ev(K::TurnCompleted, None), main, observed(Completed)),
            (Coding, ev(K::TurnCompleted, None), parent, inferred(Waiting)),
            (Processing, ev(K::Waiting, None), main, observed(Waiting)),
            (Coding, ev(K::SubagentFinished, None), main, observed(Completed)),
            (Coding, ev(K::SessionEnded, None), main, observed(Disconnected)),
            (Disconnected, ev(K::PromptSubmitted, None), main, None),
            (Disconnected, ev(K::ToolStarted, Some(Coding)), main, None),
        ];
        for (current, event, ctx, expected) in cases {
            assert_eq!(
                next_state(current, &FsmInput::Event(&event), &ctx),
                expected,
                "{current:?} + {:?}/{:?} ctx={ctx:?}",
                event.kind,
                event.state
            );
        }
    }

    #[test]
    fn timers_follow_transition_table() {
        let main = FsmCtx::default();
        let explore = FsmCtx { is_subagent: true, baseline: Some(Researching), ..main };
        let sub = FsmCtx { is_subagent: true, ..main };
        let done_sub = FsmCtx { is_subagent: true, finished: true, ..main };
        let parent = FsmCtx { live_children: 2, ..main };
        let at = |ms| FsmInput::Elapsed { in_state_ms: ms };
        let cases = [
            (Discovered, 1_999, main, None),
            (Discovered, 2_000, main, observed(Idle)),
            (Discovered, 2_000, explore, inferred(Researching)),
            (Discovered, 2_000, sub, inferred(Processing)),
            (Completed, 3_999, main, None),
            (Completed, 4_000, main, observed(Idle)),
            (Completed, 4_000, sub, observed(Idle)),
            (Completed, 4_000, done_sub, observed(Disconnected)),
            (Completed, 4_000, parent, inferred(Waiting)),
            (Error, 5_000, main, observed(Processing)),
            (Coding, 600_000, main, None),
            (Disconnected, 600_000, main, None),
        ];
        for (current, ms, ctx, expected) in cases {
            assert_eq!(next_state(current, &at(ms), &ctx), expected, "{current:?} after {ms} ms ctx={ctx:?}");
        }
    }
}
