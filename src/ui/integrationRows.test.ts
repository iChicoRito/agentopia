import { describe, expect, test } from "vitest";
import type { HookInfo, InstallCommand, Integration, ProductStatus } from "../ipc/backend";
import { event, view } from "../test/fixtures";
import { diffLines, foundCount, hookRow, hookSummary, integrationRows, integrationSections } from "./integrationRows";

const command = (over: Partial<InstallCommand> = {}): InstallCommand => ({
  os: "windows",
  shell: "powershell",
  command: "irm https://example.com/install.ps1 | iex",
  needs: null,
  sourceUrl: "https://example.com/docs",
  ...over,
});

const claude: Integration = {
  harness: "claude_code",
  kind: "cli",
  status: "detected",
  evidence: [
    { path: "C:\\Users\\u\\.local\\bin\\claude.exe", kind: "program" },
    { path: "C:\\Users\\u\\.claude", kind: "config" },
  ],
  lookedIn: ["PATH", "C:\\Users\\u\\.local\\bin"],
  programs: ["claude"],
  commands: [],
  guideUrl: null,
  note: null,
  found: ["C:\\Users\\u\\.claude"],
  program: "C:\\Users\\u\\.local\\bin\\claude.exe",
  monitoring: "passive",
  running: 2,
  lastEventMs: 1_000,
  hooks: null,
  enabled: true,
};
const codex: Integration = {
  harness: "codex",
  kind: "cli",
  status: "files_found_only",
  evidence: [{ path: "C:\\Users\\u\\.codex", kind: "config" }],
  lookedIn: ["PATH", "C:\\Users\\u\\AppData\\Roaming\\npm"],
  programs: ["codex"],
  commands: [command()],
  guideUrl: "https://example.com/codex",
  note: null,
  found: ["C:\\Users\\u\\.codex"],
  program: null,
  monitoring: "not_supported",
  running: 0,
  lastEventMs: null,
  hooks: null,
  enabled: true,
};
const gemini: Integration = {
  harness: "gemini_cli",
  kind: "cli",
  status: "not_detected",
  evidence: [],
  lookedIn: ["PATH"],
  programs: ["gemini"],
  commands: [],
  guideUrl: "https://geminicli.com/docs/get-started/installation/",
  note: null,
  found: [],
  program: null,
  monitoring: "passive",
  running: 0,
  lastEventMs: null,
  hooks: null,
  enabled: true,
};
const other: Integration = {
  harness: "generic",
  kind: null,
  status: null,
  evidence: [],
  lookedIn: [],
  programs: [],
  commands: [],
  guideUrl: null,
  note: null,
  found: [],
  program: null,
  monitoring: "passive",
  running: 0,
  lastEventMs: null,
  hooks: null,
  enabled: true,
};

const product = (over: Partial<ProductStatus>): ProductStatus => ({
  id: "dsh",
  name: "DeepSeek Harness CLI",
  kind: "cli",
  status: "not_detected",
  evidence: [],
  lookedIn: ["PATH"],
  programs: [],
  commands: [],
  downloads: [],
  guideUrl: null,
  note: null,
  found: [],
  program: null,
  running: 0,
  harness: "generic",
  ...over,
});

