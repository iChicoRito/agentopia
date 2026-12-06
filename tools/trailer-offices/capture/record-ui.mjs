// Records the scene 03b app-UI footage from the real app UI (Vite dev server) in headless Chromium: the Agents
// panel, the Activity feed, History and the agent details drawer, at 1920x1080, conformed to 30 fps.
// The backend is stub-ui.js with synthetic demo agents, events and sessions: no personal data.
// Usage: node record-ui.mjs <url> <officesDir> <outDir>
// Run only while holding the heavy lock (see the coordinator's memory rule).
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [url, officesDir, outDir, ...only] = process.argv.slice(2);
if (!url || !officesDir || !outDir) {
  console.error("usage: node record-ui.mjs <url> <officesDir> <outDir> [shotName...]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const videoDir = join(outDir, ".video");
mkdirSync(videoDir, { recursive: true });

const stub = readFileSync(new URL("./stub-ui.js", import.meta.url), "utf8");
const cursor = readFileSync(new URL("./cursor.js", import.meta.url), "utf8");
const exe = join(process.env.LOCALAPPDATA, "ms-playwright", "chromium-1234", "chrome-win64", "chrome.exe");

const offices = Object.fromEntries(
  readdirSync(officesDir).filter((f) => f.endsWith(".tmj")).map((f) => [f.slice(0, -4), readFileSync(join(officesDir, f), "utf8")]),
);
const OFFICE = "Open Bullpen";
const NOW = Date.now();
const FOLDERS = ["C:\\demo\\agentopia-site", "C:\\demo\\agentopia-api"];

const LEADS = [
  { harness: "claude_code", model: "claude-opus-5-5", name: "Atlas" },
  { harness: "codex", model: "gpt-5.5-codex", name: "Nova" },
  { harness: "gemini_cli", model: "gemini-3-pro", name: "Orion" },
  { harness: "open_code", model: "deepseek-chat", name: "Nexus" },
];
const WORK = [
  { state: "coding", tool: "Edit", target: "src/office/OfficeView.tsx" },
  { state: "testing", tool: "Bash", target: "npm test" },
  { state: "reviewing", tool: "Read", target: "src/trailer/scenes/04b.tsx" },
  { state: "researching", tool: "Grep", target: "characterFor" },
  { state: "planning", tool: "Write", target: "docs/plan.md" },
  { state: "executing", tool: "Bash", target: "npm run build" },
];
const HELPERS = [
  { agentType: "Explore", state: "researching", title: "Explore the office engine" },
  { agentType: "test-runner", state: "testing", title: "Run the trailer tests" },
  { agentType: "code-reviewer", state: "reviewing", title: "Review the montage camera" },
  { agentType: "run shell commands", state: "executing", title: "Check the render output" },
];

const agents = [];
const leads = [];
for (const [i, lead] of LEADS.entries()) {
  const work = WORK[i % WORK.length];
  const key = `${lead.harness}:s${i + 1}:lead`;
  agents.push({
    key, harness: lead.harness, sessionId: `s${i + 1}`, agentId: "lead", parentKey: null, depth: 0,
    name: lead.name, title: `Lead · ${work.target}`, agentType: null, model: lead.model,
    workspace: FOLDERS[i % FOLDERS.length], state: work.state, evidence: "observed",
    toolName: work.tool, target: work.target, color: i * 3, startedAtMs: NOW - 7_200_000 + i * 60_000,
    updatedAtMs: NOW - 20_000 + i * 1_000,
  });
  leads.push({ ...lead, key, workspace: FOLDERS[i % FOLDERS.length] });
}
for (const [j, helper] of HELPERS.entries()) {
  const parent = leads[j % leads.length];
  agents.push({
    key: `${parent.harness}:s${j + 1}:helper-${j}`, harness: parent.harness, sessionId: `s${j + 1}`,
    agentId: `helper-${j}`, parentKey: parent.key, depth: 1, name: `Helper-${j + 1}`, title: helper.title,
    agentType: helper.agentType, model: parent.model, workspace: parent.workspace, state: helper.state,
    evidence: "observed", toolName: null, target: null, color: 8 + j, startedAtMs: NOW - 3_600_000 + j * 90_000,
    updatedAtMs: NOW - 12_000 + j * 700,
  });
}

const events = [];
let clock = NOW - 26 * 60_000;
const push = (agent, kind, extra = {}) => {
  clock += 7_000 + Math.round(Math.random() * 9_000);
  events.push({
    id: `e${events.length + 1}`, dedupeKey: `d${events.length + 1}`, harness: agent.harness,
    model: agent.model, workspace: agent.workspace, sessionId: agent.sessionId, agentId: agent.agentId,
    parentAgentId: null, agentName: null, agentType: agent.agentType, kind, state: null, status: null,
    toolName: null, target: null, tsMs: clock, source: "hook", evidence: "observed", ...extra,
  });
};
for (const [i, agent] of agents.entries()) {
  const work = WORK[i % WORK.length];
  push(agent, "tool_started", { state: work.state, status: "started", toolName: work.tool, target: work.target });
  push(agent, "turn_completed", { state: work.state, status: "succeeded" });
}
push(agents[0], "permission_requested", { state: "processing", status: "pending", toolName: "Bash", target: "npm run tauri build" });
push(agents[1], "tool_failed", { state: "error", status: "failed", toolName: "Bash", target: "npm test" });
push(agents[4], "subagent_started", { state: "researching", status: "started", toolName: null, target: null });
push(agents[2], "prompt_submitted", { state: "planning", status: "started", toolName: null, target: "Add the History replay bar" });
push(agents[3], "turn_completed", { state: "completed", status: "succeeded" });
push(agents[5], "tool_started", { state: "coding", status: "started", toolName: "Edit", target: "src/trailer/office/sim.ts" });
push(agents[0], "status_changed", { state: "coding", status: "started", toolName: null, target: null });

const sessions = [
  {
    key: "claude_code:s1:lead", harness: "claude_code", sessionId: "s1", name: "Atlas", title: "Ship the launch trailer",
    workspace: FOLDERS[0], model: "claude-opus-5-5", startedAtMs: NOW - 2 * 3_600_000, lastEventAtMs: NOW - 25_000,
    endedAtMs: null, live: true, events: 184, agents: 3,
  },
  {
    key: "codex:s2:lead", harness: "codex", sessionId: "s2", name: "Nova", title: "Harden the office API",
    workspace: FOLDERS[1], model: "gpt-5.5-codex", startedAtMs: NOW - 26 * 3_600_000, lastEventAtMs: NOW - 24 * 3_600_000,
    endedAtMs: NOW - 24 * 3_600_000, live: false, events: 96, agents: 2,
  },
  {
    key: "gemini_cli:s3:lead", harness: "gemini_cli", sessionId: "s3", name: "Orion", title: "Theme audit",
    workspace: FOLDERS[0], model: "gemini-3-pro", startedAtMs: NOW - 50 * 3_600_000, lastEventAtMs: NOW - 48 * 3_600_000,
    endedAtMs: NOW - 48 * 3_600_000, live: false, events: 51, agents: 1,
  },
  {
    key: "open_code:s4:lead", harness: "open_code", sessionId: "s4", name: "Nexus", title: "Import the office files",
    workspace: FOLDERS[1], model: "deepseek-chat", startedAtMs: NOW - 3 * 3_600_000, lastEventAtMs: NOW - 2 * 3_600_000,
    endedAtMs: null, live: false, events: 38, agents: 2,
  },
];

const cfg = {
  layout: `@office:${OFFICE}`,
  offices,
  agents,
  events,
  sessions,
  roots: FOLDERS,
  tourSeen: true,
};

const SHOTS = [
  { name: "S03B-01-agents-panel", prepare: async (page) => {
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    if (await zoomIn.count()) {
      await zoomIn.click();
      await page.waitForTimeout(800);
    }
    const group = page.getByRole("button", { name: "Group by project folder" });
    if (await group.count()) await group.click();
    await page.waitForTimeout(500);
    const row = page.locator("[data-key]").first();
    if (await row.count()) await row.hover();
    await page.waitForTimeout(400);
  } },
  { name: "S03B-02-activity-feed", prepare: async (page) => {
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    if (await zoomIn.count()) {
      await zoomIn.click();
      await page.waitForTimeout(800);
    }
    const feed = page.locator('section[aria-label="Activity feed"] ol');
    if (await feed.count()) {
      await feed.hover();
      await page.mouse.wheel(0, -120);
      await page.waitForTimeout(400);
      await page.mouse.wheel(0, 80);
      await page.waitForTimeout(300);
    }
  } },
  { name: "S03B-03-history", prepare: async (page) => {
    await page.getByRole("button", { name: "History" }).first().click();
    await page.waitForTimeout(900);
    const table = page.locator("main[aria-label='History'] table");
    if (await table.count()) await table.hover();
    await page.waitForTimeout(400);
  } },
  { name: "S03B-04-agent-details", prepare: async (page) => {
    const row = page.locator("[data-key]").first();
    if (await row.count()) {
      await row.click();
      await page.waitForTimeout(700);
    }
  } },
];

const browser = await chromium.launch({
  executablePath: exe,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
});

async function record(shot) {
  // Playwright video and the CDP screencast both capture CSS pixels (1920 wide) even at deviceScaleFactor 2.
  // page.screenshot at "device" scale gives a true 3840x2160 master instead, so the zoom in Remotion stays at or
  // under 1:1. The panels are static; a short screenshot sequence is the real app UI without fake motion.
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  });
  await context.addInitScript(eval(stub), cfg);
  await context.addInitScript(eval(cursor));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const start = page.getByRole("button", { name: /start/i }).first();
  if (await start.count()) {
    await start.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    await start.click();
  }
  // Do not record until the app has really painted: the agents panel and one agent row must exist.
  await page.locator('section[aria-label="Active agents"]').waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await page.locator("[data-key]").first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(3200);
  await shot.prepare(page);

  const frameDir = join(videoDir, shot.name);
  mkdirSync(frameDir, { recursive: true });
  const count = 18;
  for (let i = 0; i < count; i++) {
    await page.screenshot({ path: join(frameDir, `frame-${String(i + 1).padStart(4, "0")}.png`), scale: "device" });
    await page.waitForTimeout(90);
  }
  await context.close();

  const target = join(outDir, `${shot.name}.mp4`);
  // 18 stills at 8 fps = 2.25 s; -r 30 gives 67 frames, more than any 03b UI shot needs.
  execFileSync("ffmpeg", [
    "-y", "-framerate", "8", "-i", join(frameDir, "frame-%04d.png"), "-r", "30",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-an",
    target,
  ], { stdio: "inherit" });
  console.log(`${shot.name}: ${target} (${count} stills)${errors.length ? ` errors: ${errors.slice(0, 3).join(" | ")}` : ""}`);
  const reviewDir = join(outDir, ".review");
  mkdirSync(reviewDir, { recursive: true });
  execFileSync("ffmpeg", ["-y", "-ss", "1", "-i", target, "-frames:v", "1", join(reviewDir, `${shot.name}.png`)], { stdio: "ignore" });
  const info = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_frames", "-of", "csv=p=0", target], { encoding: "utf8" }).trim();
  console.log(`${shot.name}: ${info}`);
}

for (const shot of SHOTS) {
  if (only.length && !only.includes(shot.name)) continue;
  await record(shot);
}
await browser.close();
console.log("done");
