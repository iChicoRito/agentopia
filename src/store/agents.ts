import { create } from "zustand";
import type { AgentEvent, AgentView } from "../types/agent";

/** Events kept for the live feed. */
export const FEED_LIMIT = 500;

/** Payload of the backend's `agents://changed` event. */
export interface AgentsChanged {
  seq: number;
  agents: AgentView[];
  removed: string[];
}

interface AgentsState {
  seq: number;
  agents: Record<string, AgentView>;
  /** Colour of every agent seen this run, kept after removal so its feed rows keep their colour. */
  colors: Record<string, number>;
  /** Codename of every agent seen this run (and stored ones), kept after removal so its feed rows keep its name. */
  names: Record<string, string>;
  /** Oldest first. */
  events: AgentEvent[];
  selected: string | null;
  /** Bumped by every `select` call, even for the agent already selected: the office re-frames on a repeated click. */
  focusSeq: number;
  applySnapshot(seq: number, agents: AgentView[]): void;
  applyDelta(delta: AgentsChanged): void;
  appendEvents(events: AgentEvent[]): void;
  /** Codenames and colours of stored agents (older feed rows); what this run saw wins. */
  remember(identities: { key: string; name: string; color: number }[]): void;
  select(key: string | null): void;
}

/** One agents store: the live one, and a separate one a replay feeds. */
export const createAgentsStore = () => create<AgentsState>()((set) => ({
  seq: 0,
  agents: {},
  colors: {},
  names: {},
  events: [],
  selected: null,
  focusSeq: 0,

  applySnapshot: (seq, agents) =>
    set((s) => ({
      seq,
      agents: Object.fromEntries(agents.map((a) => [a.key, a])),
      colors: { ...s.colors, ...Object.fromEntries(agents.map((a) => [a.key, a.color])) },
      names: { ...s.names, ...Object.fromEntries(agents.map((a) => [a.key, a.name])) },
      selected: s.selected && agents.some((a) => a.key === s.selected) ? s.selected : null,
    })),

  // deltas at or below the current seq are already part of the state
  applyDelta: (delta) =>
    set((s) => {
      if (delta.seq <= s.seq) return s;
      const agents = { ...s.agents };
      for (const a of delta.agents) agents[a.key] = a;
      for (const key of delta.removed) delete agents[key];
      const selected = s.selected && agents[s.selected] ? s.selected : null;
      const colors = { ...s.colors, ...Object.fromEntries(delta.agents.map((a) => [a.key, a.color])) };
      const names = { ...s.names, ...Object.fromEntries(delta.agents.map((a) => [a.key, a.name])) };
      return { seq: delta.seq, agents, colors, names, selected };
    }),

  // live events and the initial history load can overlap and arrive out of order
  appendEvents: (events) =>
    set((s) => {
      const seen = new Set(s.events.map((e) => e.id));
      const fresh = events.filter((e) => !seen.has(e.id));
      if (fresh.length === 0) return s;
      const merged = [...s.events, ...fresh].sort((a, b) => a.tsMs - b.tsMs);
      return { events: merged.slice(-FEED_LIMIT) };
    }),

  remember: (identities) =>
    set((s) => ({
      names: { ...Object.fromEntries(identities.map((i) => [i.key, i.name])), ...s.names },
      colors: { ...Object.fromEntries(identities.map((i) => [i.key, i.color])), ...s.colors },
    })),

  // Every click counts, even on the agent already selected: that is how a panned-away camera comes back to it.
  select: (key) => set((s) => ({ selected: key, focusSeq: s.focusSeq + 1 })),
}));

export type AgentsStore = ReturnType<typeof createAgentsStore>;

/** The live agents, fed by the backend. */
export const useAgents = createAgentsStore();
/** A replay's agents (History): fed by replay frames, never by the backend. */
export const useReplayAgents = createAgentsStore();