describe("integration rows", () => {
  test("rows list every harness with its installation status and monitoring", () => {
    const agents = [view("a", { state: "coding" }), view("b", { state: "disconnected" })];
    const rows = integrationRows([claude, codex, gemini], agents, []);
    expect(rows.map((r) => [r.name, r.status, r.monitoring, r.liveAgents])).toEqual([
      ["Claude Code", "detected", "Reads its files: sessions, transcripts and running programs", 1],
      ["Codex", "files_found_only", "Not followed yet", 0],
      ["Gemini CLI", "not_detected", "Not detected on this computer", 0],
    ]);
    expect(rows[0].running).toBe(2);
  });

  test("other tools: no kind, no status, and the watched program names", () => {
    const none = integrationRows([other], [], [])[0];
    expect([none.name, none.kind, none.status]).toEqual(["Other tools", null, null]);
    expect([none.evidence, none.commands, none.lookedIn]).toEqual([[], [], []]);
    expect(none.monitoring).toBe("Updates sent through Agentopia's helper program. No programs watched.");
    const some = integrationRows([{ ...other, found: ["aider", "goose"], running: 1 }], [], [])[0];
    expect(some.monitoring).toBe("Updates sent through Agentopia's helper program. Seen running (estimated): aider, goose");
  });

  test("a missing harness keeps its copyable command and guide", () => {
    const row = integrationRows([gemini], [], [])[0];
    expect(row.status).toBe("not_detected");
    expect(row.program).toBeNull();
    expect(row.commands).toEqual([]);
    expect(row.guideUrl).toBe("https://geminicli.com/docs/get-started/installation/");
    const configOnly = integrationRows([codex], [], [])[0];
    expect(configOnly.commands).toEqual([command()]);
  });

  test("evidence and search locations pass through untouched", () => {
    const row = integrationRows([claude], [], [])[0];
    expect(row.evidence).toEqual(claude.evidence);
    expect(row.lookedIn).toEqual(["PATH", "C:\\Users\\u\\.local\\bin"]);
    expect(row.program).toBe("C:\\Users\\u\\.local\\bin\\claude.exe");
    expect(row.programs).toEqual(["claude"]);
  });

  test("last seen uses the newer of status and feed", () => {
    expect(integrationRows([claude], [], [event(5_000), event(3_000)])[0].lastSeenMs).toBe(5_000);
    expect(integrationRows([{ ...claude, lastEventMs: 9_000 }], [], [event(5_000)])[0].lastSeenMs).toBe(9_000);
    expect(integrationRows([codex], [], [event(5_000)])[0].lastSeenMs).toBeNull();
  });
});

describe("page sections", () => {
  test("the found count includes detected catalog products, not only harness cards", () => {
    const rows = integrationRows([claude, codex, gemini, other], [], []);
    const products = [
      product({ id: "dsh_tui", name: "DeepSeek TUI (dsh-tui)", kind: "tui", status: "detected" }),
      product({ id: "antigravity", name: "Antigravity", kind: "desktop" }),
      product({ id: "hermes_desktop", name: "Hermes Desktop", kind: "desktop" }),
    ];
    const detectedHarnesses = rows.filter((row) => row.status !== "not_detected" && row.harness !== "generic").length;
    expect(products.filter((p) => p.status !== "not_detected")).toHaveLength(1);
    expect(foundCount(rows, products)).toBe(detectedHarnesses + 1);
    expect(foundCount(rows, products)).toBeGreaterThan(detectedHarnesses);
  });

  test("named harnesses keep their order, Other tools is split out, TUI stays with CLI", () => {
    const rows = integrationRows([claude, codex, gemini, other], [], []);
    const products = [
      product({ id: "antigravity", name: "Antigravity", kind: "desktop" }),
      product({ id: "dsh_tui", name: "DeepSeek TUI (dsh-tui)", kind: "tui" }),
      product({ id: "dsh", name: "DeepSeek Harness CLI", kind: "cli" }),
      product({ id: "claude_desktop", name: "Claude Desktop", kind: "desktop" }),
    ];
    const sections = integrationSections(rows, products);
    expect(sections.namedHarnesses.map((row) => row.harness)).toEqual(["claude_code", "codex", "gemini_cli"]);
    expect(sections.otherTools?.harness).toBe("generic");
    expect(sections.cliProducts.map((p) => p.id)).toEqual(["dsh_tui", "dsh"]);
    expect(sections.desktopProducts.map((p) => p.id)).toEqual(["antigravity", "claude_desktop"]);
  });

  test("empty inputs stay empty", () => {
    const sections = integrationSections([], []);
    expect(sections).toEqual({ namedHarnesses: [], otherTools: null, cliProducts: [], desktopProducts: [] });
  });
});

const NOW = 1_000_000;
const info = (over: Partial<HookInfo>): HookInfo => ({
  file: "C:/Users/u/.codex/hooks.json",
  state: "installed",
  missing: [],
  relayPresent: true,
  lastHookMs: null,
  ...over,
});

