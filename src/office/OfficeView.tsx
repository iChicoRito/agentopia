import "pixi.js/unsafe-eval"; // Pixi builds shader code with new Function otherwise; the CSP forbids eval.
import { AnimatedSprite, Application, Container, Sprite, Text, Texture, TextureStyle } from "pixi.js";
import { useEffect, useRef, useState } from "react";
import ramps from "../assets/agent-ramps.json";
import pointerCursor from "../assets/cursors/pointer.png";
import type { AgentView } from "../types/agent";
import { Backdrop } from "./backdrop";
import { stateLabel } from "../ui/labels";
import { bubbleFor, iconFor } from "./bubbles";
import { fitZoom, easeCamera, frameOn, wheelZoom, zoomAt, zoomStep, type Camera } from "./camera";
import { CharacterController, EXIT_MS, needsMascot } from "./characters/controller";
import { characterFor, robotFor } from "./characters/identity";
import { Reservations } from "./characters/reservations";
import { loadSprites, sheetFor, tagFor, type SpriteSet } from "./characters/sprites";
import { depthOf, furnitureDepth, LAYER, mascotDepth, onWallPlane } from "./depth";
import { DOOR_HOLD_MS, doorTiles, someoneAt } from "./doors";
import { spreadPlates } from "./plates";
import { tileToScreen } from "./iso";
import { loadTileArt, mapBounds, placeTile, type Art } from "./tileArt";
import type { Facing, OfficeMap } from "./tiled";
import { ZoomControls } from "./ZoomControls";

TextureStyle.defaultOptions.scaleMode = "nearest";

const PLATE_CROWD = 10; // above this many mascots, plates show from zoom 4
/** Height of seat cushions (chairs, sofas, armchairs); a seated body rests one pixel into it (tools/pixel-art/stage.ts). */
const SEAT_Z = 7;
/** Floating characters (Codex, DeepSeek, Gemini) bob 1 px over this period. */
const HOVER_MS = 1600;
/** Walking and user camera moves draw every frame; idle breathing and ambient backdrops are just as smooth at 30. */
const FAST_FPS = 60;
const SLOW_FPS = 30;
/** A camera action keeps the full rate this long after its last event. */
const FAST_MS = 300;
const AHEAD: Record<Facing, [number, number]> = { ne: [0, -1], sw: [0, 1], nw: [-1, 0], se: [1, 0] };

type Props = { map: OfficeMap; agents: AgentView[]; selectedKey: string | null; focusSeq?: number; onSelect: (key: string) => void; onFps?: (fps: number) => void; active?: boolean };

type Mascot = {
  ctrl: CharacterController;
  view: AgentView;
  root: Container; // ring + body, sorted with the furniture
  ring: Sprite;
  body: AnimatedSprite;
  icon: AnimatedSprite; // indicator or chat bubble, in the top layer
  screen: AnimatedSprite; // its desk's monitor while it sits there
  plate: Text;
  shown: { tag: string; ring: string; icon: string; screen: string; plate: number };
  phase: number; // bob offset, so floating characters do not bob in step
  handoffAt: number | null; // when one of its helpers last appeared
};

/** Everything the Pixi scene needs between frames. Lives outside React state: the ticker mutates it 60 times a second. */
class Scene {
  readonly app = new Application();
  readonly map: OfficeMap;
  readonly res: Reservations;
  readonly world = new Container();
  readonly objects = new Container({ sortableChildren: true });
  /** Indicators and bubbles: above every object, so a bookshelf never hides a "!". */
  readonly icons = new Container();
  readonly overlay = new Container();
  /** The pattern a saved My Office office keeps around it (ADR-0018), behind the world; hidden for the other maps. */
  private readonly backdrop = new Backdrop();
  readonly mascots = new Map<string, Mascot>();
  private readonly liveHelpers = new Map<string, number>();
  private readonly desks = new Map<string, { x: number; y: number; z: number; axis: "x" | "y" } | null>();
  /** Doors: each shows its open tile while someone is on its tiles, and for DOOR_HOLD_MS after. */
  private readonly doors: { sprite: Sprite; x: number; y: number; shut: Art; open: Art; tiles: [number, number][]; until: number; shown: boolean }[] = [];
  sprites!: SpriteSet;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  userMoved = false;
  selected: string | null = null;
  /** A newly selected agent got its own follow point (to zoom in on); it clears once the camera has arrived. */
  follow: { key: string } | null = null;
  onSelect: (key: string) => void = () => {};
  onFps: ((fps: number) => void) | undefined;
  onZoom: ((zoom: number) => void) | undefined;
  private fpsAt = 0;
  private scaleQuery: MediaQueryList | null = null;
  /** The office may draw (its page is shown, the window is visible); the scene still pauses itself when nothing moves. */
  private allowed = false;
  /** Until when a user camera action needs the full rate. */
  private fastUntil = 0;
  /** The window has focus: the only time a walk (and the camera following it) needs every frame. */
  private focused = true;
  dpr = window.devicePixelRatio || 1;

