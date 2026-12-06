// Pure helpers for the pixel-art concept GUIs (prompt-24): who is in the Agents panel at a frame, and the Activity
// rows an office cast produces. They read the same AgentScripts the office sim walks, so the GUI and the office agree.
import {stateLabel} from "../../../../src/ui/labels.ts";
import type {AgentState, Harness} from "../../../../src/types/agent";
import type {AgentScript} from "../../office/sim.ts";

/** The app's codenames (src-tauri/src/agents/codenames.rs), in the spec's order. */
export const CODENAMES = [
  "Atlas", "Nova", "Orion", "Nexus", "Astra", "Cipher", "Axiom", "Vega", "Helix", "Titan", "Apollo", "Odin", "Loki", "Athena",
  "Hermes", "Iris", "Argo", "Cosmo", "Sirius", "Lyra", "Sol", "Luna", "Eclipse", "Pulse", "Orbit", "Echo", "Flux", "Neon",
  "Vortex", "Zenith", "Comet", "Frost", "Ember", "Blaze", "Prism", "Quartz", "Onyx", "Obsidian", "Cobalt", "Indigo", "Rune",
  "Sage", "Scout", "Ghost", "Shade", "Phantom", "Zero", "Alpha", "Sigma", "Omega",
] as const;

export type Brand = "claude" | "codex" | "gemini" | "deepseek";

/** The model logo for a lead's model id. */
export function brandOf(model: string | undefined): Brand {
  const id = (model ?? "").toLowerCase();
  if (id.includes("claude")) return "claude";
  if (id.includes("gemini")) return "gemini";
  if (id.includes("deepseek")) return "deepseek";
  return "codex";
}

export type AgentRow = {
  key: string;
  name: string;
  brand: Brand;
  harness: Harness;
  state: AgentState;
  /** 0 for a lead, 1 for its sub-agents. */
  depth: number;
  /** The frame the agent first shows up (its first state change). */
  spawnAt: number;
  color: number;
};

/** The agent's state at a frame, or null before it shows up. */
export function stateAt(script: AgentScript, frame: number): AgentState | null {
  const change = script.states.findLast((entry) => entry.at <= frame);
  if (!change) return null;
  return script.leaveAt !== undefined && frame >= script.leaveAt ? "disconnected" : change.state;
}

const codename = (index: number) => CODENAMES[index % CODENAMES.length];

/** Every agent shown at a frame, each lead followed by its sub-agents, leads in the order they showed up. */
export function agentRows(scripts: readonly AgentScript[], frame: number, nameOffset = 0): AgentRow[] {
  const named = scripts.map((script, index) => ({script, name: codename(nameOffset + index)}));
  const byKey = new Map(named.map((entry) => [entry.script.key, entry]));
  const row = ({script, name}: (typeof named)[number], depth: number): AgentRow | null => {
    const state = stateAt(script, frame);
    if (!state) return null;
    const lead = script.parentKey ? byKey.get(script.parentKey)?.script : script;
    return {
      key: script.key, name, brand: brandOf(lead?.model), harness: lead?.harness ?? "generic", state, depth,
      spawnAt: script.states[0].at, color: script.color,
    };
  };
  const leads = named.filter((entry) => !entry.script.parentKey || !byKey.has(entry.script.parentKey))
    .sort((a, b) => a.script.states[0].at - b.script.states[0].at);
  return leads.flatMap((lead) => {
    const top = row(lead, 0);
    if (!top) return [];
    const helpers = named.filter((entry) => entry.script.parentKey === lead.script.key)
      .map((entry) => row(entry, 1)).filter((entry): entry is AgentRow => entry !== null);
    return [top, ...helpers];
  });
}

/** One line of the Activity feed, as the app's ActivityRow shows an event (src/ui/labels.ts KIND_LABELS). */
export type ActivityRow = {
  /** The frame of the change it reports. */
  at: number;
  key: string;
  name: string;
  color: number;
  label: string;
  /** Picks the row's icon and colour: the agent's new state, or the state the event stands for. */
  state: AgentState;
  /** "tool · target", the helper's task, or the folder; "" when the app shows none. */
  detail: string;
  inferred: boolean;
};

/** The tool and target an agent's state change reports. Deterministic per change. */
const TOOLS: Partial<Record<AgentState, readonly string[]>> = {
  reading: ["Read · src/office/map.ts", "Read · src/ui/labels.ts", "Read · docs/README.md"],
  coding: ["Edit · src/App.tsx", "Edit · src/office/doors.ts"],
  refactoring: ["Edit · src/store/agents.ts"],
  executing: ["Bash · npm run build", "Bash · git status", "Bash · cargo check"],
  testing: ["Bash · npm test", "Bash · cargo test"],
  debugging: ["Bash · cargo check"],
  reviewing: ["Read · src/monitor/runtime.rs"],
  researching: ["WebSearch · tauri 2 tray"],
  planning: ["TodoWrite · 4 tasks"],
};

/**
 * The Activity feed for a cast, newest first, up to `frame`: every state change and leave in the scripts becomes
 * the event the app would show for it. A lead's arrival is "Started", a sub-agent's is "Helper started"; a
 * sub-agent done is "Helper finished"; a lead back to idle after work is "Reply finished"; a lead leaving is "Ended".
 */
export function activityRows(scripts: readonly AgentScript[], frame: number, folder: string, nameOffset = 0): ActivityRow[] {
  const rows: ActivityRow[] = [];
  scripts.forEach((script, index) => {
    const base = {key: script.key, name: codename(nameOffset + index), color: script.color};
    const helper = script.parentKey !== undefined;
    script.states.forEach((change, step) => {
      const inferred = change.evidence === "inferred";
      const row = (label: string, state: AgentState, detail: string) =>
        rows.push({...base, at: change.at, label, state, detail, inferred});
      if (step === 0 && helper) return row("Helper started", "delegating", script.agentType ?? "");
      if (step === 0 || change.state === "discovered") return row("Started", "discovered", folder);
      if (change.state === "completed") return row(helper ? "Helper finished" : "Done", "completed", helper ? script.agentType ?? "" : "");
      if (change.state === "idle") return row("Reply finished", "completed", "");
      const tools = TOOLS[change.state];
      row(stateLabel(change.state), change.state, tools ? tools[(index + step) % tools.length] : "");
    });
    if (script.leaveAt !== undefined && !helper) {
      rows.push({...base, at: script.leaveAt, label: "Ended", state: "disconnected", detail: "", inferred: false});
    }
  });
  return rows.filter((row) => row.at <= frame).sort((a, b) => b.at - a.at || a.key.localeCompare(b.key));
}
