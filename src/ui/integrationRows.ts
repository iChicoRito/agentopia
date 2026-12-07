import type {
  Evidence,
  HookInfo,
  HookState,
  InstallCommand,
  InstallStatus,
  Integration,
  ProductKind,
  ProductStatus,
} from "../ipc/backend";
import type { AgentEvent, AgentView, Harness } from "../types/agent";
import { formatAgo } from "./labels";
import { HARNESS_LABELS } from "./palette";

export interface IntegrationRow {
  harness: Harness;
  name: string;
  /** The row's product kind: every named harness is a CLI. Null for Other tools. */
  kind: ProductKind | null;
  /** Detected, files found only, or not detected. Null for Other tools. */
  status: InstallStatus | null;
  evidence: Evidence[];
  lookedIn: string[];
  /** The executable and alias names the harness is invoked as; used by the locator lookup. */
  programs: string[];
  commands: InstallCommand[];
  guideUrl: string | null;
  note: string | null;
  /** The CLI's program path when it was found; null when it is not installed. */
  program: string | null;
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
    // the status refreshes every 10 s; the feed shows newer events as they arrive
    const seen = events.filter((e) => e.harness === i.harness).map((e) => e.tsMs);
    if (i.lastEventMs !== null) seen.push(i.lastEventMs);
    return {
      harness: i.harness,
      name: HARNESS_LABELS[i.harness] ?? i.harness,
      kind: i.kind,
      status: i.status,
      evidence: i.evidence,
      lookedIn: i.lookedIn,
      programs: i.programs,
      commands: i.commands,
      guideUrl: i.guideUrl,
      note: i.note,
      program: i.program,
      found: i.found,
      monitoring: generic
        ? `Updates sent through Agentopia's helper program. ${i.found.length ? `Seen running (estimated): ${i.found.join(", ")}` : "No programs watched."}`
        : i.status === "not_detected"
          ? "Not detected on this computer"
          : i.monitoring === "passive"
            ? PASSIVE
            : "Not followed yet",
      running: i.running,
      liveAgents: agents.filter((a) => a.harness === i.harness && a.state !== "disconnected").length,
      lastSeenMs: seen.length > 0 ? Math.max(...seen) : null,
      hooks: i.hooks,
      enabled: i.enabled,
    };
  });
}

/** The two top-level sections of the Integrations page, in their render order. */
export interface IntegrationsSections {
  /** Named CLI harness cards, in backend order. */
  namedHarnesses: IntegrationRow[];
  /** The Other tools card, rendered after the named terminal entries. */
  otherTools: IntegrationRow | null;
  /** CLI and TUI catalog rows; TUI stays with CLI. */
  cliProducts: ProductStatus[];
  /** Desktop application rows. */
  desktopProducts: ProductStatus[];
}

/** Splits the page for prompt-26's CLI-Based Harnesses and Desktop Applications headings. */
export function integrationSections(rows: IntegrationRow[], products: ProductStatus[]): IntegrationsSections {
  return {
    namedHarnesses: rows.filter((row) => row.harness !== "generic"),
    otherTools: rows.find((row) => row.harness === "generic") ?? null,
    cliProducts: products.filter((product) => product.kind !== "desktop"),
    desktopProducts: products.filter((product) => product.kind === "desktop"),
  };
}

/** How many named integrations were found: harnesses and catalog products alike, never Other tools. */
export function foundCount(rows: IntegrationRow[], products: ProductStatus[]): number {
  const harnesses = rows.filter((row) => row.harness !== "generic" && row.status !== "not_detected").length;
  return harnesses + products.filter((product) => product.status !== "not_detected").length;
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
