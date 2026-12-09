import type { Harness } from "../../types/agent";
import { brandLogo } from "../agentIcon";

// Official marks from Lobe Icons (@lobehub/icons-static-svg, MIT). One closed mapping per kind.
// A null id means the pack has no fitting mark, so the card shows the terminal fallback.

const HARNESS_LOGOS: Record<Harness, string | null> = {
  claude_code: "claudecode",
  codex: "codex",
  open_code: "opencode",
  gemini_cli: "geminicli",
  generic: null,
};

const PRODUCT_LOGOS: Record<string, string | null> = {
  antigravity: "antigravity",
  antigravity_cli: "antigravity",
  claude_desktop: "claude",
  chatgpt_desktop: "openai",
  opencode_desktop: "opencode",
  deepseek_desktop: "deepseek",
  dsh: "deepseek",
  dsh_tui: "deepseek",
  command_code: "commandcode",
  command_code_desktop: "commandcode",
  pi: "pi",
  hermes: "hermesagent",
  hermes_desktop: "hermesagent",
  omp: null,
};

/** The official logo for a supported harness, or undefined when it has none. */
export function harnessLogo(harness: Harness): string | undefined {
  const slug = HARNESS_LOGOS[harness];
  return slug ? brandLogo(slug) : undefined;
}

/** The official logo for a catalog product; unknown ids get no logo. */
export function productLogo(id: string): string | undefined {
  const slug = PRODUCT_LOGOS[id];
  return slug ? brandLogo(slug) : undefined;
}
