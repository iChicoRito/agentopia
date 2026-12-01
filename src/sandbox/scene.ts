import "pixi.js/unsafe-eval"; // Pixi builds shader code with new Function otherwise; the CSP forbids eval.
import { Application, Container, Graphics, Sprite, TextureStyle, type FrameObject } from "pixi.js";
import fxJson from "../assets/sprites/effects.json";
import fxUrl from "../assets/sprites/effects.png";
import { Backdrop } from "../office/backdrop";
import type { Background } from "../office/backgrounds";
import { cut, loadImage } from "../office/characters/sprites";
import { fitZoom, zoomAt, zoomStep, type Camera } from "../office/camera";
import { depthOf, LAYER } from "../office/depth";
import { screenToTile, tileToScreen } from "../office/iso";
import { loadTileArt, mapBounds, placeTile, type Art } from "../office/tileArt";
import { assetById, faceOfGid, tileMeta } from "./catalog";
import { assetAt, ghostLayers, hopsAt, insideOffice, landingSpots } from "./grid";
import { cornerJointShift, effectiveWallFacing, jointSpriteOffsets, officeToDoc, wallFaceSide, type JointWall } from "./resolve";
import { roomKind, spotsFor } from "./rooms";
import { takeLanded, takeRemoved } from "./store";
import type { DocObject, Ghost, OfficeDoc, Room, RoomDraft, SandboxOffice } from "./types";

TextureStyle.defaultOptions.scaleMode = "nearest";

const OK = 0x22c55e;
const BAD = 0xef4444;
const CURSOR = 0x94a3b8;
/** Effects and interaction draw every frame; an idle builder only needs the slow rate. */
const FAST_FPS = 60;
const SLOW_FPS = 30;
/** An interaction keeps the full rate this long after it ends. */
const FAST_MS = 300;
/** How far a smoke puff drifts over its life, in art pixels: outward along the floor, and up. */
const PUFF_SPREAD = 4;
const PUFF_RISE = 3;
/** Art pixels above the floor the removal pop is centred at, about the middle of a desk's height. */
const POP_LIFT = 10;
/**
 * Painter's layers for a physical wall piece that shares its tile with furniture: a back-edge piece hides behind the
 * furniture, a front-edge piece covers it. Both sit inside the 10-point depth step, below a seat's front overlay.
 */
const BEHIND_FURNITURE = 0.5;
const OVER_FURNITURE = LAYER.front - 0.5;

/** The paint layer of one drawn object: `front` for the tileset's front layer, else the wall piece's edge side, else furniture. */
function drawLayer(meta: { layer: "ground" | "front" | null } | undefined, side: "back" | "front" | null): number {
  if (meta?.layer === "front") return LAYER.front;
  return side === "back" ? BEHIND_FURNITURE : side === "front" ? OVER_FURNITURE : LAYER.furniture;
}

/** A corner joint shift in world art units becomes a sprite offset in screen px: (x - y, (x + y) / 2). */
const shiftScreen = (s: { x: number; y: number }) => ({ x: s.x - s.y, y: (s.x + s.y) / 2 });
/** The same shift as a painter's-depth nudge: the art uses 16 world units per tile and depth steps 10 per tile. */
const shiftDepth = (s: { x: number; y: number }) => ((s.x + s.y) * 10) / 16;

/**
 * The sandbox's Pixi scene: draws one OfficeDoc at a time and redraws only what changed.
 * React-free, like the live office's Scene, so 60 fps work never touches React state.
 */
export class SandboxScene {
  readonly app = new Application();
  readonly world = new Container();
  /** Floor and back walls, one sprite per cell, unsorted. */
  private readonly ground = new Container();
  /** Mats and rugs: under every placed asset. */
  private readonly groundObjects = new Container();
  /** Room tints, outlines and spot dots: over the floor, under every asset. */
  private readonly roomLayer = new Graphics();
  /** Footprint diamonds: over the floor, under every asset, whatever its depth. */
  private readonly marks = new Graphics();
  private readonly objects = new Container({ sortableChildren: true });
  private readonly ghostRoot = new Container();