  /** `map`: the built-in office or a checked custom layout (always drawn with the built-in tileset). */
  constructor(map: OfficeMap) {
    this.map = map;
    this.res = new Reservations(map);
  }

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({ resizeTo: host, antialias: false, roundPixels: true, backgroundAlpha: 0, resolution: this.dpr, autoDensity: true });
    this.app.canvas.style.imageRendering = "pixelated";
    host.appendChild(this.app.canvas);
    this.sprites = await loadSprites();
    await this.buildMap();
    this.world.addChild(this.objects, this.icons);
    this.app.stage.addChild(this.backdrop.sprite, this.world, this.overlay);
    this.backdrop.set(this.map.background);
    this.backdrop.resize(this.app.screen.width, this.app.screen.height);
    this.fit();
    this.app.ticker.add((t) => this.frame(t.deltaMS));
    this.app.renderer.on("resize", () => {
      this.backdrop.resize(this.app.screen.width, this.app.screen.height);
      if (!this.userMoved) this.fit();
      this.wake(); // a resized canvas is blank until it is drawn once
    });
    this.watchScale();
  }

  /** Whether the office may draw at all: its page is shown and the window is visible. */
  setActive(active: boolean): void {
    this.allowed = active;
    if (active) this.wake();
    else this.app.stop();
  }

  /** Draw now, when the office is allowed to: a new agent, a camera move, a resize. */
  private wake(): void {
    if (!this.allowed || !this.app.renderer || this.app.ticker.started) return;
    this.app.start();
  }

  /** A user camera action: full rate for a moment, so panning and zooming stay smooth. */
  private interacted(): void {
    this.fastUntil = performance.now() + FAST_MS;
    this.wake();
  }

  /** Whether the window has focus: in the background the office animates at the slow rate and costs half as much. */
  setFocused(focused: boolean): void {
    this.focused = focused;
    this.wake();
  }

  /** Windows scaling can change while the app runs (other monitor, settings): keep art pixels whole device pixels. */
  private watchScale(): void {
    // One live query at a time, and the handler is kept so `destroy` can remove it: a re-mounted office must not
    // leave a listener (and this whole scene) behind.
    this.scaleQuery?.removeEventListener("change", this.onScaleChange);
    this.scaleQuery = matchMedia(`(resolution: ${this.dpr}dppx)`);
    this.scaleQuery.addEventListener("change", this.onScaleChange, { once: true });
  }

  private readonly onScaleChange = () => {
    if (!this.app.renderer) return; // destroyed
    this.dpr = window.devicePixelRatio || 1;
    this.app.renderer.resolution = this.dpr;
    for (const m of this.mascots.values()) m.plate.resolution = this.dpr;
    this.fit();
    this.watchScale();
  };

  private async buildMap(): Promise<void> {
    const tex = await loadTileArt();
    const byName = new Map([...this.map.tiles.entries()].map(([gid, t]) => [t.name, gid]));
    const place = placeTile.bind(null, tex);
    const ground = new Container();
    const { width: W } = this.map;
    for (const layer of [this.map.floor, this.map.walls]) layer.forEach((gid, i) => gid && ground.addChild(place(gid, i % W, Math.floor(i / W), 1, 1)));
    this.world.addChild(ground);
    for (const f of this.map.furniture) {
      const info = this.map.tiles.get(f.gid)!;
      const s = place(f.gid, f.tx, f.ty, f.w, f.h);
      if (info.layer === "ground") {
        ground.addChild(s); // rugs and mats: under every agent
        continue;
      }
      s.zIndex = info.layer === "front" ? depthOf(f, LAYER.front) : furnitureDepth(f, onWallPlane(f, this.map));
      this.objects.addChild(s);
      // A door starts shut and swaps to its open tile while someone goes through (`swingDoors`).
      const open = info.open ? byName.get(info.open) : undefined;
      if (open && info.door) {
        const corner = tileToScreen(f.tx + f.w, f.ty + f.h);
        this.doors.push({ sprite: s, x: corner.x, y: corner.y, shut: tex.get(f.gid)!, open: tex.get(open)!, tiles: doorTiles(f.tx, f.ty, info.door), until: 0, shown: false });
      }
      // A seat's front part (backrest or sofa arm on the viewer's side) is drawn over whoever sits there.
      const front = info.front ? byName.get(info.front) : undefined;
      if (front) {
        const fs = place(front, f.tx, f.ty, f.w, f.h);
        fs.zIndex = depthOf(f, LAYER.front);
        this.objects.addChild(fs);
      }
    }
  }

  /** Map size in art pixels (with room for walls above). */
  private bounds() {
    const { width: W, height: H } = this.map;
    return mapBounds(W, H);
  }

  fit(): void {
    const b = this.bounds();
    const vw = this.app.canvas.width; // device pixels (renderer.width is CSS pixels)
    const vh = this.app.canvas.height;
    const zoom = fitZoom(b.w, b.h, vw, vh);
    this.cam = { zoom, x: Math.round((vw - b.w * zoom) / 2 - b.x * zoom), y: Math.round((vh - b.h * zoom) / 2 - b.y * zoom) };
    this.userMoved = false;
    this.follow = null;
    this.applyCamera();
    this.interacted();
  }

  /** Selects an agent and follows it: the camera centres it at 2x or closer, then keeps it centred as it walks. */
  select(key: string | null): void {
    this.selected = key;
    this.follow = key ? { key } : null;
    this.userMoved = key !== null;
    this.interacted();
    const m = key ? this.mascots.get(key) : undefined;
    if (!m) return; // its mascot appears on the next sync; the follow starts then
    this.cam = this.frameMascot(m, Math.max(2, this.cam.zoom));
    this.applyCamera();
  }

  /** The camera that puts a mascot in the middle of the view at this zoom. */
  private frameMascot(m: Mascot, zoom: number): Camera {
    const p = tileToScreen(m.ctrl.x, m.ctrl.y);
    return frameOn({ x: 0, y: 0, zoom }, p.x, p.y, this.app.canvas.width, this.app.canvas.height);
  }

  /** Moves the camera toward the followed agent every frame; a walk is tracked smoothly, not one screen pixel per art pixel. */
  private followTick(dtMs: number): void {
    const m = this.follow ? this.mascots.get(this.follow.key) : undefined;
    if (!m) return;
    const next = easeCamera(this.cam, this.frameMascot(m, this.cam.zoom), dtMs);
    if (next.x === this.cam.x && next.y === this.cam.y && next.zoom === this.cam.zoom) return;
    this.cam = next;
    this.applyCamera();
  }

  /** Camera works in device pixels, so one art pixel is always `zoom` whole device pixels. */
  applyCamera(): void {
    this.world.scale.set(this.cam.zoom / this.dpr);
    this.world.position.set(this.cam.x / this.dpr, this.cam.y / this.dpr);
    this.onZoom?.(this.cam.zoom);
  }

  zoomBy(step: number, cssX: number, cssY: number): void {
    // While following, zoom around the followed agent (the view centre); a cursor-anchored zoom would drag it off.
    this.cam = this.follow ? zoomStep(this.cam, step, this.app.canvas.width, this.app.canvas.height) : zoomAt(this.cam, this.cam.zoom + step, cssX * this.dpr, cssY * this.dpr);
    this.userMoved = true;
    this.applyCamera();
    this.interacted();
  }

  /** A sparkle burst in an Agentopia background at the pointer, in CSS px inside the canvas; nothing otherwise. */
  burstAt(cssX: number, cssY: number): void {
    this.backdrop.burst(cssX, cssY);
  }

  /** Zoom buttons and keys: around the centre of the view. */
  zoomCentre(step: number): void {
    this.cam = zoomStep(this.cam, step, this.app.canvas.width, this.app.canvas.height);
    this.userMoved = true;
    this.applyCamera();
    this.interacted();
  }

  /** Dragging takes the camera away from the agent: following stops until it is selected again. */
  panBy(cssDx: number, cssDy: number): void {
    this.follow = null;
    this.cam = { ...this.cam, x: Math.round(this.cam.x + cssDx * this.dpr), y: Math.round(this.cam.y + cssDy * this.dpr) };
    this.userMoved = true;
    this.applyCamera();
    this.interacted();
  }

  sync(agents: AgentView[]): void {
    const now = performance.now();
    const live = new Set<string>();
    this.liveHelpers.clear();
    for (const view of agents) {
      live.add(view.key);
      if (view.parentKey && view.state !== "disconnected") this.liveHelpers.set(view.parentKey, (this.liveHelpers.get(view.parentKey) ?? 0) + 1);
      let m = this.mascots.get(view.key);
      if (!m) {
        if (!needsMascot(view)) continue; // already gone: the backend keeps it 30 s, the office does not replay its exit
        m = this.add(view);
        // A new helper: its parent hands the work over (chat bubble).
        const parent = view.parentKey ? this.mascots.get(view.parentKey) : undefined;
        if (parent) parent.handoffAt = now;
      }
      m.view = view;
      m.ctrl.setView(view, now);
    }
    for (const [key, m] of this.mascots) if (!live.has(key)) m.ctrl.leave(now);
    // New agents (and one that just left, to play its exit) need frames even if the office was idle-stopped.
    this.wake();
  }

  private add(view: AgentView): Mascot {
    const ctrl = new CharacterController(view.key, this.map, this.res);
    const root = new Container();
    const ring = new Sprite();
    // Advance these on the office ticker so hiding this office also pauses its sprites.
    const body = new AnimatedSprite({ textures: [Texture.EMPTY], autoUpdate: false });
    const icon = new AnimatedSprite({ textures: [Texture.EMPTY], autoUpdate: false });
    const screen = new AnimatedSprite({ textures: [Texture.EMPTY], autoUpdate: false });
    const claude = this.sprites.claude[0];
    ring.anchor.set(claude.pivot.x / claude.frame.w, claude.pivot.y / claude.frame.h);
    icon.anchor.set(0.5, 1);
    screen.visible = false;
    body.eventMode = "static";
    body.cursor = `url(${pointerCursor}) 7 0, pointer`;
    body.on("pointertap", () => this.onSelect(view.key));
    root.addChild(ring, body);
    this.objects.addChild(root, screen);
    this.icons.addChild(icon);
    const plate = new Text({ text: "", style: { fontFamily: "ui-sans-serif, system-ui, sans-serif", fontSize: 11, fill: 0xe5e7eb, align: "center", stroke: { color: 0x11162a, width: 3 } }, resolution: this.dpr });
    plate.anchor.set(0.5, 1);
    this.overlay.addChild(plate);
    const m: Mascot = { ctrl, view, root, ring, body, icon, screen, plate, shown: { tag: "", ring: "", icon: "", screen: "", plate: -1 }, phase: Math.random() * HOVER_MS, handoffAt: null };
    this.mascots.set(view.key, m);
    return m;
  }

  private play(s: AnimatedSprite, frames: { texture: Texture; time: number }[] | undefined, loop = true): void {
    if (!frames?.length) {
      s.visible = false;
      return;
    }
    s.visible = true;
    s.textures = frames;
    s.loop = loop;
    s.gotoAndPlay(0);
  }

  private frame(dtMs: number): void {
    const now = performance.now();
    this.backdrop.step(now, this.dpr);
    if (this.onFps && now - this.fpsAt > 1000) {
      this.fpsAt = now;
      this.onFps(this.app.ticker.FPS);
    }
    for (const [key, m] of this.mascots) {
      m.ctrl.update(dtMs, now);
      if (!m.ctrl.gone) continue;
      this.res.forget(key);
      m.root.destroy({ children: true });
      m.icon.destroy();
      m.screen.destroy();
      m.plate.destroy();
      this.mascots.delete(key);
    }
    this.swingDoors(now);
    // The camera moves before anything is drawn, so a followed agent's name tag does not lag a frame behind its body.
    this.followTick(dtMs);
    for (const m of this.mascots.values()) {
      this.draw(m, now);
      m.body.update(this.app.ticker);
      if (m.icon.visible) m.icon.update(this.app.ticker);
      if (m.screen.visible) m.screen.update(this.app.ticker);
    }
    // Neighbours' name tags would overlap (a sofa, a row of desks): nudge them apart.
    const plates = [...this.mascots.values()].map((m) => m.plate).filter((t) => t.visible);
    spreadPlates(plates.map((t) => ({ x: t.x, y: t.y, w: t.width, h: t.height }))).forEach((y, i) => (plates[i].y = y));
    // Nothing moves: an empty office with a still background stops drawing until something changes (`wake`). A door
    // someone just went through is still open for a moment, so it keeps drawing until it has shut.
    if (this.mascots.size === 0 && !this.backdrop.animating() && !this.doors.some((d) => d.shown)) {
      this.app.stop();
      return;
    }
    // A walk in the focused window, or a recent camera action, needs every frame; seated breathing, a backgrounded
    // office and ambient backdrops are just as smooth at the slow rate, for half the CPU and GPU.
    let fast = now < this.fastUntil;
    if (!fast && this.focused) for (const m of this.mascots.values()) if (m.ctrl.moving) { fast = true; break; }
    this.app.ticker.maxFPS = fast ? FAST_FPS : SLOW_FPS;
  }

  /** Opens every door someone is going through, and shuts it again a moment after they have passed. */
  private swingDoors(now: number): void {
    if (!this.doors.length) return;
    const at = [...this.mascots.values()].map((m) => m.ctrl);
    for (const d of this.doors) {
      if (someoneAt(d.tiles, at)) d.until = now + DOOR_HOLD_MS;
      const open = now < d.until;
      if (open === d.shown) continue;
      d.shown = open;
      const art = open ? d.open : d.shut;
      d.sprite.texture = art.t;
      d.sprite.position.set(d.x - art.ax, d.y - art.ay);
    }
  }

  /** Where the monitor of the desk in front of a seat shows its screen, or null when the seat faces no workstation. */
  private deskFor(tx: number, ty: number, dir: Facing): { x: number; y: number; z: number; axis: "x" | "y" } | null {
    const key = `${tx},${ty},${dir}`;
    if (!this.desks.has(key)) {
      const [ax, ay] = [tx + AHEAD[dir][0], ty + AHEAD[dir][1]];
      const desk = this.map.furniture.find((f) => this.map.tiles.get(f.gid)?.screens && ax >= f.tx && ay >= f.ty && ax < f.tx + f.w && ay < f.ty + f.h);
      const screens = desk && this.map.tiles.get(desk.gid)!.screens!;
      if (!desk || !screens) this.desks.set(key, null);
      else {
        const i = Math.min(screens.length - 1, desk.w >= desk.h ? ax - desk.tx : ay - desk.ty);
        const corner = tileToScreen(desk.tx + desk.w, desk.ty + desk.h);
        // A desk longer along y has its monitors facing +x: its screen frame is the mirrored one.
        const axis: "x" | "y" = desk.h > desk.w ? "x" : "y";
        this.desks.set(key, { x: corner.x + screens[i][0], y: corner.y + screens[i][1], z: depthOf(desk, LAYER.screen), axis });
      }
    }
    return this.desks.get(key)!;
  }

  private draw(m: Mascot, now: number): void {
    const { ctrl, view } = m;
    // Sub-agents are robots picked by their task, whatever model runs them; lead agents keep their model's character.
    const character = view.parentKey ? robotFor(view.agentType, view.title) : characterFor(view.model, view.harness);
    const sheet = sheetFor(this.sprites, character, view.color);
    const p = tileToScreen(ctrl.x, ctrl.y);
    m.root.position.set(Math.round(p.x), Math.round(p.y));
    // Seated or walking, sort by the character's own point, like the approved art preview. The
    // seat's front overlay is a separate higher layer and still covers the seated body.
    m.root.zIndex = mascotDepth({ x: ctrl.x, y: ctrl.y });
    // Seated: the body rests on the cushion. Floating characters bob one pixel while they are not seated.
    const lift = ctrl.seated ? SEAT_Z - sheet.legRows : 0;
    const bob = !ctrl.seated && sheet.hover ? Math.round(Math.sin(((now + m.phase) / HOVER_MS) * Math.PI * 2)) : 0;
    const { tag, flip } = tagFor(character, ctrl.anim, ctrl.dir);
    const tagKey = `${character}:${view.color}:${tag}`;
    if (m.shown.tag !== tagKey) {
      m.shown.tag = tagKey;
      m.body.anchor.set(sheet.pivot.x / sheet.frame.w, sheet.pivot.y / sheet.frame.h);
      this.play(m.body, sheet.anims.get(tag), ctrl.anim !== "spawn");
    }
    m.body.scale.x = flip ? -1 : 1;
    m.body.y = -lift - bob;
    // The floor ring carries the agent's own colour (from the colour copies of the Claude sheet), under every character.
    const ringTag = `ring_${view.parentKey ? "sub" : "parent"}${ctrl.inferred ? "_dotted" : ""}`;
    if (m.shown.ring !== ringTag + view.color) {
      m.shown.ring = ringTag + view.color;
      m.ring.texture = this.sprites.claude[view.color % this.sprites.claude.length].anims.get(ringTag)?.[0].texture ?? Texture.EMPTY;
    }
    m.ring.y = -lift;
    m.ring.alpha = this.selected === view.key ? 1 : 0.75;
    // Leaving: a stepped fade at the door.
    const fade = ctrl.exitStartedAt === null ? 1 : 1 - Math.min(3, Math.floor(((now - ctrl.exitStartedAt) / EXIT_MS) * 4)) / 3;
    m.root.alpha = fade;
    // Its desk's monitor shows what it is doing while it sits there.
    const desk = ctrl.seated ? this.deskFor(Math.floor(ctrl.x), Math.floor(ctrl.y), ctrl.dir) : null;
    if (!desk) {
      m.screen.visible = false;
      m.shown.screen = "";
    } else {
      // A monitor facing +x (a tall desk) uses the mirrored frame: `screen_x_<kind>`.
      const screenTag = desk.axis === "x" ? `screen_x_${ctrl.screen}` : `screen_${ctrl.screen}`;
      if (m.shown.screen !== screenTag) {
        m.shown.screen = screenTag;
        this.play(m.screen, this.sprites.screens.get(screenTag));
      }
      m.screen.position.set(desk.x, desk.y);
      m.screen.zIndex = desk.z;
    }
    // Above the head: the state's indicator after arrival, or a chat bubble (also while walking).
    const bubble = bubbleFor({ state: ctrl.shownState, helper: view.parentKey !== null, liveHelpers: this.liveHelpers.get(view.key) ?? 0, handoffAt: m.handoffAt, now });
    const icon = ctrl.anim.startsWith("walk_") || ctrl.anim === "exit" ? (bubble ? `bubble_${bubble}` : "") : iconFor(ctrl.anim, bubble, ctrl.inferred);
    if (m.shown.icon !== icon) {
      m.shown.icon = icon;
      this.play(m.icon, icon ? this.sprites.indicators.get(icon) : undefined, !icon.startsWith("bubble_"));
    }
    const head = sheet.top + lift + bob; // px above the feet
    m.icon.position.set(m.root.x, m.root.y - head - 1);
    m.icon.alpha = fade;
    // Name tag in screen space (crisp text at any zoom), in the agent's colour, just above the head or its icon.
    const z = this.cam.zoom / this.dpr;
    // At a desk the monitor is above and to the right of the head: the tag moves left so the screen stays visible.
    const aside = desk ? -Math.round(m.plate.width / 2) : 0;
    m.plate.position.set(this.world.x + m.root.x * z + aside, this.world.y + (m.root.y - head - (icon ? 15 : 2)) * z);
    if (m.shown.plate !== view.color) {
      m.shown.plate = view.color;
      m.plate.style.fill = ramps[view.color % ramps.length][0];
    }
    const name = view.name.length > 28 ? view.name.slice(0, 27) + "…" : view.name;
    const text = `${name}${ctrl.inferred ? " ?" : ""}${this.selected === view.key ? `\n${stateLabel(view.state)}` : ""}`;
    if (m.plate.text !== text) m.plate.text = text;
    m.plate.alpha = fade < 1 ? 0.5 : 1;
    // Plates would cover the mascots at 1x or in a crowd: then only the selected one shows (zoom in for all).
    const roomy = this.cam.zoom >= 4 || (this.cam.zoom >= 2 && this.mascots.size <= PLATE_CROWD);
    m.plate.visible = roomy || this.selected === view.key;
  }

  destroy(): void {
    this.scaleQuery?.removeEventListener("change", this.onScaleChange);
    this.scaleQuery = null;
    this.backdrop.destroy();
    if (!this.app.renderer) return; // a failed start: there is no renderer to destroy
    // Not `true`: that also releases Pixi's global pools, which the other office's renderer (the live office or My
    // Office, both mounted at once) still draws with; its next frame then fails and its canvas stays blank.
    this.app.destroy({ removeView: true }, { children: true });
  }
}

