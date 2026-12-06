import type { AgentState, AgentView, Harness } from "./types/agent";

/**
 * Dev-only REPLAY: a synthetic, clearly labelled agent script for checking the office without live
 * agents ("demo": one session and a subagent), under load ("stress": 30 agents), or as a full
 * department showcase ("crowd": 50 agents, each holding a job in one room). Never real data.
 * Enabled only by the build-time variable VITE_OFFICE_REPLAY=demo|stress|crowd.
 */
export type ReplayKind = "demo" | "stress" | "crowd";

type Script = [number, AgentState][];

const DEMO: Script = [
  [0, "discovered"], [3, "planning"], [12, "reading"], [20, "coding"], [32, "testing"], [40, "debugging"],
  [46, "coding"], [54, "delegating"], [72, "permission_required"], [78, "reviewing"], [86, "completed"], [90, "idle"],
];
/** The other characters in the demo, each on its own 100 s loop: [name, app, model, script]. */
const CAST: [string, Harness, string, Script][] = [
  ["Orion", "codex", "gpt-5.5-codex", [[0, "discovered"], [3, "executing"], [15, "testing"], [25, "waiting"], [32, "coding"], [45, "debugging"], [52, "completed"], [56, "idle"]]],
  ["Nexus", "open_code", "deepseek-chat", [[0, "discovered"], [4, "researching"], [20, "reading"], [34, "reviewing"], [48, "idle"], [80, "researching"]]],
  ["Astra", "gemini_cli", "gemini-3-pro", [[0, "discovered"], [5, "planning"], [18, "collaborating"], [30, "architecting"], [44, "processing"], [50, "idle"], [76, "planning"]]],
  ["Cipher", "generic", "qwen3-coder", [[0, "discovered"], [6, "coding"], [22, "delegating"], [26, "waiting"], [40, "refactoring"], [52, "error"], [56, "coding"], [70, "idle"]]],
];
const WORK: AgentState[] = ["coding", "reading", "researching", "testing", "executing", "planning", "reviewing", "architecting", "processing", "delegating", "idle", "debugging"];
const MODELS: [Harness, string][] = [["claude_code", "claude-opus-5-5"], ["codex", "gpt-5.5-codex"], ["open_code", "deepseek-chat"], ["gemini_cli", "gemini-3-pro"], ["generic", "kimi-k2"]];
const NAMES = ["Atlas", "Nova", "Orion", "Nexus", "Astra", "Cipher", "Axiom", "Vega", "Helix", "Titan", "Apollo", "Odin", "Loki", "Athena", "Hermes", "Iris", "Argo", "Cosmo", "Sirius", "Lyra", "Sol", "Luna", "Eclipse", "Pulse", "Orbit", "Echo", "Flux", "Neon", "Vortex", "Zenith"];

/**
 * The crowd demo's jobs: [department, states the agent works in, how many agents hold it]. The states come from the
 * activity map, so each agent walks to its own room and stays there. Reception greets, Engineering builds, the
 * Meeting room talks and hands off, the Library researches, the Lounge and Break room rest, and the four optional
 * rooms take their own work (Planning, Architecture, Testing, Review). Together: 50 agents.
 */
const JOBS: [string, AgentState[], number][] = [
  ["Reception", ["discovered"], 4],
  ["Engineering", ["coding", "reading", "executing", "debugging", "refactoring"], 7],
  ["Meeting room", ["delegating", "collaborating"], 6],
  ["Library", ["researching"], 6],
  ["Lounge", ["idle", "completed"], 9],
  ["Planning", ["planning"], 3],
  ["Architecture", ["architecting"], 3],
  ["Testing", ["testing"], 3],
  ["Review", ["reviewing"], 3],
  ["Break room", ["idle"], 6],
];

const view = (key: string, name: string, state: AgentState, color: number, parentKey: string | null = null, harness: Harness = "claude_code", model = "claude-opus-5-5", title = "Synthetic demo task"): AgentView => ({
  key, harness, sessionId: "replay", agentId: key, parentKey, depth: parentKey ? 1 : 0, name: `REPLAY ${name}`, title,
  agentType: null, model, workspace: null, state, evidence: state === "reviewing" ? "inferred" : "observed",
  toolName: null, target: null, color, startedAtMs: 0, updatedAtMs: 0,
});

const at = (script: Script, s: number) => [...script].reverse().find(([t]) => s >= t)![1];

/** The replay's agents at `t` ms after it started (the demo loops every 100 s). */
export function replayFrame(kind: ReplayKind, t: number): AgentView[] {
  if (kind === "stress") {
    return Array.from({ length: 30 }, (_, i) => {
      // Each agent changes state every 6-11 s, offset so they do not move in step; models cycle through every character.
      const period = 6000 + (i % 6) * 1000;
      const step = Math.floor((t + i * 1700) / period);
      const [harness, model] = MODELS[i % MODELS.length];
      return view(`replay:stress:${i}`, NAMES[i], t < 2000 ? "discovered" : WORK[(i * 7 + step * 5) % WORK.length], i % 16, null, harness, model);
    });
  }
  if (kind === "crowd") {
    const out: AgentView[] = [];
    let i = 0;
    for (const [department, states, count] of JOBS)
      for (let n = 0; n < count; n++, i++) {
        // Each agent keeps one job: it steps through that department's states, offset so the room does not move in step.
        const step = Math.floor((t + i * 1700) / 8000);
        const [harness, model] = MODELS[i % MODELS.length];
        const name = `${NAMES[i % NAMES.length]} ${Math.floor(i / NAMES.length) + 1}`;
        out.push(view(`replay:crowd:${i}`, name, states[step % states.length], i % 16, null, harness, model, `${department} · demo job`));
      }
    return out;
  }
  const s = (t / 1000) % 100;
  const main = view("replay:demo:main", "Atlas", at(DEMO, s), 0);
  const out = [main];
  // Atlas hands work to a helper while it delegates; the helper reports back and leaves.
  if (s >= 56 && s < 70) out.push(view("replay:demo:sub", "Nova", s < 58 ? "discovered" : s < 66 ? "reading" : "completed", 1, main.key, "claude_code", "claude-haiku-5-5"));
  CAST.forEach(([name, harness, model, script], i) => out.push(view(`replay:demo:${name}`, name, at(script, s), 2 + i * 2, null, harness, model)));
  // Cipher's helper (another robot) works while Cipher waits for it.
  if (s >= 23 && s < 42) out.push(view("replay:demo:cipher-helper", "Axiom", s < 25 ? "discovered" : s < 38 ? "coding" : "completed", 11, "replay:demo:Cipher", "generic", "glm-4.6"));
  return out;
}
