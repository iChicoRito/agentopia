import { describe, expect, test } from "vitest";
import type { HookInfo, Integration } from "../ipc/backend";
import { event, view } from "../test/fixtures";
import { diffLines, hookRow, integrationRows } from "./integrationRows";

const claude: Integration = { harness: "claude_code", found: ["C:\\Users\\u\\.claude"], monitoring: "passive", running: 2, lastEventMs: 1_000, hooks: null, verified: true, enabled: true };
const codex: Integration = { harness: "codex", found: ["C:\\Users\\u\\.codex"], monitoring: "not_supported", running: 0, lastEventMs: null, hooks: null, verified: true, enabled: true };
const gemini: Integration = { harness: "gemini_cli", found: [], monitoring: "passive", running: 0, lastEventMs: null, hooks: null, verified: false, enabled: true };

describe("integration rows", () => {
  test("rows list every harness with its monitoring", () => {
    const agents = [view("a", { state: "coding" }), view("b", { state: "disconnected" })];
    const rows = integrationRows([claude, codex, gemini], agents, []);
    expect(rows.map((r) => [r.name, r.installed, r.monitoring, r.liveAgents])).toEqual([
      ["Claude Code", true, "Reads its files: sessions, transcripts and running programs", 1],
      ["Codex", true, "Installed, not followed yet", 0],
      ["Gemini CLI", false, "Untested (not installed on this computer)", 0],
    ]);
    expect(rows[0].running).toBe(2);
  });

  test("other tools: the watched program names, or how to send events", () => {
    const other: Integration = { harness: "generic", found: [], monitoring: "passive", running: 0, lastEventMs: null, hooks: null, verified: true, enabled: true };
    const none = integrationRows([other], [], [])[0];
    expect([none.name, none.installed, none.monitoring]).toEqual(["Other tools", true, "Updates sent through Agentopia's helper program. No programs watched."]);
    const some = integrationRows([{ ...other, found: ["deepseek", "cmd-code"], running: 1 }], [], [])[0];
    expect(some.monitoring).toBe("Updates sent through Agentopia's helper program. Seen running (estimated): deepseek, cmd-code");
  });

  test("an unverified adapter says so even when its harness is found", () => {
    const row = integrationRows([{ ...gemini, found: ["C:\\Users\\u\\.gemini\\tmp"] }], [], [])[0];
    expect(row.monitoring).toBe("Reads its files (untested: built from the app's documentation, not tried on this computer)");
  });

  test("last seen uses the newer of status and feed", () => {
    expect(integrationRows([claude], [], [event(5_000), event(3_000)])[0].lastSeenMs).toBe(5_000);
    expect(integrationRows([{ ...claude, lastEventMs: 9_000 }], [], [event(5_000)])[0].lastSeenMs).toBe(9_000);
    expect(integrationRows([codex], [], [event(5_000)])[0].lastSeenMs).toBeNull();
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