  private readonly floorSprites = new Map<number, Sprite>();
  private readonly wallSprites = new Map<number, Sprite>();
  /** The gid each cell sprite currently shows, so an unchanged cell is not touched. */
  private readonly floorGids = new Map<number, number>();
  private readonly wallGids = new Map<number, number>();
  /** Placed furniture, keyed `"${uid}:${part}"` (or `"g:${gid}:${tx}:${ty}:${part}"` for a file without uids). */
  private readonly furniture = new Map<string, Sprite>();
  /** What each furniture sprite currently draws (`gid:tx:ty:w:h`), so a move re-anchors it. */
  private readonly placement = new Map<string, string>();
  /** Resting y of each furniture sprite, so a bounce can offset and restore it. */
  private readonly baseY = new Map<string, number>();

  private tex: Map<number, Art> | null = null;
  private doc: OfficeDoc | null = null;
  private office: SandboxOffice | null = null;
  private size: { w: number; h: number } | null = null;
  private ghost: Ghost | null = null;
  private cursor: { tx: number; ty: number } | null = null;
  /** The eraser is in hand: the hover marks the asset it would take, in red. */
  private erasing = false;
  /** The rooms to draw, the one being dragged out, and whether the Rooms view is open (rooms show only then). */
  private rooms: { list: Room[]; draft: RoomDraft | null; show: boolean } = { list: [], draft: null, show: false };
  /** The asset being moved: its doc parts are hidden until the ghost is confirmed. */
  private hiddenUid: number | null = null;
  private fitted = false;
  /** Hops in flight, by uid → when they started. A map, so two assets landing together both finish. */
  private readonly hops = new Map<number, number>();
  /** Smoke where an asset landed and a pop where one was removed, over the office; each is destroyed after its last frame. */
  private readonly fx = new Container();
  private smoke: FrameObject[] = [];
  /** A greyer smoke, played with the pop where an asset was removed. */
  private darkSmoke: FrameObject[] = [];
  private pop: FrameObject[] = [];
  /** The same burst without the "POP!" text, played with the smoke when an asset lands. */
  private sparks: FrameObject[] = [];
  private readonly puffs: { sprite: Sprite; frames: FrameObject[]; start: number; x: number; y: number; dx: number; rise: number }[] = [];

  /** The pattern around the office (prompt-10), behind the world. */
  private readonly backdrop = new Backdrop();

  cam: Camera = { x: 0, y: 0, zoom: 1 };
  /** Fit on resize until the user moves the view, as the live office does. */
  userMoved = false;
  onZoom: ((zoom: number) => void) | undefined;
  dpr = window.devicePixelRatio || 1;
  private scaleQuery: MediaQueryList | null = null;
  /** The builder may draw (its page is shown, the window is visible); the scene pauses itself while nothing moves. */
  private allowed = false;
  /** Until when an interaction needs the full rate. */
  private fastUntil = 0;

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({ resizeTo: host, antialias: false, roundPixels: true, backgroundAlpha: 0, resolution: this.dpr, autoDensity: true });
    this.app.canvas.style.imageRendering = "pixelated";
    host.appendChild(this.app.canvas);

    // The atlas is shared with the live office (one 16 MB texture instead of two), the effects sheet is not.
    const [tex, fxImg] = await Promise.all([loadTileArt(), loadImage(fxUrl)]);
    this.tex = tex;
    const fx = cut(fxImg, fxJson);
    this.smoke = fx.get("smoke") ?? [];
    this.darkSmoke = fx.get("darkSmoke") ?? [];
    this.pop = fx.get("pop") ?? [];
    this.sparks = fx.get("sparks") ?? [];