/** The isometric office: one character per live agent, walking to the department of its state. Reads only AgentView. */
/** The map is read once when the view mounts: give a new layout a new `key`. */
export function OfficeView({ map, agents, selectedKey, focusSeq = 0, onSelect, onFps, active = true }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef({ agents, selectedKey, onSelect, onFps, active });
  latest.current = { agents, selectedKey, onSelect, onFps, active };
  const [zoom, setZoom] = useState(1);
  const wheel = useRef(0); // touchpads send many small deltas; add them up to whole steps

  useEffect(() => {
    const el = host.current!;
    const s = new Scene(map);
    let ready = false;
    let disposed = false;
    s.onZoom = setZoom;
    // Wheel zooms around the cursor. A native listener, not React's passive onWheel: the page must not scroll too.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!ready) return;
      const r = el.getBoundingClientRect();
      const z = wheelZoom(wheel.current, e.deltaY);
      wheel.current = z.acc;
      if (z.steps) s.zoomBy(z.steps, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    s.init(el)
      .then(() => {
        if (disposed) return s.destroy();
        ready = true;
        scene.current = s;
        s.onSelect = (k) => latest.current.onSelect(k);
        if (latest.current.onFps) s.onFps = (f) => latest.current.onFps?.(f);
        s.sync(latest.current.agents);
        s.select(latest.current.selectedKey);
        s.setFocused(document.hasFocus());
        // Pixi starts its ticker on init; an office that starts inactive (window hidden, another screen) must not draw
        s.setActive(latest.current.active && !document.hidden);
      })
      .catch((err) => {
        console.error("office view failed to start", err);
        // A start that never finished still holds a WebGL context and its canvas: free them.
        s.destroy();
      });
    // Pause rendering while the window is hidden.
    const onVisibility = () => ready && s.setActive(latest.current.active && !document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    // Pixi resizeTo follows window resizes only; panels opening or closing change the host too.
    const resize = new ResizeObserver(() => ready && el.clientWidth > 0 && s.app.resize());
    resize.observe(el);
    return () => {
      el.removeEventListener("wheel", onWheel);
      resize.disconnect();
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      scene.current = null;
      if (ready) s.destroy();
    };
  }, []);

  useEffect(() => {
    scene.current?.sync(agents);
  }, [agents]);

  useEffect(() => {
    if (scene.current) scene.current.select(selectedKey);
    // focusSeq: a second click on the same agent re-frames the camera after a manual pan.
  }, [selectedKey, focusSeq]);

  // Hidden behind another view: stay mounted (no texture reload, no re-entry walk) but stop rendering.
  useEffect(() => {
    scene.current?.setActive(active && !document.hidden);
  }, [active]);

  // The window's focus decides whether a walk needs every frame; in the background the office animates at the slow rate.
  useEffect(() => {
    const onFocus = () => scene.current?.setFocused(true);
    const onBlur = () => scene.current?.setFocused(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Wheel zooms around the cursor (mount effect); drag pans; double-click fits the whole office; + − 0 and the buttons zoom around the centre.
  const drag = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      className="relative h-full w-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      tabIndex={0}
      role="group"
      aria-label="Office (keys: + zoom in, − zoom out, 0 fit)"
      onKeyDown={(e) => {
        const s = scene.current;
        if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "+" || e.key === "=") s.zoomCentre(1);
        else if (e.key === "-" || e.key === "_") s.zoomCentre(-1);
        else if (e.key === "0") s.fit();
        else return;
        e.preventDefault();
      }}
    >
      <div
        ref={host}
        className="absolute inset-0 overflow-hidden bg-office-backdrop"
        aria-label="Office view"
        role="img"
        onPointerDown={(e) => {
          e.currentTarget.parentElement?.focus({ preventScroll: true });
          const rect = e.currentTarget.getBoundingClientRect();
          scene.current?.burstAt(e.clientX - rect.left, e.clientY - rect.top);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          scene.current?.panBy(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
        onDoubleClick={() => scene.current?.fit()}
      />
      <ZoomControls zoom={zoom} onIn={() => scene.current?.zoomCentre(1)} onOut={() => scene.current?.zoomCentre(-1)} onFit={() => scene.current?.fit()} />
    </div>
  );
}
