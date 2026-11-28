import type { Harness } from "../../types/agent";

/** The 12 reference robots (`src/assets/sprites/reference-robots/`), one per sub-agent task kind (prompt-11). */
export const ROBOTS = ["orange", "antenna", "cat", "sprout", "headphones", "hard-hat", "glasses", "wizard", "astronaut", "bow-tie", "goggles", "terminal"] as const;
export type RobotId = (typeof ROBOTS)[number];

export type CharacterId = "claude" | "codex" | "deepseek" | "gemini" | "robot" | RobotId;

/**
 * The character drawn for an agent, from its model first (provider prefixes like "openai/" or "deepseek/" included),
 * then its app when the model is unknown. Every other model (Qwen, Kimi, GLM, MiniMax, Llama, Mistral, ...) is the robot.
 */
export function characterFor(model: string | null, harness: Harness): CharacterId {
  const m = (model ?? "").toLowerCase();
  if (m && m !== "replay") {
    if (/claude|anthropic/.test(m)) return "claude";
    if (/deepseek/.test(m)) return "deepseek";
    if (/gemini|google/.test(m)) return "gemini";
    if (/(^|[/:\s_-])(gpt|codex|o[1-9])|openai|chatgpt/.test(m)) return "codex";
    return "robot";
  }
  if (harness === "claude_code") return "claude";
  if (harness === "codex") return "codex";
  if (harness === "gemini_cli") return "gemini";
  return "robot";
}

// First match wins, so the order matters: "fix the bug" is debugging, "implement and test" is testing.
const ROBOT_RULES: [RegExp, RobotId][] = [
  [/\b(debug|diagnos|bug|root.?cause|trace)/, "cat"],
  [/\b(test|qa\b|spec\b|coverage)/, "goggles"],
  [/\b(review|audit|critic|verif|check|inspect)/, "glasses"],
  [/\b(plan|architect|design|strateg)/, "wizard"],
  [/\b(research|web|fetch|browse|look ?up)/, "antenna"],
  [/\b(explor|search|find|locat|investigat|map)/, "astronaut"],
  [/\b(build|implement|cod(e|ing)|edit|refactor|fix|feature)/, "hard-hat"],
  [/\b(docs?\b|documen|readme|summar|report|writ)/, "bow-tie"],
  [/\b(shell|bash|command|run|exec|ci\b|deploy|script)/, "terminal"],
  [/\b(set ?up|init|scaffold|install|bootstrap)/, "sprout"],
  [/\b(monitor|watch|listen|poll|notif)/, "headphones"],
];

/**
 * The robot drawn for a sub-agent, from its task and never its model: the harness's agent type first
 * (Claude's `Explore`, `Plan`, Codex's role), then its task title. Unknown or general tasks get the plain orange robot.
 */
export function robotFor(agentType: string | null, title: string | null): RobotId {
  for (const text of [agentType, title]) {
    const t = (text ?? "").toLowerCase();
    for (const [re, robot] of ROBOT_RULES) if (re.test(t)) return robot;
  }
  return "orange";
}
