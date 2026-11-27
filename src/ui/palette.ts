import ramps from "../assets/agent-ramps.json";

/** Agent colors by palette index (AgentView.color, 0-15): the base shade of each art ramp (docs/art/style-guide.md). Index 0 is the Claude orange. */
export const AGENT_COLORS: readonly string[] = ramps.map((r) => r[1]);

export const agentColor = (index: number): string => AGENT_COLORS[index % AGENT_COLORS.length];

export const HARNESS_LABELS: Record<string, string> = {
  claude_code: "Claude Code",
  codex: "Codex",
  open_code: "OpenCode",
  gemini_cli: "Gemini CLI",
  generic: "Other tools",
};