describe("hook rows", () => {
  test("hook text for each state", () => {
    expect(hookRow(null, NOW)).toBeNull();
    expect(hookRow(info({ state: "not_installed", missing: ["SessionStart"] }), NOW)).toEqual({
      state: "not_installed",
      text: "Live updates: not set up",
      action: "install",
    });
    expect(hookRow(info({}), NOW)).toEqual({
      state: "installed",
      text: "Live updates set up, none received yet. Start Codex and choose Trust when it asks.",
      action: "remove",
    });
    expect(hookRow(info({ state: "unreadable" }), NOW)?.action).toBeNull();
  });

  test("partial offers repair", () => {
    expect(hookRow(info({ state: "partial", missing: ["PreToolUse", "SessionEnd"] }), NOW)).toEqual({
      state: "partial",
      text: "Live updates: missing for PreToolUse, SessionEnd",
      action: "repair",
    });
    expect(hookRow(info({ state: "partial", relayPresent: false }), NOW)).toEqual({
      state: "partial",
      text: "The helper program that sends live updates is missing. Repair puts it back.",
      action: "repair",
    });
  });

  test("receiving shows the age", () => {
    expect(hookRow(info({ lastHookMs: NOW - 30_000 }), NOW)?.text).toBe("Live updates: receiving (last event 30 s ago)");
  });

  test("OpenCode's plugin has its own texts", () => {
    const row = (i: Partial<HookInfo>) => hookRow(info(i), NOW, "open_code");
    expect(row({ state: "not_installed" })).toEqual({ state: "not_installed", text: "Plugin: not set up", action: "install" });
    expect(row({})?.text).toBe("Plugin installed, no events yet. Restart OpenCode to load it.");
    expect(row({ lastHookMs: NOW - 30_000 })?.text).toBe("Plugin: receiving (last event 30 s ago)");
    expect(row({ state: "partial" })).toEqual({ state: "partial", text: "The plugin is out of date. Repair rewrites it.", action: "repair" });
    expect(row({ state: "partial", relayPresent: false })?.text).toBe("The helper program that sends live updates is missing. Repair puts it back.");
    expect(row({ state: "unreadable" })).toEqual({
      state: "unreadable",
      text: "agentic-office.js in OpenCode's plugin folder cannot be read, or was not written by Agentopia. Nothing will be changed.",
      action: null,
    });
  });

  test("diff lines are classed added, removed, context", () => {
    expect(diffLines("@@ -1,2 +1,2 @@\n a\n-b\n+c\n")).toEqual([
      { kind: "hunk", text: "@@ -1,2 +1,2 @@" },
      { kind: "context", text: " a" },
      { kind: "remove", text: "-b" },
      { kind: "add", text: "+c" },
    ]);
  });
});

describe("hook summary", () => {
  test("no live updates means no summary", () => {
    expect(hookSummary(null, "codex")).toBeNull();
    expect(hookSummary(null, "open_code")).toBeNull();
  });

  test("Codex's live updates line for each state", () => {
    expect(hookSummary(info({ state: "not_installed" }), "codex")).toEqual({ text: "Live updates not set up", tone: "muted" });
    expect(hookSummary(info({ lastHookMs: NOW }), "codex")).toEqual({ text: "Live updates: receiving", tone: "positive" });
    expect(hookSummary(info({}), "codex")).toEqual({ text: "Live updates: no events yet", tone: "info" });
    expect(hookSummary(info({ state: "partial", relayPresent: false }), "codex")).toEqual({ text: "Helper program missing", tone: "attention" });
    expect(hookSummary(info({ state: "partial" }), "codex")).toEqual({ text: "Live updates need repair", tone: "attention" });
    expect(hookSummary(info({ state: "unreadable" }), "codex")).toEqual({ text: "Live updates unreadable", tone: "negative" });
  });

  test("OpenCode's plugin line for each state", () => {
    expect(hookSummary(info({ state: "not_installed" }), "open_code")).toEqual({ text: "Plugin not set up", tone: "muted" });
    expect(hookSummary(info({ lastHookMs: NOW }), "open_code")).toEqual({ text: "Plugin: receiving", tone: "positive" });
    expect(hookSummary(info({}), "open_code")).toEqual({ text: "Plugin: no events yet", tone: "info" });
    expect(hookSummary(info({ state: "partial", relayPresent: false }), "open_code")).toEqual({ text: "Helper program missing", tone: "attention" });
    expect(hookSummary(info({ state: "partial" }), "open_code")).toEqual({ text: "Plugin needs repair", tone: "attention" });
    expect(hookSummary(info({ state: "unreadable" }), "open_code")).toEqual({ text: "Plugin unreadable", tone: "negative" });
  });

  test("the summary covers every tone", () => {
    const tones = [
      hookSummary(info({ state: "not_installed" }), "codex")?.tone,
      hookSummary(info({}), "codex")?.tone,
      hookSummary(info({ lastHookMs: NOW }), "codex")?.tone,
      hookSummary(info({ state: "partial" }), "codex")?.tone,
      hookSummary(info({ state: "unreadable" }), "codex")?.tone,
    ];
    expect(tones).toEqual(["muted", "info", "positive", "attention", "negative"]);
  });
});
