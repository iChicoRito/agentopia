import type { HookInfo, HookState, InstallInfo, Integration } from "../ipc/backend";
import type { AgentEvent, AgentView, Harness } from "../types/agent";
import { formatAgo } from "./labels";
import { HARNESS_LABELS } from "./palette";

export interface IntegrationRow {
  harness: Harness;
  name: string;
  installed: boolean;
  /** The CLI's program path when it was found; null when it is not installed. */
  program: string | null;
  /** How to install it; null when installed or for "generic". */
  install: InstallInfo | null;
  found: string[];
  monitoring: string;
  running: number;
  liveAgents: number;
  /** Newest event from this harness, stored or just arrived; null when none yet. */
  lastSeenMs: number | null;
  /** Our hook entries, for a harness that gets hooks. */
  hooks: HookInfo | null;
  enabled: boolean;
}

const PASSIVE = "Reads its files: sessions, transcripts and running programs";

/** One row per harness: what was found, how it is followed, and when it was last heard from. */
export function integrationRows(list: Integration[], agents: AgentView[], events: AgentEvent[]): IntegrationRow[] {
  return list.map((i) => {
    // other tools: built in, "found" lists the user's program names
    const generic = i.harness === "generic";
    const installed = generic || i.program !== null || i.found.length > 0;
    // the status refreshes every 10 s; the feed shows newer events as they arrive
    const seen = events.filter((e) => e.harness === i.harness).map((e) => e.tsMs);
    if (i.lastEventMs !== null) seen.push(i.lastEventMs);
    return {
      harness: i.harness,
      name: HARNESS_LABELS[i.harness] ?? i.harness,
      installed,
      program: i.program,
      install: i.install,
      found: i.found,
      monitoring: generic
        ? `Updates sent through Agentopia's helper program. ${i.found.length ? `Seen running (estimated): ${i.found.join(", ")}` : "No programs watched."}`
        : !installed
          ? "Not installed"
          : i.monitoring === "passive"
            ? PASSIVE
            : "Installed, not followed yet",
      running: i.running,
      liveAgents: agents.filter((a) => a.harness === i.harness && a.state !== "disconnected").length,
      lastSeenMs: seen.length > 0 ? Math.max(...seen) : null,
      hooks: i.hooks,
      enabled: i.enabled,
    };
  });
}

export interface HookRow {
  state: HookState;
  text: string;
  /** What the row's button offers; null when there is nothing safe to do. */
  action: "install" | "repair" | "remove" | null;
}

/** The hooks line of an Integrations row. */
export function hookRow(info: HookInfo | null, nowMs: number, harness: Harness = "codex"): HookRow | null {
  if (!info) return null;
  // OpenCode gets a plugin file of our own instead of entries in a hooks file
  const plugin = harness === "open_code";
  const noun = plugin ? "Plugin" : "Live updates";
  switch (info.state) {
    case "not_installed":
      return { state: info.state, text: `${noun}: not set up`, action: "install" };
    case "installed":
      return {
        state: info.state,
        text:
          info.lastHookMs !== null
            ? `${noun}: receiving (last event ${formatAgo(info.lastHookMs, nowMs)})`
            : plugin
              ? "Plugin installed, no events yet. Restart OpenCode to load it."
              : "Live updates set up, none received yet. Start Codex and choose Trust when it asks.",
        action: "remove",
      };
    case "partial":
      return {
        state: info.state,
        text: !info.relayPresent
          ? "The helper program that sends live updates is missing. Repair puts it back."
          : plugin
            ? "The plugin is out of date. Repair rewrites it."
            : `Live updates: missing for ${info.missing.join(", ")}`,
        action: "repair",
      };
    case "unreadable":
      return {
        state: info.state,
        text: plugin
          ? "agentic-office.js in OpenCode's plugin folder cannot be read, or was not written by Agentopia. Nothing will be changed."
          : "The app's live-update settings file (hooks.json) is not plain JSON that can be edited safely (or is formatted by hand). Nothing will be changed.",
        action: null,
      };
  }
}

export interface HookSummary {
  text: string;
  tone: "muted" | "info" | "positive" | "attention" | "negative";
}

/** One short line for a compact card face; null when this harness has no live updates. */
export function hookSummary(info: HookInfo | null, harness: Harness): HookSummary | null {
  if (!info) return null;
  const plugin = harness === "open_code";
  const noun = plugin ? "Plugin" : "Live updates";
  switch (info.state) {
    case "not_installed":
      return { text: `${noun} not set up`, tone: "muted" };
    case "installed":
      return {
        text: info.lastHookMs !== null ? `${noun}: receiving` : `${noun}: no events yet`,
        tone: info.lastHookMs !== null ? "positive" : "info",
      };
    case "partial":
      return {
        text: !info.relayPresent ? "Helper program missing" : plugin ? "Plugin needs repair" : "Live updates need repair",
        tone: "attention",
      };
    case "unreadable":
      return { text: `${noun} unreadable`, tone: "negative" };
  }
}

export interface DiffLine {
  kind: "hunk" | "context" | "add" | "remove";
  text: string;
}

/** A unified diff as lines to color: `@@` hunk headers, `+` added, `-` removed, the rest context. */
export function diffLines(diff: string): DiffLine[] {
  return diff
    .split("\n")
    .filter((line) => line !== "")
    .map((text) => ({
      kind: text.startsWith("@@") ? "hunk" : text.startsWith("+") ? "add" : text.startsWith("-") ? "remove" : "context",
      text,
    }));
}
