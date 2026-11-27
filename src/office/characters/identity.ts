import type { Harness } from "../../types/agent";

export type CharacterId = "claude" | "codex" | "deepseek" | "gemini" | "robot";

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
