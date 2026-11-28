import { describe, expect, it } from "vitest";
import { characterFor, robotFor } from "./identity";

describe("characterFor", () => {
  it("picks the character from the model, provider prefixes included", () => {
    expect(characterFor("claude-opus-5-5", "claude_code")).toBe("claude");
    expect(characterFor("anthropic/claude-sonnet-5-5", "open_code")).toBe("claude");
    expect(characterFor("gpt-5.5-codex", "codex")).toBe("codex");
    expect(characterFor("openai/gpt-5.5", "open_code")).toBe("codex");
    expect(characterFor("o4-mini", "generic")).toBe("codex");
    expect(characterFor("deepseek-chat", "open_code")).toBe("deepseek");
    expect(characterFor("deepseek/deepseek-v4-flash", "open_code")).toBe("deepseek");
    expect(characterFor("gemini-3-pro", "gemini_cli")).toBe("gemini");
    expect(characterFor("google/gemini-3-flash", "open_code")).toBe("gemini");
  });

  it("every other model gets the Custom Agent robot, whatever app runs it", () => {
    for (const m of ["qwen3-coder", "kimi-k2", "glm-4.6", "minimax-m2", "llama-4-maverick", "mistral-large", "codestral-25"])
      expect(characterFor(m, "codex"), m).toBe("robot");
  });

  it("uses the app only as a hint when the model is unknown", () => {
    expect(characterFor(null, "claude_code")).toBe("claude");
    expect(characterFor(null, "codex")).toBe("codex");
    expect(characterFor(null, "gemini_cli")).toBe("gemini");
    expect(characterFor(null, "open_code")).toBe("robot");
    expect(characterFor("", "generic")).toBe("robot");
  });
});

describe("robotFor", () => {
  it("picks the robot from the sub-agent's task", () => {
    expect(robotFor("Explore", null)).toBe("astronaut");
    expect(robotFor("Plan", null)).toBe("wizard");
    expect(robotFor("code-reviewer", null)).toBe("glasses");
    expect(robotFor("web-fetch", null)).toBe("antenna");
    expect(robotFor("caveman:cavecrew-builder", null)).toBe("hard-hat");
    expect(robotFor(null, "Run the test suite")).toBe("goggles");
    expect(robotFor(null, "Fix the login bug")).toBe("cat");
    expect(robotFor(null, "Write the README")).toBe("bow-tie");
    expect(robotFor(null, "Run npm install")).toBe("terminal");
    expect(robotFor(null, "Scaffold the project")).toBe("sprout");
    expect(robotFor(null, "Monitor the dev server")).toBe("headphones");
  });

  it("trusts the agent type over the title, and reads the title when the type says nothing", () => {
    expect(robotFor("Explore", "Plan the refactor")).toBe("astronaut");
    expect(robotFor("general-purpose", "general-purpose: Research auth libraries")).toBe("antenna");
  });

  it("falls back to the plain orange robot", () => {
    expect(robotFor(null, null)).toBe("orange");
    expect(robotFor("general-purpose", "general-purpose: Handle it")).toBe("orange");
    expect(robotFor("", "")).toBe("orange");
  });
});
