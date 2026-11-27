//! `<session>/subagents/agent-<id>.meta.json`: what a subagent is, who spawned it, whether it finished.

#[derive(Debug, Clone, PartialEq, Default)]
pub struct SubagentMeta {
    pub agent_type: Option<String>,
    pub description: Option<String>,
    /// The parent's Agent tool_use id that spawned this subagent.
    pub tool_use_id: Option<String>,
    pub spawn_depth: Option<u8>,
    pub model: Option<String>,
    pub finished: bool,
}

pub fn parse_subagent_meta(json: &str) -> Option<SubagentMeta> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    let obj = v.as_object()?;
    let text = |k: &str| obj.get(k).and_then(|x| x.as_str()).filter(|s| !s.is_empty()).map(str::to_owned);
    Some(SubagentMeta {
        agent_type: text("agentType"),
        description: text("description"),
        tool_use_id: text("toolUseId"),
        spawn_depth: obj.get("spawnDepth").and_then(|d| d.as_u64()).and_then(|d| u8::try_from(d).ok()),
        model: text("pickedEffortModel").or_else(|| text("model")),
        finished: obj.get("finished").and_then(|f| f.as_bool()).unwrap_or(false),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn meta_parses_tool_use_id_depth_finished() {
        let m = parse_subagent_meta(include_str!("../../../tests/fixtures/claude/subagent.meta.json")).unwrap();
        assert_eq!(m.agent_type.as_deref(), Some("Explore"));
        assert_eq!(m.description.as_deref(), Some("find auth helpers"));
        assert_eq!(m.tool_use_id.as_deref(), Some("toolu_agent1"));
        assert_eq!(m.spawn_depth, Some(1));
        assert_eq!(m.model.as_deref(), Some("claude-sonnet-5-5"), "full model id preferred over alias");
        assert!(!m.finished);

        let done = parse_subagent_meta(r#"{"agentType":"Plan","model":"opus","finished":true}"#).unwrap();
        assert_eq!((done.model.as_deref(), done.finished), (Some("opus"), true));
        assert_eq!(parse_subagent_meta("[]"), None);
    }
}
