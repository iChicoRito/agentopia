import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Harness } from "../../types/agent";
import { harnessLogo, productLogo } from "./logos";
import { HarnessAvatar } from "./pieces";

// Vite serves these icons as a URL that keeps the file name and adds a query.
const logoFile = (name: string) => new RegExp(`/${name}\\.svg(?:\\?[^" ]*)?$`);
const logoImage = (name: string) => new RegExp(`<img[^>]+src="[^"]*/${name}\\.svg(?:\\?[^"]*)?"`);

function avatar(props: { harness?: Harness; productId?: string; muted?: boolean }): string {
  return renderToStaticMarkup(createElement(HarnessAvatar, props));
}

describe("harnessLogo", () => {
  it.each([
    ["claude_code", "claudecode"],
    ["codex", "codex"],
    ["open_code", "opencode"],
    ["gemini_cli", "geminicli"],
  ] as const)("maps %s to %s", (harness, file) => {
    expect(harnessLogo(harness)).toMatch(logoFile(file));
  });

  it("has no logo for generic", () => {
    expect(harnessLogo("generic")).toBeUndefined();
  });
});

describe("productLogo", () => {
  it.each([
    ["antigravity", "antigravity"],
    ["antigravity_cli", "antigravity"],
    ["claude_desktop", "claude"],
    ["chatgpt_desktop", "openai"],
    ["opencode_desktop", "opencode"],
    ["deepseek_desktop", "deepseek"],
    ["dsh", "deepseek"],
    ["dsh_tui", "deepseek"],
    ["command_code", "commandcode"],
    ["command_code_desktop", "commandcode"],
    ["pi", "pi"],
    ["hermes", "hermesagent"],
    ["hermes_desktop", "hermesagent"],
  ] as const)("maps %s to %s", (id, file) => {
    expect(productLogo(id)).toMatch(logoFile(file));
  });

  it.each(["omp", "unknown_product"])("has no logo for %s", (id) => {
    expect(productLogo(id)).toBeUndefined();
  });
});

describe("HarnessAvatar", () => {
  it("renders the harness logo as an image", () => {
    expect(avatar({ harness: "claude_code" })).toMatch(logoImage("claudecode"));
  });

  it("renders the product logo as an image", () => {
    expect(avatar({ productId: "dsh" })).toMatch(logoImage("deepseek"));
  });

  it("inverts the one-colour mark with the theme on a muted chip", () => {
    const html = avatar({ harness: "claude_code" });
    expect(html).toContain("dark:invert");
    expect(html).not.toContain("bg-white");
  });

  it("mutes an undetected product logo", () => {
    expect(avatar({ productId: "pi", muted: true })).toMatch(/<img[^>]+class="[^"]*opacity-45 grayscale/);
  });

  it("falls back to the terminal icon, never an initial letter", () => {
    const outputs = [avatar({ harness: "generic" }), avatar({ productId: "omp" }), avatar({ productId: "unknown_product" })];
    for (const html of outputs) {
      expect(html).toContain("<svg");
      expect(html).not.toContain("<img");
      expect(html).toMatch(/lucide-square-terminal/);
      expect(html.replace(/<[^>]*>/g, "").trim()).toBe("");
    }
  });
});