    this.objects.addChild(this.ghostRoot);
    this.world.addChild(this.ground, this.roomLayer, this.groundObjects, this.marks, this.objects, this.fx);
    this.app.stage.addChild(this.backdrop.sprite, this.world);
    if (!this.app.renderer) return; // destroyed while the atlas loaded
    this.app.ticker.add(() => this.frame());
    this.app.renderer.on("resize", () => {
      this.sizeBackdrop();
      if (!this.userMoved) this.fit();
      this.wake(); // a resized canvas is blank until it is drawn once
    });
    this.sizeBackdrop();
    this.watchScale();
    if (this.office) this.sync(this.office);
  }

  /** Windows scaling can change while the app runs (another monitor, settings): keep the camera honest. */
  private watchScale(): void {
    // One live query at a time, and the handler is kept so `destroy` can remove it: leaving My Office must not leave
    // a listener (and this whole scene) behind.
    this.scaleQuery?.removeEventListener("change", this.onScaleChange);
    this.scaleQuery = matchMedia(`(resolution: ${this.dpr}dppx)`);
    this.scaleQuery.addEventListener("change", this.onScaleChange, { once: true });
  }

  private readonly onScaleChange = () => {
    if (!this.app.renderer) return; // destroyed
    this.dpr = window.devicePixelRatio || 1;
    this.app.renderer.resolution = this.dpr;
    this.fit();
    this.watchScale();
  };

  /** Redraw what changed. Diff by cell index (floor, walls) and by uid + part index (furniture). */
  sync(office: SandboxOffice): void {
    this.office = office;
    if (!this.tex) return; // still loading; init syncs once ready
    this.drawDoc(officeToDoc(office));
    this.wake(); // an edit (and any landing effect) must be drawn even if the scene had gone idle
  }

  private drawDoc(doc: OfficeDoc): void {
    this.doc = doc;
    if (this.size && (this.size.w !== doc.width || this.size.h !== doc.height)) this.clearAll();
    this.size = { w: doc.width, h: doc.height };
    this.drawGround(doc);
    this.drawFurniture(doc);
    // Only a confirm lands an asset; an open or a size change moves many uids and must not hop or smoke.
    const landed = takeLanded();
    if (landed) {
      if (!landed.moved) this.bounce(landed.uid);
      this.puff(landed.uid);
    }
    for (const r of takeRemoved()) {
      this.smokeAt(r, this.darkSmoke);
      this.burst(r, this.pop);
    }
    if (!this.fitted) {
      this.fitted = true;
      this.fit();
    }
    // Spots follow the furniture: a chair placed in a room becomes a spot at once.
    if (this.rooms.show) this.drawRooms();
    // The eraser's red mark follows what is left on the cell under it.
    if (this.erasing) this.drawMarks();
  }

  private drawGround(doc: OfficeDoc): void {
    const W = doc.width;
    for (let i = 0; i < doc.floor.length; i++) this.cell(this.floorSprites, this.floorGids, i, doc.floor[i], i % W, Math.floor(i / W));
    for (let i = 0; i < doc.walls.length; i++) this.cell(this.wallSprites, this.wallGids, i, doc.walls[i], i % W, Math.floor(i / W));
    for (const [i, s] of this.floorSprites) if (i >= doc.floor.length) this.drop(this.floorSprites, this.floorGids, i, s);
    for (const [i, s] of this.wallSprites) if (i >= doc.walls.length) this.drop(this.wallSprites, this.wallGids, i, s);
  }

  /** One cell sprite: only touched when its gid changed. */
  private cell(map: Map<number, Sprite>, gids: Map<number, number>, i: number, gid: number, tx: number, ty: number): void {
    if (gids.get(i) === gid && map.has(i)) return;
    gids.set(i, gid);
    this.paint(this.cellSprite(map, this.ground, i), gid, tx, ty);
  }

  private cellSprite(map: Map<number, Sprite>, parent: Container, i: number): Sprite {
    let s = map.get(i);
    if (!s) {
      s = new Sprite();
      map.set(i, s);
      parent.addChild(s);
    }
    return s;
  }

  private drop(map: Map<number, Sprite>, gids: Map<number, number>, i: number, s: Sprite): void {
    map.delete(i);
    gids.delete(i);
    s.destroy();
  }

  /** Swap the texture and re-anchor it: each tile crop has its own anchor, so a gid change moves the sprite. */
  private paint(s: Sprite, gid: number, tx: number, ty: number): void {
    const art = gid ? this.tex?.get(gid) : undefined;
    s.visible = art !== undefined;
    if (!art) return;
    s.texture = art.t;
    const p = tileToScreen(tx + 1, ty + 1);
    s.position.set(p.x - art.ax, p.y - art.ay);
  }

  private drawFurniture(doc: OfficeDoc): void {
    const seen = new Set<string>();
    const parts = new Map<string, number>();
    const shifts = jointSpriteOffsets(doc);
    for (const [index, f] of doc.furniture.entries()) {
      const base = f.uid === null ? `g:${f.gid}:${f.tx}:${f.ty}` : `${f.uid}`;
      const i = parts.get(base) ?? 0;
      parts.set(base, i + 1);
      const key = `${base}:${i}`;
      // The asset being moved is drawn as the ghost instead.
      const hidden = this.hiddenUid !== null && f.uid === this.hiddenUid;
      const meta = tileMeta(f.gid);
      const ground = meta?.layer === "ground";
      const shift = shifts[index];
      const s = this.part(key, f, ground ? this.groundObjects : this.objects, f.gid, shiftScreen(shift));
      s.visible = !hidden;
      seen.add(key);
      if (ground) continue;
      const face = faceOfGid(f.gid);
      s.zIndex = depthOf(f, drawLayer(meta, wallFaceSide(face?.asset, face?.facing ?? "sw"))) + shiftDepth(shift);
      // A seat's front part (backrest, sofa arm) is drawn over whoever sits there.
      if (!meta?.front) continue;
      const fk = `${key}:front`;
      const fs = this.part(fk, f, this.objects, meta.front);
      fs.visible = !hidden;
      fs.zIndex = depthOf(f, LAYER.front);
      seen.add(fk);
    }
    for (const [key, s] of this.furniture) {
      if (seen.has(key)) continue;
      s.destroy();
      this.furniture.delete(key);
      this.baseY.delete(key);
    }
  }

  /** One furniture sprite, created on first use, retextured and moved when its part or joint shift changes. */
  private part(key: string, f: DocObject, parent: Container, gid: number, off = { x: 0, y: 0 }): Sprite {
    const art = this.tex!.get(gid)!;
    const at = `${gid}:${f.tx}:${f.ty}:${f.w}:${f.h}:${off.x}:${off.y}`;
    const p = tileToScreen(f.tx + f.w, f.ty + f.h);
    let s = this.furniture.get(key);
    if (!s) {
      s = placeTile(this.tex!, gid, f.tx, f.ty, f.w, f.h);
      s.position.set(p.x - art.ax + off.x, p.y - art.ay + off.y);
      this.furniture.set(key, s);
      this.baseY.set(key, s.y);
      this.placement.set(key, at);
      parent.addChild(s);
      return s;
    }
    if (this.placement.get(key) !== at) {
      s.texture = art.t;
      s.position.set(p.x - art.ax + off.x, p.y - art.ay + off.y);
      this.baseY.set(key, s.y);
      this.placement.set(key, at);
    }
    if (s.parent !== parent) parent.addChild(s);
    return s;
  }

  /** The ghost to draw: the asset's parts at alpha 0.6, plus the footprint diamonds under it. */
  setGhost(ghost: Ghost | null): void {
    const editing = ghost?.editing ?? null;
    const hiddenChanged = editing !== this.hiddenUid;
    this.ghost = ghost;
    this.hiddenUid = editing;
    if (hiddenChanged && this.doc) this.drawFurniture(this.doc);
    this.drawGhost();
    this.drawMarks();
    this.wake();
  }

  /** One faint diamond for the brush / select hover under the pointer; under the eraser, the asset it would take, in red. */
  setCursor(cell: { tx: number; ty: number } | null, erasing = false): void {
    if (cell?.tx === this.cursor?.tx && cell?.ty === this.cursor?.ty && erasing === this.erasing) return;
    this.cursor = cell;
    this.erasing = erasing;
    this.drawMarks();
    this.wake();
  }

  /** The marked rooms, the one being drawn, and whether the Rooms view is open. A room being drawn always shows. */
  setRooms(list: Room[], draft: RoomDraft | null, show: boolean): void {
    this.rooms = { list, draft, show };
    this.drawRooms();
    this.wake();
  }

  /** Each room as a tinted parallelogram with an outline in its colour; a refused draft in red; spots as dots. */
  private drawRooms(): void {
    const g = this.roomLayer;
    g.clear();
    const { list, draft, show } = this.rooms;
    if (show) for (const r of list) if (r.area !== draft?.room.area) this.roomShape(g, r, roomKind(r.area)?.color ?? CURSOR, 0.2);
    if (draft) this.roomShape(g, draft.room, draft.ok ? (roomKind(draft.room.area)?.color ?? CURSOR) : BAD, 0.32);
    if (!show || !this.doc) return;
    for (const p of spotsFor({ ...this.doc, areas: list })) {
      const c = tileToScreen(p.tx + 0.5, p.ty + 0.5);
      g.circle(c.x, c.y, 2.5).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ width: 1, color: roomKind(p.area)?.color ?? CURSOR });
    }
  }

  private roomShape(g: Graphics, r: Room, color: number, alpha: number): void {
    const a = tileToScreen(r.tx, r.ty);
    const b = tileToScreen(r.tx + r.w, r.ty);
    const c = tileToScreen(r.tx + r.w, r.ty + r.h);
    const d = tileToScreen(r.tx, r.ty + r.h);
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]).fill({ color, alpha }).stroke({ width: 1, color, alpha: 0.95 });
  }

  private drawGhost(): void {
    for (const c of this.ghostRoot.removeChildren()) c.destroy();
    const ghost = this.ghost;
    // A half-wall corner previews the facing its neighbouring wall line will give it, so the ghost is what is placed.
    const facing = ghost && this.office ? effectiveWallFacing(ghost.asset, ghost.facing, ghost.tx, ghost.ty, this.office.assets) : ghost?.facing;
    const view = ghost && facing ? assetById(ghost.asset)?.views[facing] : undefined;
    if (!ghost || !view || !this.tex) {
      this.ghostRoot.visible = false;
      return;
    }
    const layers = ghostLayers(view.parts.map((p) => ({ gid: p.gid, dx: p.dx, dy: p.dy, w: p.w, h: p.h })), ghost.tx, ghost.ty, (gid) => tileMeta(gid));
    // The preview shows the same joint shift the placed piece will take, so it lands where it looked.
    const walls: JointWall[] = (this.office?.assets ?? []).map((a) => ({ asset: a.asset, facing: a.facing, tx: a.tx, ty: a.ty }));
    const shift = cornerJointShift({ asset: ghost.asset, facing: facing ?? ghost.facing, tx: ghost.tx, ty: ghost.ty }, walls);
    const off = shiftScreen(shift);
    for (const l of layers) {
      const s = placeTile(this.tex, l.gid, l.tx, l.ty, l.w, l.h);
      s.position.set(s.x + off.x, s.y + off.y);
      this.ghostRoot.addChild(s);
    }
    this.ghostRoot.visible = true;
    this.ghostRoot.alpha = 0.6;
    // The preview takes the same layer the placed piece will: behind the furniture on its tile, or over it.
    const gid = view.parts[0]?.gid ?? 0;
    const face = faceOfGid(gid);
    const layer = drawLayer(tileMeta(gid), wallFaceSide(face?.asset, facing ?? ghost.facing));
    this.ghostRoot.zIndex = depthOf({ tx: ghost.tx, ty: ghost.ty, w: view.w, h: view.h }, layer) + shiftDepth(shift);
  }

  private drawMarks(): void {
    const g = this.marks;
    g.clear();
    if (this.cursor && this.erasing && this.office) {
      // The asset the eraser would take: its whole footprint, or a faint red cell when there is none.
      const there = assetAt(this.office, this.cursor.tx, this.cursor.ty);
      const view = there ? assetById(there.asset)?.views[there.facing] : undefined;
      if (there && view) {
        for (let y = there.ty; y < there.ty + view.h; y++) for (let x = there.tx; x < there.tx + view.w; x++) this.diamond(g, x, y, BAD, 0.35, true);
      } else this.diamond(g, this.cursor.tx, this.cursor.ty, BAD, 0.15, false);
    } else if (this.cursor) this.diamond(g, this.cursor.tx, this.cursor.ty, CURSOR, 0.2, false);
    const ghost = this.ghost;
    if (!ghost) return;
    const color = ghost.check.ok ? OK : BAD;
    for (const [tx, ty] of ghost.check.cells) this.diamond(g, tx, ty, color, 0.35, true);
  }

  /** Style calls come after the shape in Pixi v8: the fill and stroke both apply to the diamond just drawn. */
  private diamond(g: Graphics, tx: number, ty: number, color: number, alpha: number, stroke: boolean): void {
    const p = tileToScreen(tx, ty);
    g.poly([p.x, p.y, p.x + 16, p.y + 8, p.x, p.y + 16, p.x - 16, p.y + 8]).fill({ color, alpha });
    if (stroke) g.stroke({ width: 1, color });
  }

  /** A short hop on the asset that just landed, driven by the ticker. A hop already running finishes first. */
  bounce(uid: number): void {
    this.hops.set(uid, performance.now());
  }

  /** Smoke at the footprint's corners of the asset that just landed, each puff drifting outward, and sparks over it. */
  private puff(uid: number): void {
    const a = this.office?.assets.find((p) => p.uid === uid);
    const view = a ? assetById(a.asset)?.views[a.facing] : undefined;
    if (!a || !view) return;
    const r = { tx: a.tx, ty: a.ty, w: view.w, h: view.h };
    this.smokeAt(r, this.smoke);
    this.burst(r, this.sparks);
  }

  /** A smoke puff (`smoke` or `darkSmoke`) at each of a footprint's corners, each drifting outward. */
  private smokeAt(r: { tx: number; ty: number; w: number; h: number }, frames: FrameObject[]): void {
    if (frames.length === 0) return;
    const now = performance.now();
    for (const spot of landingSpots(r.tx, r.ty, r.w, r.h)) {
      const sprite = new Sprite(frames[0].texture);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(spot.x, spot.y);
      this.fx.addChild(sprite);
      this.puffs.push({ sprite, frames, start: now, x: spot.x, y: spot.y, dx: spot.dx, rise: PUFF_RISE });
    }
  }

  /** A burst (`pop` or `sparks`) over the middle of a footprint, lifted to about where the asset stands. */
  private burst(r: { tx: number; ty: number; w: number; h: number }, frames: FrameObject[]): void {
    if (frames.length === 0) return;
    const c = tileToScreen(r.tx + r.w / 2, r.ty + r.h / 2);
    const sprite = new Sprite(frames[0].texture);
    sprite.anchor.set(0.5);
    const y = c.y - POP_LIFT;
    sprite.position.set(Math.round(c.x), Math.round(y));
    this.fx.addChild(sprite);
    this.puffs.push({ sprite, frames, start: performance.now(), x: Math.round(c.x), y: Math.round(y), dx: 0, rise: 0 });
  }

  private stepPuffs(now: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      const life = p.frames.reduce((sum, f) => sum + f.time, 0);
      const t = now - p.start;
      if (t >= life) {
        p.sprite.destroy();
        this.puffs.splice(i, 1);
        continue;
      }
      let frame = 0;
      for (let end = p.frames[0].time; end <= t; end += p.frames[frame].time) frame++;
      p.sprite.texture = p.frames[frame].texture;
      // Whole art pixels: the puff stays as crisp as the office under it.
      const k = t / life;
      p.sprite.position.set(p.x + Math.round(p.dx * PUFF_SPREAD * k), p.y - Math.round(p.rise * k));
    }
  }

  /** The pattern around the office, its tint and speed; undefined or "none" shows the plain backdrop. */
  setBackground(bg: Background | undefined): void {
    this.backdrop.set(bg);
    this.backdrop.step(performance.now(), this.dpr);
    this.wake();
  }

  /** A sparkle burst where the user pressed the office, in canvas CSS px; only an Agentopia background shows one. */
  burstAt(cssX: number, cssY: number): void {
    this.backdrop.burst(cssX, cssY);
    this.wake();
  }

  private sizeBackdrop(): void {
    this.backdrop.resize(this.app.screen.width, this.app.screen.height);
  }

  private frame(): void {
    const now = performance.now();
    this.backdrop.step(now, this.dpr);
    if (this.puffs.length) this.stepPuffs(now);
    const busy = this.hops.size > 0 || this.puffs.length > 0 || now < this.fastUntil;
    // Nothing moves (and no ambient backdrop): stop until the next edit or pointer move, which wakes the scene.
    if (!busy && !this.backdrop.animating()) {
      this.app.stop();
      return;
    }
    this.app.ticker.maxFPS = busy ? FAST_FPS : SLOW_FPS;
    if (this.hops.size === 0) return;
    // Each hop restores its own base y when it lands, so overlapping hops cannot leave an offset behind.
    const { lift, landed } = hopsAt(this.hops, now);
    for (const [uid, px] of lift) {
      const prefix = `${uid}:`;
      for (const [key, s] of this.furniture) if (key.startsWith(prefix)) s.y = (this.baseY.get(key) ?? 0) - px;
    }
    for (const uid of landed) {
      // Put it back explicitly: the last frame may have been drawn mid-hop.
      const prefix = `${uid}:`;
      for (const [key, s] of this.furniture) if (key.startsWith(prefix)) s.y = this.baseY.get(key) ?? 0;
      this.hops.delete(uid);
    }
  }

  fit(): void {
    if (!this.app.renderer || !this.size) return;
    const b = mapBounds(this.size.w, this.size.h);
    const vw = this.app.canvas.width; // device pixels (renderer.width is CSS pixels)
    const vh = this.app.canvas.height;
    const zoom = fitZoom(b.w, b.h, vw, vh);
    this.cam = { zoom, x: Math.round((vw - b.w * zoom) / 2 - b.x * zoom), y: Math.round((vh - b.h * zoom) / 2 - b.y * zoom) };
    this.userMoved = false;
    this.applyCamera();
  }

  zoomCentre(step: number): void {
    if (!this.app.renderer) return;
    this.cam = zoomStep(this.cam, step, this.app.canvas.width, this.app.canvas.height);
    this.userMoved = true;
    this.applyCamera();
  }

  /** Wheel zoom: `cssX`/`cssY` are the pointer's CSS px inside the host, so the cursor stays on its tile. */
  zoomBy(step: number, cssX: number, cssY: number): void {
    if (!this.app.renderer) return;
    this.cam = zoomAt(this.cam, this.cam.zoom + step, cssX * this.dpr, cssY * this.dpr);
    this.userMoved = true;
    this.applyCamera();
  }

  panBy(cssDx: number, cssDy: number): void {
    if (!this.app.renderer) return;
    this.cam = { ...this.cam, x: Math.round(this.cam.x + cssDx * this.dpr), y: Math.round(this.cam.y + cssDy * this.dpr) };
    this.userMoved = true;
    this.applyCamera();
  }

  /** Camera works in device pixels, so one art pixel is always `zoom` whole device pixels. */
  private applyCamera(): void {
    this.world.scale.set(this.cam.zoom / this.dpr);
    this.world.position.set(this.cam.x / this.dpr, this.cam.y / this.dpr);
    this.onZoom?.(this.cam.zoom);
    this.interacted();
  }

  /** The tile under a pointer at (cssX, cssY), measured in CSS px inside the host; null in the margin. */
  cellAt(cssX: number, cssY: number): { tx: number; ty: number } | null {
    const ax = (cssX * this.dpr - this.cam.x) / this.cam.zoom;
    const ay = (cssY * this.dpr - this.cam.y) / this.cam.zoom;
    const cell = screenToTile(ax, ay);
    // A pointer in the canvas margin is on no cell: the ghost must not park outside with no mark drawn.
    if (!this.size || !insideOffice({ width: this.size.w, height: this.size.h }, cell.tx, cell.ty)) return null;
    return cell;
  }

  /** Device-independent CSS px of a tile's top corner, for PlacementBar. */
  screenOf(tx: number, ty: number): { x: number; y: number } {
    const art = tileToScreen(tx, ty);
    return { x: (this.cam.x + art.x * this.cam.zoom) / this.dpr, y: (this.cam.y + art.y * this.cam.zoom) / this.dpr };
  }

  /** Whether the builder may draw at all: its page is shown and the window is visible. */
  setActive(active: boolean): void {
    if (!this.app.renderer) return;
    this.allowed = active;
    if (active) this.wake();
    else this.app.stop();
  }

  /** Draw now, when the builder is allowed to: an edit, a pointer mark, a camera move, a resize. */
  private wake(): void {
    if (!this.allowed || !this.app.renderer || this.app.ticker.started) return;
    this.app.start();
  }

  /** A user action: full rate for a moment, so the view and its marks stay smooth. */
  private interacted(): void {
    this.fastUntil = performance.now() + FAST_MS;
    this.wake();
  }

  private clearAll(): void {
    for (const s of this.floorSprites.values()) s.destroy();
    for (const s of this.wallSprites.values()) s.destroy();
    for (const s of this.furniture.values()) s.destroy();
    this.floorSprites.clear();
    this.wallSprites.clear();
    this.floorGids.clear();
    this.wallGids.clear();
    this.furniture.clear();
    this.baseY.clear();
    this.placement.clear();
    this.hops.clear();
    for (const p of this.puffs) p.sprite.destroy();
    this.puffs.length = 0;
    this.size = null;
    // A new size is a new office: fit it again, as the first build does.
    this.fitted = false;
  }

  destroy(): void {
    this.scaleQuery?.removeEventListener("change", this.onScaleChange);
    this.scaleQuery = null;
    this.backdrop.destroy();
    if (!this.app.renderer) return;
    // Not `true`: that also releases Pixi's global pools, which the other office's renderer (the live office or My
    // Office, both mounted at once) still draws with; its next frame then fails and its canvas stays blank.
    this.app.destroy({ removeView: true }, { children: true });
  }
}
