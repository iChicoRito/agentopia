// Probe: can My Office be driven and recorded in headless Chromium? New office (Blank), floor, wall, one desk.
// Usage: node builder-probe.mjs <url> <outDir>
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [url, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const stub = eval(readFileSync(new URL("./stub.js", import.meta.url), "utf8"));
const cursor = eval(readFileSync(new URL("./cursor.js", import.meta.url), "utf8"));
const exe = join(process.env.LOCALAPPDATA, "ms-playwright", "chromium-1234", "chrome-win64", "chrome.exe");
const browser = await chromium.launch({ executablePath: exe, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await context.addInitScript(stub, { layout: "default", offices: {}, agents: [], tourSeen: true });
await context.addInitScript(cursor);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = async (name) => page.screenshot({ path: join(out, `${name}.png`) });

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const start = page.getByRole("button", { name: /start/i }).first();
if (await start.count()) await start.click();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "My Office" }).first().click().catch(async () => page.getByText("My Office").first().click());
await page.waitForTimeout(1200);
await page.mouse.move(900, 500);
await shot("01-start");
await page.getByText("New office").first().click();
await page.waitForTimeout(800);
await shot("02-dialog");
await page.locator("#office-name").fill("Probe");
await page.getByText("Blank", { exact: true }).first().click();
await page.waitForTimeout(300);
await shot("03-dialog-blank");
await page.getByRole("button", { name: "Create office" }).click();
await page.waitForTimeout(2000);
await page.mouse.move(800, 520);
await shot("04-builder");

// Screencast test: JPEG frames with timestamps while the pointer moves.
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  frames.push({ t: f.metadata.timestamp, bytes: f.data.length });
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await page.keyboard.press("f");
await page.waitForTimeout(500);
await page.mouse.move(700, 450, { steps: 10 });
await page.mouse.down();
await page.mouse.move(950, 600, { steps: 30 });
await page.mouse.up();
await page.waitForTimeout(500);
await cdp.send("Page.stopScreencast");
await shot("05-floor");
const span = frames.length > 1 ? frames.at(-1).t - frames[0].t : 0;
console.log(`screencast: ${frames.length} frames over ${span.toFixed(2)} s (${(frames.length / Math.max(span, 0.001)).toFixed(1)} fps), avg ${(frames.reduce((n, f) => n + f.bytes, 0) / Math.max(1, frames.length) / 1024).toFixed(0)} KiB base64`);

await page.keyboard.press("w");
await page.waitForTimeout(400);
await shot("06-wall-tool");
await page.keyboard.press("4");
await page.waitForTimeout(600);
await shot("07-furniture-tab");
const tools = await page.evaluate(() => [...document.querySelectorAll("button[aria-label], [role=tab]")].map((b) => b.getAttribute("aria-label") || b.textContent.trim()).filter(Boolean).slice(0, 80));
writeFileSync(join(out, "labels.json"), JSON.stringify(tools, null, 1));
console.log(errors.length ? "errors: " + errors.slice(0, 5).join(" | ") : "no page errors");
await browser.close();
