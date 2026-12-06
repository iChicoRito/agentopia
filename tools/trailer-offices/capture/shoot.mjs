// Screenshots of the trailer offices running in the app's own UI (Vite dev server) in headless Chromium.
// Usage: node shoot.mjs <url> <officesDir> <outDir> [officeName...] [--probe]
import { chromium } from "playwright-core";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [url, dir, out, ...rest] = process.argv.slice(2);
const probe = rest.includes("--probe");
const only = rest.filter((a) => !a.startsWith("--"));
const stub = eval(readFileSync(new URL("./stub.js", import.meta.url), "utf8"));
const exe = join(process.env.LOCALAPPDATA, "ms-playwright", "chromium-1234", "chrome-win64", "chrome.exe");
mkdirSync(out, { recursive: true });

const offices = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".tmj")).map((f) => [f.slice(0, -4), readFileSync(join(dir, f), "utf8")]));

// Lead agents rotate through the four model characters; every third agent is a sub-agent (a robot) of a lead.
const LEADS = [["claude_code", "claude-opus-5-5"], ["codex", "gpt-5.5-codex"], ["gemini_cli", "gemini-3-pro"], ["open_code", "deepseek-chat"]];
const NAMES = ["Atlas", "Nova", "Orion", "Nexus", "Astra", "Cipher", "Axiom", "Vega", "Helix", "Titan", "Apollo", "Odin", "Iris", "Argo", "Cosmo", "Sirius", "Lyra", "Sol", "Luna", "Pulse", "Orbit", "Echo", "Flux", "Neon", "Zenith", "Hermes", "Athena", "Loki", "Eclipse", "Vortex"];
const WORK = {
  engineering: ["coding", "implement feature"],
  research: ["researching", "Explore codebase"],
  conference: ["collaborating", "write docs"],
  lounge: ["idle", "idle"],
  break: ["idle", "idle"],
  planning: ["planning", "Plan"],
  architecture: ["architecting", "architect design"],
  testing: ["testing", "test-runner"],
  review: ["reviewing", "code-reviewer"],
  entrance: ["discovered", "set up project"],
};

function cast(tmj) {
  const map = JSON.parse(tmj);
  const points = map.layers.find((l) => l.name === "interactions").objects;
  const byArea = {};
  for (const p of points) {
    const area = p.properties.find((x) => x.name === "area").value;
    byArea[area] = (byArea[area] ?? 0) + 1;
  }
  const agents = [];
  const leads = [];
  let n = 0;
  for (const [area, spots] of Object.entries(byArea)) {
    const want = area === "entrance" ? 1 : Math.max(1, Math.round(spots * 0.6));
    const [state, task] = WORK[area] ?? ["idle", "idle"];
    for (let i = 0; i < want; i++, n++) {
      const sub = n % 3 === 2 && leads.length > 0;
      const [harness, model] = sub ? ["claude_code", "claude-haiku-5-5"] : LEADS[leads.length % LEADS.length];
      const key = `trailer:${n}`;
      const parent = sub ? leads[n % leads.length] : null;
      agents.push({
        key, harness, sessionId: `s${n}`, agentId: key, parentKey: parent, depth: parent ? 1 : 0,
        name: NAMES[n % NAMES.length], title: sub ? task : `${area} work`, agentType: sub ? task : null, model,
        workspace: null, state, evidence: "observed", toolName: null, target: null, color: n % 16, startedAtMs: 0, updatedAtMs: 0,
      });
      if (!sub) leads.push(key);
    }
  }
  return agents;
}

const browser = await chromium.launch({ executablePath: exe, args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const name of Object.keys(offices).filter((n) => only.length === 0 || only.includes(n))) {
  const agents = cast(offices[name]);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await context.addInitScript(stub, { layout: `@office:${name}`, offices, agents });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  if (probe) await page.screenshot({ path: join(out, `${name}-0-title.png`) });
  const start = page.getByRole("button", { name: /start/i }).first();
  if (await start.count()) await start.click();
  await page.waitForTimeout(probe ? 3000 : 2500);
  // More room for the office: hide the Activity panel, then fit the office (key 0).
  const hide = page.getByRole("button", { name: "Hide activity" });
  if (await hide.count()) await hide.click();
  await page.waitForTimeout(600);
  const view = page.locator('[aria-label^="Office (keys"]').first();
  if (await view.count()) { await view.focus(); await page.keyboard.press("0"); }
  if (probe) await page.screenshot({ path: join(out, `${name}-1-start.png`) });
  await page.waitForTimeout(14000);
  await page.screenshot({ path: join(out, `${name}.png`) });
  const leads = agents.filter((a) => !a.parentKey).length;
  console.log(`${name}: ${agents.length} agents (${leads} leads, ${agents.length - leads} sub-agents)${errors.length ? " errors: " + errors.slice(0, 3).join(" | ") : ""}`);
  await context.close();
}
await browser.close();
