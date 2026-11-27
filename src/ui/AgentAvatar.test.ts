import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Harness } from "../types/agent";
import { AgentAvatar } from "./Page";

function avatar(model: string | null, harness: Harness) {
  return renderToStaticMarkup(createElement(AgentAvatar, { color: 0, model, harness }));
}

it.each([
  ["anthropic/claude-sonnet-4-6", "open_code", "claude-color"],
  ["gpt-5.3-codex", "codex", "codex-color"],
  ["gpt-5.4", "codex", "openai"],
  ["google/gemini-3-pro", "gemini_cli", "gemini-color"],
  ["DEEPSEEK/deepseek-v4", "open_code", "deepseek-color"],
  ["Qwen/Qwen3.5-35B-A3B:free", "open_code", "qwen-color"],
  ["openrouter/meta-llama/llama-3.3-70b", "open_code", "meta-color"],
  ["glm-5.1", "open_code", "zai"],
  [null, "claude_code", "claudecode-color"],
  [null, "codex", "codex-color"],
  ["replay", "gemini_cli", "geminicli-color"],
  ["unmatched-model", "open_code", "opencode"],
] as const)("shows a local SVG for model %s and app %s", (model, harness, icon) => {
  expect(avatar(model, harness)).toMatch(new RegExp(`<img[^>]+src="/[^" ]+/${icon}\\.svg(?:\\?[^" ]*)?"`));
});

it("shows a generic agent icon when neither the model nor the app has a match", () => {
  const output = avatar("unmatched-model", "generic");
  expect(output).toContain("<svg");
  expect(output).not.toContain("<img");
});
