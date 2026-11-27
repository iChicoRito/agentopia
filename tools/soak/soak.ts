// Soak test driver: synthetic agents ("SOAK", tool `soak`, evidence inferred) sent to a running Agentic
// Office through its named pipe as generic v1 messages, one connection per message like the relay.
// Run: node tools/soak/soak.ts --minutes 60 --sessions 6 --subagents 4 [--seed 1]
import { connect } from "node:net";
import process from "node:process";

export type GenericEvent = {
  tool: "soak";
  session: string;
  agent?: string;
  parent?: string;
  kind: string;
  state?: string;
  name?: string;
  tool_name?: string;
  id: string;
  evidence: "inferred";
};
export type Planned = { atMs: number; payload: GenericEvent };

const PIPE = "\\\\.\\pipe\\agentic-office-v1";
/** Tools the agents use, with the state each shows. */
const WORK: readonly (readonly [string, string])[] = [
  ["Read", "reading"],
  ["Edit", "coding"],
  ["Bash", "executing"],
  ["Grep", "researching"],
  ["Bash", "testing"],
  ["TodoWrite", "planning"],
];

/** Deterministic random numbers (mulberry32), so the same seed gives the same plan. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `sessions` main agents, each in turns (prompt, tools, turn end) for the whole run, and each keeping
 * `subagents` subagents alive: one lives 1–3 min, then a new one takes its place. Every agent starts a
 * tool every 3–10 s. At the end every session ends. Sorted by time.
 */
export function plan({ seed, sessions, subagents, minutes }: { seed: number; sessions: number; subagents: number; minutes: number }): Planned[] {
  const rnd = random(seed);
  const between = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo));
  const end = minutes * 60_000;
  const out: Planned[] = [];
  let n = 0;
  for (let s = 1; s <= sessions; s++) {
    const session = `s${s}`;
    const push = (atMs: number, kind: string, extra: Partial<GenericEvent> = {}) =>
      out.push({ atMs, payload: { tool: "soak", session, kind, id: `soak-${seed}-${n++}`, evidence: "inferred", ...extra } });
    const work = (from: number, to: number, agent?: string) => {
      for (let t = from + between(3_000, 10_000); t < to - 1_000; t += between(3_000, 10_000)) {
        const [tool_name, state] = WORK[between(0, WORK.length)];
        push(t, "tool_started", { agent, tool_name, state });
        push(Math.min(t + between(500, 2_500), to - 500), "tool_finished", { agent, tool_name });
      }
    };
    push(0, "session_started", { name: `SOAK session ${s}` });
    for (let t = between(500, 3_000); t < end - 20_000; ) {
      const turnEnd = Math.min(t + between(30_000, 120_000), end - 10_000);
      push(t, "prompt_submitted");
      work(t, turnEnd);
      push(turnEnd, "turn_completed");
      t = turnEnd + between(3_000, 10_000);
    }
    for (let slot = 0; slot < subagents; slot++) {
      for (let st = between(1_000, 8_000), gen = 0; st < end - 15_000; gen++) {
        const agent = `sub${slot}-${gen}`;
        const stop = Math.min(st + between(60_000, 180_000), end - 5_000);
        push(st, "subagent_started", { agent, parent: "main", name: `SOAK s${s} helper ${slot + 1}.${gen + 1}` });
        work(st, stop, agent);
        push(stop, "subagent_finished", { agent });
        st = stop + between(500, 2_000);
      }
    }
    push(end, "session_ended");
  }
  return out.sort((a, b) => a.atMs - b.atMs);
}

/** One v1 message over the pipe; false when no app is listening or the send failed. */
function send(payload: GenericEvent): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = connect(PIPE);
    sock.on("error", () => resolve(false));
    sock.on("connect", () => sock.end(JSON.stringify({ v: 1, harness: "generic", receivedAtMs: Date.now(), payload })));
    sock.on("close", (hadError) => resolve(!hadError));
  });
}

async function main(): Promise<void> {
  const arg = (name: string, fallback: number) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? Number(process.argv[i + 1]) : fallback;
  };
  const events = plan({ seed: arg("seed", 1), sessions: arg("sessions", 6), subagents: arg("subagents", 4), minutes: arg("minutes", 60) });
  const start = Date.now();
  let [sent, failed, reported] = [0, 0, start];
  for (const e of events) {
    const wait = start + e.atMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (await send(e.payload)) sent++;
    else failed++;
    if (Date.now() - reported >= 60_000) {
      console.log(`${Math.round((Date.now() - start) / 60_000)} min: sent ${sent}, failed ${failed}`);
      reported = Date.now();
    }
  }
  console.log(`done: planned ${events.length}, sent ${sent}, failed ${failed}`);
}

// a script run, not the test importing the plan
if (process.argv[1]?.endsWith("soak.ts")) void main();
