// Usage: node tools/trailer-offices/capture/record-builder.mjs [url] [output-directory]
// Browser data and IPC live in an isolated context. The approved TMJ is read only.
import {deepStrictEqual, ok} from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright-core";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const url = process.argv[2] ?? "http://localhost:1437/";
const out = resolve(process.argv[3] ?? join(root, "trailer/public/media/recordings"));
const scratch = mkdtempSync(join(tmpdir(), "agentopia-builder-"));
const basename = "garage-startup-builder";
const manifest = process.argv[3] ? join(out, basename + ".json") : join(root, "trailer/src/scenes/04a-garage-startup.json");
const name = "Garage Startup";
const approved = readFileSync(join(root, "trailer/offices", name + ".tmj"), "utf8");
const stub = readFileSync(new URL("./stub.js", import.meta.url), "utf8");
const cursor = readFileSync(new URL("./cursor.js", import.meta.url), "utf8");
const chromiumExe = join(process.env.LOCALAPPDATA ?? "", "ms-playwright/chromium-1234/chrome-win64/chrome.exe");
const browser = await chromium.launch({
  executablePath: process.env.TRAILER_CHROMIUM ?? (existsSync(chromiumExe) ? chromiumExe : undefined),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

// Record the synthetic harness notifications at the same IPC boundary the app uses.
function playbackBridge() {
  const tauri = window.__TAURI_INTERNALS__;
  const callbacks = new Map();
  const listeners = new Map();
  const transform = tauri.transformCallback.bind(tauri);
  const invoke = tauri.invoke.bind(tauri);
  tauri.transformCallback = (callback, once) => {
    const id = transform(callback, once);
    callbacks.set(id, callback);
    return id;
  };
  tauri.invoke = async (command, args) => {
    const result = await invoke(command, args);
    if (command === "plugin:event|listen" && args.event === "agents://changed") {
      listeners.set(result, args.handler);
    }
    if (command === "plugin:event|unlisten") listeners.delete(args.eventId);
    return result;
  };
  window.builderAgentDelta = (payload) => {
    for (const [id, handler] of listeners) {
      callbacks.get(handler)?.({id, event: "agents://changed", payload});
    }
    return listeners.size;
  };
}

const fps = 30;
const frames = [];
const marks = {};
const errors = [];
console.log("Capture scratch:", scratch);

try {
  const context = await browser.newContext({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1});
  await context.addInitScript({
    content: "(" + stub + ")({layout:'default',offices:{},agents:[],tourSeen:true});(" +
      playbackBridge.toString() + ")();(" + cursor + ")();",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", ({data, metadata, sessionId}) => {
    void cdp.send("Page.screencastFrameAck", {sessionId}).catch(() => {});
    if (!Number.isFinite(metadata.timestamp)) return;
    const file = String(frames.length).padStart(5, "0") + ".jpg";
    writeFileSync(join(scratch, file), Buffer.from(data, "base64"));
    frames.push({time: metadata.timestamp, file});
  });

  const pause = (ms = 250) => page.waitForTimeout(ms);
  const button = (label, scope = page) => scope.getByRole("button", {name: label, exact: typeof label === "string"});
  const canvas = page.getByRole("img", {name: "Office canvas"});
  const tools = page.getByRole("toolbar", {name: "Tools", exact: true});
  const tabs = page.getByRole("group", {name: "Panel tabs"});
  const selectTool = (label) => click(button(label, tools));
  const selectTab = (label) => click(button(label, tabs));
  const getOffice = () => page.evaluate(async () => (await import("/src/sandbox/store.ts")).useSandbox.getState().office);
  async function moveTo(target) {
    await target.scrollIntoViewIfNeeded();
    const bounds = await target.boundingBox();
    ok(bounds, "Target has no visible bounds");
    const point = {x: Math.round(bounds.x + bounds.width / 2), y: Math.round(bounds.y + bounds.height / 2)};
    await page.mouse.move(point.x, point.y, {steps: 6});
    return point;
  }
  async function click(target) {
    const point = await moveTo(target);
    await target.click();
    return point;
  }
  function mark(id, point = {x: 960, y: 540}) {
    marks[id] = {time: Date.now() / 1000, ...point};
    console.log(id);
  }

  await page.goto(url, {waitUntil: "domcontentloaded"});
  await button(/^start$/i).first().click();
  await button("My Office").first().click();
  const hideActivity = button("Hide activity");
  if (await hideActivity.count()) await hideActivity.first().click();
  const target = await page.evaluate(async ({approved, name}) => {
    const [{fromTmj}, {docToOffice}, catalog, {roomKind}] = await Promise.all([
      import("/src/sandbox/format.ts"), import("/src/sandbox/resolve.ts"),
      import("/src/sandbox/catalog.ts"), import("/src/sandbox/rooms.ts"),
    ]);
    const parsed = fromTmj(approved);
    if ("errors" in parsed) throw new Error(parsed.errors.join("; "));
    const decoded = docToOffice(parsed.doc, name);
    if ("errors" in decoded) throw new Error(decoded.errors.join("; "));
    const office = decoded.office;
    return {
      ...office,
      assets: office.assets.map((placed) => {
        const asset = catalog.assetById(placed.asset);
        return {...placed, label: asset.label, category: asset.category};
      }),
      floors: Object.fromEntries(catalog.FLOORS.map(({id, label}) => [id, label])),
      wallLabel: catalog.wallThemeById(office.walls[0].theme).label,
      rooms: office.rooms.map((room) => ({...room, label: roomKind(room.area).label})),
    };
  }, {approved, name});

  await cdp.send("Page.startScreencast", {format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1});
  await pause(400);
  await click(page.getByText("New office", {exact: true}).first());
  await pause(220);
  mark("room");
  await page.locator("#office-name").fill(name);
  await click(page.getByText("Custom", {exact: true}));
  await page.locator("#office-width").fill(String(target.width));
  await page.locator("#office-height").fill(String(target.height));
  await click(page.getByText("Blank", {exact: true}));
  await pause(320);
  await click(button("Create office"));
  await canvas.locator("canvas").first().waitFor();
  await pause(600);
  deepStrictEqual([(await getOffice()).width, (await getOffice()).height], [target.width, target.height]);

  const grid = await canvas.boundingBox();
  const mapWidth = (target.width + target.height) * 16;
  const mapHeight = (target.width + target.height) * 8 + 72;
  const zoom = Math.max(1, Math.min(6, Math.floor(Math.min(grid.width / mapWidth, grid.height / mapHeight))));
  const originX = grid.x + Math.round((grid.width - mapWidth * zoom) / 2 + target.height * 16 * zoom);
  const originY = grid.y + Math.round((grid.height - mapHeight * zoom) / 2 + 64 * zoom);

  const tile = (tx, ty) => ({x: Math.round(originX + (tx - ty) * 16 * zoom), y: Math.round(originY + ((tx + ty) * 8 + 8) * zoom)});
  async function stroke(x0, y0, x1, y1) {
    const a = tile(x0, y0);
    const b = tile(x1, y1);
    await page.mouse.move(a.x, a.y, {steps: 3});
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, {steps: 5});
    await page.mouse.up();
    return b;
  }
  async function swatch(label) {
    // Asset buttons include their footprint after the visible label.
    return click(button(label + ", 1×1"));
  }

  await selectTool("Floor brush");
  await swatch(target.floors[target.floor[0]]);
  for (let y = 0; y < target.height; y++) {
    const point = await stroke(0, y, target.width - 1, y);
    if (y === 0) {
      mark("floor", point);
      await pause(330);
    }
  }
  for (let y = 0; y < target.height; y++) {
    for (let x = 0; x < target.width;) {
      const material = target.floor[y * target.width + x];
      let end = x;
      while (end + 1 < target.width && target.floor[y * target.width + end + 1] === material) end++;
      if (material !== target.floor[0]) {
        if (!(await getOffice()).floor.slice(y * target.width + x, y * target.width + end + 1).every((id) => id === material)) {
          if (await page.getByRole("button", {name: target.floors[material] + ", 1×1", exact: true}).getAttribute("aria-pressed") !== "true") {
            await swatch(target.floors[material]);
          }
          await stroke(x, y, end, y);
        }
      }
      x = end + 1;
    }
  }
  deepStrictEqual((await getOffice()).floor, target.floor);
  await pause();

  await selectTool("Wall brush");
  await swatch(target.wallLabel + " wall");
  mark("walls", await stroke(0, 0, 9, 0));
  await stroke(0, 1, 0, 9);
  await click(page.getByRole("switch", {name: "Windows", exact: true}));
  await selectTool("Select");
  await swatch(target.wallLabel + " wall");
  for (const [index, wall] of target.walls.entries()) {
    if (wall?.window) await stroke(index % target.width, Math.floor(index / target.width), index % target.width, Math.floor(index / target.width));
  }
  deepStrictEqual((await getOffice()).walls, target.walls);
  await pause();

  async function place(asset, tx = asset.tx, ty = asset.ty, showChoice = false) {
    const escaped = asset.label.replace(/[.*+?^\u007b\u007d$()|[\]\\]/g, "\\$&");
    const swatch = button(new RegExp("^" + escaped + ","));
    if ((await swatch.getAttribute("aria-pressed")) !== "true") {
      const selected = await click(swatch);
      if (showChoice) {
        mark("desk-choice", selected);
        await pause(380);
      }
    }
    const point = tile(tx, ty);
    await page.mouse.move(point.x, point.y, {steps: 7});
    await page.mouse.click(point.x, point.y);
    await faceAndConfirm(asset);
    return point;
  }
  async function faceAndConfirm(asset) {
    const getGhost = () => page.evaluate(async () => (await import("/src/sandbox/store.ts")).useSandbox.getState().ghost);
    for (let rotations = 0; rotations < 4 && (await getGhost())?.facing !== asset.facing; rotations++) {
      await page.keyboard.press("r");
    }
    const ghost = await getGhost();
    ok(ghost?.parked && ghost.check.ok && ghost.facing === asset.facing,
      "Invalid placement for " + asset.label + ": " + JSON.stringify(ghost));
    await page.keyboard.press("Enter");
  }

  const moved = target.assets.find(({asset}) => asset === "monstera_planter");
  for (const [stage, label, assets] of [
    ["desks", "Furniture", target.assets.filter(({asset}) => asset === "workstation_oak")],
    ["seating", "Seating", target.assets.filter(({category}) => category === "seating")],
    ["equipment", "Equipment", target.assets.filter(({category}) => category === "equipment")],
    ["furniture", "Furniture", target.assets.filter(({category, asset}) => category === "furniture" && asset !== "workstation_oak")],
    ["decor", "Decor", target.assets.filter(({category}) => category === "decor").sort((a, b) => Number(b === moved) - Number(a === moved))],
  ]) {
    ok(assets.length, "Empty capture stage " + stage);
    await selectTab(label);
    for (const [index, asset] of assets.entries()) {
      const point = await place(asset, asset === moved ? 1 : asset.tx, asset.ty, stage === "desks" && index === 0);
      if (index === 0) {
        mark(stage, point);
        await pause(380);
      }
      await pause(75);
    }
  }
  await selectTool("Select");
  const beforeMove = tile(1, moved.ty);
  await page.mouse.move(beforeMove.x, beforeMove.y, {steps: 7});
  await page.mouse.click(beforeMove.x, beforeMove.y);
  const afterMove = tile(moved.tx, moved.ty);
  await page.mouse.move(afterMove.x, afterMove.y, {steps: 8});
  await page.mouse.click(afterMove.x, afterMove.y);
  await faceAndConfirm(moved);
  mark("midpoint", afterMove);
  await pause(420);

  await selectTool("Rooms");
  for (const [index, room] of [...target.rooms].sort((a, b) => Number(b.area === "entrance") - Number(a.area === "entrance")).entries()) {
    const roomButton = button(new RegExp("^" + room.label + "\\b"));
    if ((await roomButton.getAttribute("aria-pressed")) !== "true") await click(roomButton);
    const point = await stroke(room.tx, room.ty, room.tx + room.w - 1, room.ty + room.h - 1);
    if (index === 0) {
      mark("rooms", point);
      await pause(330);
    }
  }
  await page.getByText("Ready for agents", {exact: true}).waitFor();
  await pause(440);
  await click(button("Assets", page.getByRole("group", {name: "Panel", exact: true})));
  await selectTab("Background");
  await click(button("Bricks"));
  mark("background", await click(button("Ember")));
  await click(button("Slow"));
  await pause(350);

  const built = await page.evaluate(async () => {
    const [{useSandbox}, {officeToDoc}, {asLayout}] = await Promise.all([
      import("/src/sandbox/store.ts"), import("/src/sandbox/resolve.ts"), import("/src/sandbox/format.ts"),
    ]);
    const office = useSandbox.getState().office;
    const check = asLayout(officeToDoc(office));
    return {office, errors: check.errors ?? []};
  });
  const normalizedAssets = (assets) => assets.map(({asset, facing, tx, ty}) => [asset, facing, tx, ty].join(":")).sort();
  const normalizedRooms = (rooms) => rooms.map(({area, tx, ty, w, h}) => [area, tx, ty, w, h].join(":")).sort();
  deepStrictEqual(normalizedAssets(built.office.assets), normalizedAssets(target.assets));
  deepStrictEqual(normalizedRooms(built.office.rooms), normalizedRooms(target.rooms));
  for (const key of ["pattern", "tint", "motion"]) deepStrictEqual(built.office.background[key], target.background[key]);
  deepStrictEqual(built.errors, []);
  mark("live", await click(button("Use as live office").first()));
  await page.getByText("Live office", {exact: true}).waitFor();
  await pause(430);
  await click(button("Home").first());
  await pause(650);
  const active = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_settings"));
  deepStrictEqual(active.layout, "@office:" + name);
  const saved = JSON.parse(await page.evaluate((name) => window.__TAURI_INTERNALS__.invoke("read_office", {name}), name));
  deepStrictEqual(saved.layers.find(({name}) => name === "floor").data, JSON.parse(approved).layers[0].data);

  let seq = 1;
  const cast = [
    ["atlas", "Atlas", "claude_code", "claude-opus-4-6", null, null, "coding"],
    ["nova", "Nova", "codex", "gpt-5.4", null, null, "coding"],
    ["weld", "Weld", "claude_code", "claude-haiku-4-5", "atlas", "build", "coding"],
    ["spark", "Spark", "codex", "gpt-5.4", "nova", "review", "reviewing"],
  ].map(([key, label, harness, model, parentKey, agentType, state], color) => ({
    key, harness, model, state, parentKey, agentType, color, sessionId: "builder-demo-" + (parentKey ?? key),
    agentId: key, depth: parentKey ? 1 : 0, name: label, title: label, workspace: null, evidence: "observed",
    toolName: null, target: null, startedAtMs: 0, updatedAtMs: 0,
  }));
  async function dispatch(agents) {
    const listeners = await page.evaluate(({seq, agents}) => window.builderAgentDelta({seq, agents, removed: []}), {seq: ++seq, agents});
    ok(listeners > 0, "The live app did not register its agent listener");
  }
  const discovered = cast.map((agent) => ({...agent, state: "discovered"}));
  await dispatch(discovered.slice(0, 2));
  mark("agents-enter");
  await pause(550);
  await dispatch(discovered.slice(2));
  await pause(900);
  await dispatch(cast);
  mark("agents-work");
  await pause(3500);
  mark("wide");
  await pause(2000);
  mark("cut");
  await pause(150);
  await cdp.send("Page.stopScreencast");
  deepStrictEqual(errors, [], "Browser errors");
  ok(frames.length > 60, "CDP must capture more than two seconds");

  const start = frames[0].time;
  const count = Math.floor((frames.at(-1).time - start) * fps) + 1;
  const concat = ["ffconcat version 1.0"];
  let sample = 0;
  for (let frame = 0; frame < count; frame++) {
    while (sample + 1 < frames.length && frames[sample + 1].time <= start + frame / fps) sample++;
    concat.push("file '" + frames[sample].file + "'", "option framerate " + fps);
  }
  writeFileSync(join(scratch, "frames.ffconcat"), concat.join("\n") + "\n");
  const anchors = Object.fromEntries(Object.entries(marks).map(([id, {time, ...point}]) => {
    // Select the first 30 fps picture that contains a compositor update after the UI action.
    const updated = frames.find((frame) => frame.time >= time);
    const frame = Math.min(count - 1, Math.ceil(((updated?.time ?? time) - start) * fps));
    return [id, {frame, ...point}];
  }));
  ok(Object.values(anchors).every(({frame}, index, all) => index === 0 || frame > all[index - 1].frame), "Landmarks must progress through the clip");
  mkdirSync(out, {recursive: true});
  const encoded = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-safe", "0", "-i", "frames.ffconcat",
    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    join(out, basename + ".mp4"),
  ], {cwd: scratch, stdio: "inherit"});
  ok(encoded.status === 0, encoded.error?.message ?? "FFmpeg encoding failed");
  writeFileSync(manifest, JSON.stringify({fps, count, anchors}, null, 2) + "\n");
  console.log("Verified approved office and wrote " + count + " frames at " + fps + " fps");
} finally {
  await browser.close();
}
