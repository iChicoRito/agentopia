// Agentic Office OpenCode plugin. Installed and removed by Agentic Office (Integrations screen).
// It sends OpenCode's permission prompts, questions and busy/idle status to Agentic Office on this
// computer, through its hook relay. It sends ids and names only: never prompts, replies, file
// contents or tool output. When Agentic Office is closed the relay exits at once.
import { spawn } from "node:child_process";

const RELAY = "__RELAY__";

// OpenCode 2 event names -> the names Agentic Office reads (OpenCode 1.x already uses those)
const RENAMED = {
  "session.execution.started": "session.status",
  "session.execution.succeeded": "session.status",
  "session.execution.failed": "session.status",
  "session.execution.interrupted": "session.status",
  "form.created": "question.asked",
  "form.replied": "question.replied",
  "form.cancelled": "question.rejected",
};

const FORWARDED = new Set([
  "permission.asked",
  "permission.replied",
  "question.asked",
  "question.replied",
  "question.rejected",
  "session.status",
]);

function send(payload) {
  try {
    const relay = spawn(RELAY, ["open_code"], { stdio: ["pipe", "ignore", "ignore"], windowsHide: true });
    relay.on("error", () => {});
    relay.stdin.on("error", () => {});
    relay.stdin.end(JSON.stringify(payload));
  } catch {
    // never disturb OpenCode
  }
}

const text = (v) => (typeof v === "string" ? v : undefined);

function forward(rawType, properties) {
  const raw = text(rawType)?.replace(".v2.", ".");
  if (!raw) return;
  const type = RENAMED[raw] || raw;
  if (!FORWARDED.has(type)) return;
  const p = (raw === "form.created" ? properties?.form : properties) || {};
  const patterns = p.patterns || p.resources;
  const busy = raw === "session.execution.started" ? "busy" : undefined;
  send({
    event: type,
    // OpenCode's own event name and its property names (never values), to check the shapes
    source_event: raw,
    keys: Object.keys(p),
    session_id: text(p.sessionID),
    request_id: text(p.id) || text(p.requestID) || text(p.permissionID),
    // the kind of permission (bash, edit, ...) and its first pattern (a command or a path)
    permission: text(p.permission) || text(p.action),
    pattern: Array.isArray(patterns) ? text(patterns[0]) : undefined,
    status: text(p.status?.type) || (raw.startsWith("session.execution.") ? busy || "idle" : undefined),
  });
}

export default {
  id: "agentic-office",
  // OpenCode 1.x: plugin hooks
  server: async () => ({
    event: async ({ event }) => forward(event?.type, event?.properties),
  }),
  // OpenCode 2: the server's event stream; a TUI context has none and gets nothing
  setup: async (ctx) => {
    if (typeof ctx?.event?.subscribe !== "function") return async () => {};
    const controller = new AbortController();
    (async () => {
      for await (const input of ctx.event.subscribe({ signal: controller.signal })) {
        forward(input?.type, input?.data);
      }
    })().catch(() => {});
    return async () => controller.abort();
  },
};
