import type { Harness } from "../types/agent";

const logos = import.meta.glob<string>([
  "/node_modules/@lobehub/icons-static-svg/icons/*.svg",
  "!/node_modules/@lobehub/icons-static-svg/icons/*-{text,brand}*.svg",
], { eager: true, import: "default", query: "?no-inline" });

const harnessLogos: Partial<Record<Harness, string>> = {
  claude_code: "claudecode",
  codex: "codex",
  open_code: "opencode",
  gemini_cli: "geminicli",
};

const modelAliases = new Map([
  ["chatgpt", "openai"], ["gpt", "openai"], ["o1", "openai"], ["o3", "openai"], ["o4", "openai"],
  ["opus", "claude"], ["sonnet", "claude"], ["haiku", "claude"],
  ["llama", "meta"], ["qwq", "qwen"], ["qvq", "qwen"], ["glm", "chatglm"],
  ["glm4", "zai"], ["glm5", "zai"], ["mistralai", "mistral"], ["devstral", "mistral"],
  ["codestral", "mistral"], ["mixtral", "mistral"], ["ministral", "mistral"],
]);

function logo(id: string): string | undefined {
  const path = `/node_modules/@lobehub/icons-static-svg/icons/${id}`;
  return logos[`${path}-color.svg`] ?? logos[`${path}.svg`];
}

/** One bundled Lobe icon in its one-colour form; the callers invert it with the app theme. */
export function brandLogo(id: string): string | undefined {
  const path = `/node_modules/@lobehub/icons-static-svg/icons/${id}`;
  return logos[`${path}.svg`];
}

export function agentIcon(model: string | null, harness: Harness): string | undefined {
  const id = model?.trim().toLowerCase();
  if (id && id !== "replay") {
    // Try the model name before provider prefixes such as "openrouter/".
    for (const segment of id.split("/").reverse()) {
      const parts = segment.split(":")[0].split(/[^a-z0-9]+/).filter(Boolean);
      if (parts[0] === "gpt" && parts.includes("codex")) return logo("codex");
      for (let length = parts.length; length > 0; length--) {
        const family = parts.slice(0, length).join("");
        const match = logo(modelAliases.get(family) ?? family);
        if (match) return match;
      }
      const unversioned = parts[0]?.replace(/\d+$/, "") ?? "";
      const match = logo(modelAliases.get(unversioned) ?? unversioned);
      if (match) return match;
    }
  }
  const harnessLogo = harnessLogos[harness];
  return harnessLogo ? logo(harnessLogo) : undefined;
}
