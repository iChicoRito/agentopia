import "pixi.js/unsafe-eval"; // Pixi builds shader code with new Function otherwise; the CSP forbids eval.
import { Application, Container, Graphics, Sprite, Texture, TextureStyle } from "pixi.js";
import tilesUrl from "../assets/office/tiles.png";
import tsjRaw from "../assets/office/tiles.tsj?raw";
import { fitZoom, zoomAt, zoomStep, type Camera } from "../office/camera";
import { depthOf, LAYER } from "../office/depth";
import { screenToTile, tileToScreen } from "../office/iso";
import { mapBounds, placeTile, sliceTiles, type Art, type Tsj } from "../office/tileArt";
import { assetById } from "./catalog";
import { ghostLayers, hopsAt, insideOffice } from "./grid";
import { officeToDoc } from "./resolve";
import { takePlacedUid } from "./store";
import type { DocObject, Ghost, OfficeDoc, SandboxOffice } from "./types";

TextureStyle.defaultOptions.scaleMode = "nearest";

const OK = 0x22c55e;
const BAD = 0xef4444;
const CURSOR = 0x94a3b8;

type TileMeta = { layer: "ground" | "front" | null; front: number | null };

/** Per-tile facts the doc does not carry: whether it draws under objects, and its seat's front overlay. */
const META = new Map<number, TileMeta>();
{
  const tsj = JSON.parse(tsjRaw) as Tsj;
  const props = (t: Tsj["tiles"][number]) => Object.fromEntries(t.properties.map((p) => [p.name, p.value]));
  const byName = new Map<string, number>();
  for (const t of tsj.tiles) byName.set(String(props(t).name), t.id + 1);
  for (const t of tsj.tiles) {
    const p = props(t);
    const front = typeof p.front === "string" ? (byName.get(p.front) ?? null) : null;
    META.set(t.id + 1, { layer: p.layer === "ground" || p.layer === "front" ? p.layer : null, front });
  }
}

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
  /** The asset being moved: its doc parts are hidden until the ghost is confirmed. */
  private hiddenUid: number | null = null;
  private fitted = false;
  /** Hops in flight, by uid → when they started. A map, so two assets landing together both finish. */
  private readonly hops = new Map<number, number>();

  cam: Camera = { x: 0, y: 0, zoom: 1 };
  /** Fit on resize until the user moves the view, as the live office does. */
  userMoved = false;
  onZoom: ((zoom: number) => void) | undefined;
  dpr = window.devicePixelRatio || 1;

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({ resizeTo: host, antialias: false, roundPixels: true, backgroundAlpha: 0, resolution: this.dpr, autoDensity: true });
    this.app.canvas.style.imageRendering = "pixelated";
    host.appendChild(this.app.canvas);

    const img = new Image();
    img.src = tilesUrl;
    await img.decode();
    this.tex = sliceTiles(JSON.parse(tsjRaw) as Tsj, Texture.from(img));

    this.objects.addChild(this.ghostRoot);
    this.world.addChild(this.ground, this.groundObjects, this.marks, this.objects);
    this.app.stage.addChild(this.world);
    if (!this.app.renderer) return; // destroyed while the atlas loaded
    this.app.ticker.add(() => this.frame());
    this.app.renderer.on("resize", () => !this.userMoved && this.fit());
    this.watchScale();
    if (this.office) this.sync(this.office);
  }

  /** Windows scaling can change while the app runs (another monitor, settings): keep the camera honest. */
  private watchScale(): void {
    const mq = matchMedia(`(resolution: ${this.dpr}dppx)`);
    mq.addEventListener(
      "change",
      () => {
        if (!this.app.renderer) return; // destroyed
        this.dpr = window.devicePixelRatio || 1;
        this.app.renderer.resolution = this.dpr;
        this.fit();
        this.watchScale();
      },
      { once: true },
    );
  }

  /** Redraw what changed. Diff by cell index (floor, walls) and by uid + part index (furniture). */
  sync(office: SandboxOffice): void {
    this.office = office;
    if (!this.tex) return; // still loading; init syncs once ready
    this.drawDoc(officeToDoc(office));
  }

  private drawDoc(doc: OfficeDoc): void {
    this.doc = doc;
    if (this.size && (this.size.w !== doc.width || this.size.h !== doc.height)) this.clearAll();
    this.size = { w: doc.width, h: doc.height };
    this.drawGround(doc);
    this.drawFurniture(doc);
    // Only a confirm asks the scene to hop; an open or a size change moves many uids and must not hop.
    const placed = takePlacedUid();
    if (placed !== null) this.bounce(placed);
    if (!this.fitted) {
      this.fitted = true;
      this.fit();
    }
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
    for (const f of doc.furniture) {
      const base = f.uid === null ? `g:${f.gid}:${f.tx}:${f.ty}` : `${f.uid}`;
      const i = parts.get(base) ?? 0;
      parts.set(base, i + 1);
      const key = `${base}:${i}`;
      // The asset being moved is drawn as the ghost instead.
      const hidden = this.hiddenUid !== null && f.uid === this.hiddenUid;
      const meta = META.get(f.gid);
      const ground = meta?.layer === "ground";
      const s = this.part(key, f, ground ? this.groundObjects : this.objects, f.gid);
      s.visible = !hidden;
      seen.add(key);
      if (ground) continue;
      s.zIndex = depthOf(f, meta?.layer === "front" ? LAYER.front : LAYER.furniture);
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

  /** One furniture sprite, created on first use, retextured and moved when its part changes. */
  private part(key: string, f: DocObject, parent: Container, gid: number): Sprite {
    const art = this.tex!.get(gid)!;
    const at = `${gid}:${f.tx}:${f.ty}:${f.w}:${f.h}`;
    let s = this.furniture.get(key);
    if (!s) {
      s = placeTile(this.tex!, gid, f.tx, f.ty, f.w, f.h);
      this.furniture.set(key, s);
      this.baseY.set(key, s.y);
      this.placement.set(key, at);
      parent.addChild(s);
      return s;
    }
    if (this.placement.get(key) !== at) {
      const p = tileToScreen(f.tx + f.w, f.ty + f.h);
      s.texture = art.t;
      s.position.set(p.x - art.ax, p.y - art.ay);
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
  }

  /** One faint diamond for the brush / select hover under the pointer. */
  setCursor(cell: { tx: number; ty: number } | null): void {
    this.cursor = cell;
    this.drawMarks();
  }

  private drawGhost(): void {
    for (const c of this.ghostRoot.removeChildren()) c.destroy();
    const ghost = this.ghost;
    const view = ghost ? assetById(ghost.asset)?.views[ghost.facing] : undefined;
    if (!ghost || !view || !this.tex) {
      this.ghostRoot.visible = false;
      return;
    }
    const layers = ghostLayers(view.parts.map((p) => ({ gid: p.gid, dx: p.dx, dy: p.dy, w: p.w, h: p.h })), ghost.tx, ghost.ty, (gid) => META.get(gid));
    for (const l of layers) this.ghostRoot.addChild(placeTile(this.tex, l.gid, l.tx, l.ty, l.w, l.h));
    this.ghostRoot.visible = true;
    this.ghostRoot.alpha = 0.6;
    this.ghostRoot.zIndex = depthOf({ tx: ghost.tx, ty: ghost.ty, w: view.w, h: view.h }, LAYER.furniture);
  }

  private drawMarks(): void {
    const g = this.marks;
    g.clear();
    if (this.cursor) this.diamond(g, this.cursor.tx, this.cursor.ty, CURSOR, 0.2, false);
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

  private frame(): void {
    if (this.hops.size === 0) return;
    // Each hop restores its own base y when it lands, so overlapping hops cannot leave an offset behind.
    const { lift, landed } = hopsAt(this.hops, performance.now());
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

  stop(): void {
    if (!this.app.renderer) return;
    this.app.stop();
  }

  start(): void {
    if (!this.app.renderer) return;
    this.app.start();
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
    this.size = null;
    // A new size is a new office: fit it again, as the first build does.
    this.fitted = false;
  }

  destroy(): void {
    if (!this.app.renderer) return;
    this.app.destroy(true, { children: true });
  }
}
