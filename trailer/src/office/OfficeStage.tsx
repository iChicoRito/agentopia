// Isometric office composer for scenes 02 and 04. Every pixel is a pure function of `frame`.
import {Img} from "remotion";
import {PixelText} from "../effects/PixelText";
import type {CSSProperties, ReactNode} from "react";
import {useMemo} from "react";
import {LAYER, depthOf, furnitureDepth, mascotDepth, onWallPlane} from "./depth.ts";
import {tileToScreen} from "./iso.ts";
import {tileAnchor} from "./loadOffice.ts";
import {sampleAnimation, sampleWalk} from "./animations.ts";
import {walkPose} from "./walk.ts";
import {frameIndex, type AgentPose} from "./sim.ts";
import {DROP_FRAMES} from "./types.ts";
import type {
  Actor,
  BuildCue,
  Camera,
  CharacterFrame,
  CharacterId,
  FrameRect,
  Facing,
  LightCue,
  OfficeAssets,
  OfficeMap,
  ScreenKind,
  Tile,
  TileMeta,
} from "./types.ts";

const SEAT_Z = 7;
const DESIGN_W = 960;
const DESIGN_H = 540;

type ResolvedActor = {
  actor: Actor;
  frame: CharacterFrame;
  flip: boolean;
  left: number;
  top: number;
  z: number;
  tile: Tile;
  seated: boolean;
  screen?: ScreenKind;
  bubble?: "talk" | "handoff" | "done";
  headTop: number;
};

type Reveal = {at: number; duration: number; drop?: number};

function revealKey(tx: number, ty: number) {
  return `${tx},${ty}`;
}

function revealMap(build: BuildCue[] | undefined) {
  const floor = new Map<string, Reveal>();
  const walls = new Map<string, Reveal>();
  const furniture = new Map<number, Reveal>();
  let hasFloor = false;
  let hasWalls = false;
  let hasFurniture = false;
  for (const cue of build ?? []) {
    if (cue.kind === "floor") {
      hasFloor = true;
      cue.cells.forEach(([tx, ty], i) => {
        const at = cue.cells.length <= 1 ? cue.at : cue.at + (i / (cue.cells.length - 1)) * cue.duration;
        floor.set(revealKey(tx, ty), {at, duration: 2});
      });
    } else if (cue.kind === "walls") {
      hasWalls = true;
      cue.cells.forEach(([tx, ty], i) => {
        const at = cue.cells.length <= 1 ? cue.at : cue.at + (i / (cue.cells.length - 1)) * cue.duration;
        walls.set(revealKey(tx, ty), cue.drop ? {at, duration: DROP_FRAMES, drop: cue.drop} : {at, duration: 2});
      });
    } else if (cue.kind === "furniture") {
      hasFurniture = true;
      cue.uids.forEach((uid, i) => furniture.set(uid, cue.drop
        ? {at: cue.at + i * cue.step, duration: DROP_FRAMES, drop: cue.drop}
        : {at: cue.at + i * cue.step, duration: 2}));
    }
  }
  return {floor, walls, furniture, hasFloor, hasWalls, hasFurniture};
}

function revealProgress(frame: number, reveal: Reveal | undefined): number {
  // No build running (or this kind has no build) means everything is visible.
  // buildScript's assert checks that a running build covers every cell, so an absent reveal
  // is only the no-build case.
  if (!reveal) return 1;
  if (frame < reveal.at) return 0;
  if (reveal.duration <= 0) return 1;
  return Math.min(1, (frame - reveal.at + 1) / reveal.duration);
}

function clip(p: number): CSSProperties {
  return p >= 1 ? {} : {clipPath: `inset(0 0 ${Math.round((1 - p) * 100)}% 0)`};
}

/** A dropped piece falls `drop` px with gravity, lands at the end of its reveal, then bounces 2 px. */
function dropOffset(frame: number, reveal: Reveal | undefined): number {
  if (!reveal?.drop) return 0;
  const t = frame - reveal.at;
  if (t < reveal.duration) return -Math.round(reveal.drop * (1 - (t / reveal.duration) ** 2));
  return t === reveal.duration + 1 ? -2 : t === reveal.duration + 2 ? -1 : 0;
}

function TileSprite({
  assets,
  gid,
  tx,
  ty,
  frame,
  reveal,
}: {
  assets: OfficeAssets;
  gid: number;
  tx: number;
  ty: number;
  frame: number;
  reveal?: Reveal;
}) {
  const tile = assets.tiles.get(gid);
  if (!tile) return null;
  const p = revealProgress(frame, reveal);
  if (p <= 0) return null;
  const a = tileAnchor(assets.tiles, gid, tx, ty);
  return (
    <div
      style={{
        position: "absolute",
        left: Math.round(a.x),
        top: Math.round(a.y) + dropOffset(frame, reveal),
        width: tile.w,
        height: tile.h,
        backgroundImage: `url(${assets.atlasUrl})`,
        backgroundPosition: `-${tile.x}px -${tile.y}px`,
        imageRendering: "pixelated",
        ...(reveal?.drop ? {} : clip(p)),
      }}
    />
  );
}

function AtlasSprite({
  sheet,
  tag,
  frameIndex,
  left,
  top,
  opacity = 1,
}: {
  sheet: {url: string; tags: Record<string, FrameRect[]>};
  tag: string;
  frameIndex: number;
  left: number;
  top: number;
  opacity?: number;
}) {
  const frames = sheet.tags[tag];
  if (!frames?.length) return null;
  const f = frames[((frameIndex % frames.length) + frames.length) % frames.length];
  return (
    <div
      style={{
        position: "absolute",
        left: Math.round(left),
        top: Math.round(top),
        width: f.w,
        height: f.h,
        backgroundImage: `url(${sheet.url})`,
        backgroundPosition: `-${f.x}px -${f.y}px`,
        imageRendering: "pixelated",
        opacity,
      }}
    />
  );
}

function phaseOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 48;
}

const AHEAD: Record<Facing, [number, number]> = {ne: [0, -1], sw: [0, 1], nw: [-1, 0], se: [1, 0]};

export type OfficeStageProps = {
  assets: OfficeAssets;
  frame: number;
  camera: Camera;
  actors?: Actor[];
  lights?: LightCue[];
  build?: BuildCue[];
  background?: "none" | "void";
  showScreens?: boolean;
  showBubbles?: boolean;
  /** Absolute frame when the room outlines and names appear (scene 04). */
  roomsAt?: number;
  /** The office to draw; the Default office when omitted. */
  map?: OfficeMap;
  /** Agents moved by the app's own code (sim.ts), drawn the way OfficeView draws them. */
  agents?: AgentPose[];
  /** Doors shown open on this frame (furniture indices), from the same simulation. */
  openDoors?: Set<number>;
  /** The design canvas; default 960x540. The vertical cut passes 540x960 or a panel-sized view. */
  width?: number;
  height?: number;
};

export function OfficeStage({
  assets,
  frame,
  camera,
  actors = [],
  lights = [],
  build,
  background = "none",
  showScreens = true,
  showBubbles = true,
  roomsAt,
  map = assets.map,
  agents = [],
  openDoors,
  width = DESIGN_W,
  height = DESIGN_H,
}: OfficeStageProps) {
  const {tiles} = assets;
  const reveals = useMemo(() => revealMap(build), [build]);
  const byName = useMemo(() => {
    const names = new Map<string, number>();
    for (const [gid, tile] of tiles) if (!names.has(tile.name)) names.set(tile.name, gid);
    return names;
  }, [tiles]);
  const wallMap = useMemo(() => ({width: map.width, walls: map.walls, tiles}), [map, tiles]);

  const resolved = useMemo(
    () => actors.map((a) => resolveActor(a, frame, assets)).filter((a): a is ResolvedActor => a !== null),
    [actors, frame, map, assets],
  );

  const ground: ReactNode[] = [];
  // Same order as OfficeView.buildMap: all floors, then all walls, then ground-layer furniture.
  for (let ty = 0; ty < map.height; ty++)
    for (let tx = 0; tx < map.width; tx++) {
      const gid = map.floor[ty * map.width + tx];
      if (gid)
        ground.push(
          <TileSprite
            key={`f${tx},${ty}`}
            assets={assets}
            gid={gid}
            tx={tx}
            ty={ty}
            frame={frame}
            reveal={reveals.hasFloor ? reveals.floor.get(revealKey(tx, ty)) : undefined}
          />,
        );
    }
  for (let ty = 0; ty < map.height; ty++)
    for (let tx = 0; tx < map.width; tx++) {
      const wall = map.walls[ty * map.width + tx];
      if (wall)
        ground.push(
          <TileSprite
            key={`w${tx},${ty}`}
            assets={assets}
            gid={wall}
            tx={tx}
            ty={ty}
            frame={frame}
            reveal={reveals.hasWalls ? reveals.walls.get(revealKey(tx, ty)) : undefined}
          />,
        );
    }

  // Rugs and mats draw under every agent, like the app's ground layer.
  for (const f of map.furniture) {
    const info = tiles.get(f.gid);
    if (!info || info.layer !== "ground") continue;
    const r = reveals.hasFurniture ? reveals.furniture.get(f.uid) : undefined;
    const p = revealProgress(frame, r);
    if (p <= 0) continue;
    ground.push(
      <TileSprite key={`g${f.uid}`} assets={assets} gid={f.gid} tx={f.tx} ty={f.ty} frame={frame} reveal={r} />,
    );
  }

  const drawables: {z: number; el: ReactNode}[] = [];

  // Furniture, its optional front overlay, and its open door tile.
  for (const f of map.furniture) {
    const info = tiles.get(f.gid);
    if (!info || info.layer === "ground") continue;
    const r = reveals.hasFurniture ? reveals.furniture.get(f.uid) : undefined;
    const p = revealProgress(frame, r);
    if (p <= 0) continue;
    const onWall = onWallPlane(f, wallMap);
    const z = info.layer === "front" ? depthOf(f, 3) : furnitureDepth(f, onWall);
    const doorOpen =
      info.door && info.open
        ? openDoors?.has(f.uid) ??
          resolved.some((a) => Math.abs(a.tile.tx - (f.tx + f.w / 2)) < 1.5 && Math.abs(a.tile.ty - (f.ty + f.h / 2)) < 1.5)
        : false;
    const gid = doorOpen && info.open ? byName.get(info.open) ?? f.gid : f.gid;
    drawables.push({
      z,
      el: <TileSprite key={`o${f.uid}`} assets={assets} gid={gid} tx={f.tx} ty={f.ty} frame={frame} reveal={r} />,
    });
    if (info.front) {
      const front = byName.get(info.front);
      if (front)
        drawables.push({
          z: depthOf(f, 3),
          el: <TileSprite key={`fro${f.uid}`} assets={assets} gid={front} tx={f.tx} ty={f.ty} frame={frame} reveal={r?.drop ? r : undefined} />,
        });
    }
  }

  // Characters, then their desk screens and chat bubbles.
  for (const a of resolved) {
    drawables.push({
      z: a.z,
      el: (
        <Img
          key={`c${a.actor.id}`}
          src={a.frame.url}
          style={{
            position: "absolute",
            left: Math.round(a.left),
            top: Math.round(a.top),
            width: a.frame.w,
            height: a.frame.h,
            imageRendering: "pixelated",
            transform: a.flip ? "scaleX(-1)" : undefined,
            transformOrigin: "center",
          }}
        />
      ),
    });
    if (showScreens && a.seated && a.screen) {
      const desk = deskFor(map, tiles, a.tile, a.actor.walk?.after.facing ?? "ne");
      if (desk) {
        const tag = desk.axis === "x" ? `screen_x_${a.screen}` : `screen_${a.screen}`;
        const frames = assets.sprites.screens.tags[tag];
        if (frames?.length) {
          drawables.push({
            z: desk.z,
            el: <AtlasSprite key={`s${a.actor.id}`} sheet={assets.sprites.screens} tag={tag} frameIndex={0} left={desk.x} top={desk.y} />,
          });
        }
      }
    }
    if (showBubbles && a.bubble) {
      const frames = assets.sprites.indicators.tags[`bubble_${a.bubble}`];
      if (frames?.length) {
        drawables.push({
          z: a.z + 0.1,
          el: (
            <AtlasSprite
              key={`b${a.actor.id}`}
              sheet={assets.sprites.indicators}
              tag={`bubble_${a.bubble}`}
              frameIndex={Math.floor(frame / 8)}
              left={a.left + a.frame.w / 2 - frames[0].w / 2}
              top={a.top - frames[0].h + 2}
            />
          ),
        });
      }
    }
  }

  // Simulated agents, as OfficeView.draw: ring and body sorted by the agent's own point, the desk monitor
  // while seated, and the indicator or bubble in a top layer over everything.
  const icons: ReactNode[] = [];
  for (const p of agents) {
    const sheet = assets.characters[p.character];
    const at = tileToScreen(p.x, p.y);
    const rx = Math.round(at.x);
    const ry = Math.round(at.y);
    const lift = p.seated ? SEAT_Z - sheet.legRows : 0;
    const bob = !p.seated && sheet.hover ? p.bob : 0;
    const frames = sheet.frames[p.tag] ?? [];
    const body = frames[frameIndex(frames.map((f) => f.duration), p.bodyMs, p.loop)];
    const rings = assets.rings[p.color % assets.rings.length];
    const ring = rings[`ring_${p.helper ? "sub" : "parent"}${p.inferred ? "_dotted" : ""}`];
    drawables.push({
      z: mascotDepth({x: p.x, y: p.y}),
      el: (
        <div key={`a${p.key}`} style={{position: "absolute", left: rx, top: ry, opacity: p.fade}}>
          <Img src={ring} style={{position: "absolute", left: -assets.ringPivot.x, top: -assets.ringPivot.y - lift, opacity: 0.75, imageRendering: "pixelated"}} />
          {body ? (
            <Img
              src={body.url}
              style={{
                position: "absolute",
                left: -sheet.pivot.x,
                top: -sheet.pivot.y - lift - bob,
                width: body.w,
                height: body.h,
                imageRendering: "pixelated",
                transform: p.flip ? "scaleX(-1)" : undefined,
                transformOrigin: `${sheet.pivot.x}px ${sheet.pivot.y}px`,
              }}
            />
          ) : null}
        </div>
      ),
    });
    const desk = p.seated && p.screen ? deskFor(map, tiles, {tx: Math.floor(p.x), ty: Math.floor(p.y)}, p.dir) : null;
    const screenTag = desk ? (desk.axis === "x" ? `screen_x_${p.screen}` : `screen_${p.screen}`) : "";
    const screenFrames = desk ? assets.sprites.screens.tags[screenTag] : undefined;
    if (desk && screenFrames?.length) {
      drawables.push({
        z: desk.z,
        el: <AtlasSprite key={`s${p.key}`} sheet={assets.sprites.screens} tag={screenTag} frameIndex={frameIndex(screenFrames.map((f) => f.duration), p.screenMs, true)} left={desk.x} top={desk.y} />,
      });
    }
    const iconFrames = p.icon ? assets.sprites.indicators.tags[p.icon] : undefined;
    if (iconFrames?.length) {
      const icon = iconFrames[frameIndex(iconFrames.map((f) => f.duration), p.iconMs, !p.icon.startsWith("bubble_"))];
      const head = sheet.top + lift + bob;
      icons.push(
        <div key={`i${p.key}`} style={{opacity: p.fade}}>
          <AtlasSprite sheet={assets.sprites.indicators} tag={p.icon} frameIndex={iconFrames.indexOf(icon)} left={Math.round(rx - icon.w / 2)} top={ry - head - 1 - icon.h} />
        </div>,
      );
    }
  }

  drawables.sort((a, b) => a.z - b.z);

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        overflow: "hidden",
        background: background === "void" ? "#0b1020" : "transparent",
      }}
    >
      <Img src={assets.atlasUrl} style={{position: "absolute", width: 1, height: 1, opacity: 0}} />
      <Img src={assets.sprites.screens.url} style={{position: "absolute", width: 1, height: 1, opacity: 0}} />
      <Img src={assets.sprites.indicators.url} style={{position: "absolute", width: 1, height: 1, opacity: 0}} />
      <Img src={assets.sprites.effects.url} style={{position: "absolute", width: 1, height: 1, opacity: 0}} />
      <div
        className="trailer-office"
        style={{
          position: "absolute",
          inset: 0,
          transform: `translate(${Math.round(camera.x)}px, ${Math.round(camera.y)}px) scale(${camera.zoom})`,
          transformOrigin: "0 0",
          imageRendering: "pixelated",
        }}
      >
        {ground}
        {drawables.map((d) => d.el)}
        {icons}
        {roomsAt !== undefined && frame >= roomsAt ? <RoomOverlays map={map} frame={frame} at={roomsAt} /> : null}
      </div>
      <RoomLights map={map} cues={lights} frame={frame} />
    </div>
  );
}

function resolveActor(a: Actor, frame: number, assets: OfficeAssets): ResolvedActor | null {
  if (frame < a.spawnAt) return null;
  const sheet = assets.characters[a.character];
  if (!sheet) return null;
  let tile: Tile;
  let facing: Facing;
  let seated = false;
  let screen: ScreenKind | undefined;
  let bubble: "talk" | "handoff" | "done" | undefined;
  let frameData: CharacterFrame;
  let flip = false;

  if (a.walk) {
    const {path, steps, arrival, after} = a.walk;
    if (frame < steps[0]) {
      tile = a.spawn;
      facing = a.spawnFacing;
      const sample = sampleAnimation(sheet, "spawn", facing, (frame - a.spawnAt) * (1000 / 30));
      frameData = sample.frame;
      flip = sample.flip;
    } else if (frame < arrival) {
      const pose = walkPose(a.walk, path, frame);
      tile = {tx: pose.tx, ty: pose.ty};
      facing = pose.facing;
      const sample = sampleWalk(sheet, facing, Math.max(0, pose.stepIndex));
      frameData = sample.frame;
      flip = sample.flip;
    } else {
      tile = path[path.length - 1];
      facing = after.facing;
      seated = after.seated;
      screen = after.screen;
      bubble = after.bubble && (after.bubbleAt === undefined || frame >= after.bubbleAt) && (after.bubbleUntil === undefined || frame <= after.bubbleUntil) ? after.bubble : undefined;
      const sample = sampleAnimation(sheet, after.anim, facing, (frame - arrival) * (1000 / 30));
      frameData = sample.frame;
      flip = sample.flip;
    }
  } else {
    const keys = a.keys ?? [];
    const key = [...keys].reverse().find((k) => k.at <= frame);
    if (!key || key.visible === false) return null;
    tile = {tx: key.tx, ty: key.ty};
    facing = key.facing;
    seated = key.seated ?? false;
    screen = key.screen;
    bubble = key.bubble;
    const sample = sampleAnimation(sheet, key.anim, facing, (frame - key.at) * (1000 / 30));
    frameData = sample.frame;
    flip = sample.flip;
  }

  const p = tileToScreen(tile.tx, tile.ty);
  const lift = seated ? SEAT_Z - sheet.legRows : 0;
  const bob =
    !seated && sheet.hover > 0
      ? Math.round(Math.sin(((frame + phaseOf(a.id)) / 48) * Math.PI * 2) * Math.min(1, sheet.hover))
      : 0;
  return {
    actor: a,
    frame: frameData,
    flip,
    left: p.x - sheet.pivot.x,
    top: p.y - sheet.pivot.y - lift - bob,
    z: mascotDepth({x: tile.tx, y: tile.ty}),
    tile,
    seated,
    screen,
    bubble,
    headTop: p.y - sheet.top - lift - bob,
  };
}

function deskFor(
  map: OfficeMap,
  tiles: Map<number, TileMeta>,
  seat: Tile,
  facing: Facing,
): {x: number; y: number; z: number; axis: "x" | "y"} | null {
  const [dx, dy] = AHEAD[facing];
  const ax = seat.tx + dx;
  const ay = seat.ty + dy;
  const desk = map.furniture.find((f) => {
    const info = tiles.get(f.gid);
    return info?.screens && ax >= f.tx && ay >= f.ty && ax < f.tx + f.w && ay < f.ty + f.h;
  });
  if (!desk) return null;
  const screens = tiles.get(desk.gid)!.screens!;
  const i = Math.min(screens.length - 1, desk.w >= desk.h ? ax - desk.tx : ay - desk.ty);
  const corner = tileToScreen(desk.tx + desk.w, desk.ty + desk.h);
  return {
    x: corner.x + screens[i][0],
    y: corner.y + screens[i][1],
    z: depthOf(desk, LAYER.screen),
    axis: desk.h > desk.w ? "x" : "y",
  };
}

export const ROOM_NAMES: Record<string, string> = {
  entrance: "Reception",
  engineering: "Engineering",
  conference: "Meeting room",
  research: "Library",
  lounge: "Lounge",
  planning: "Planning",
  architecture: "Architecture",
  testing: "Testing",
  review: "Review",
  break: "Break room",
};

export const ROOM_COLORS: Record<string, string> = {
  entrance: "#38bdf8",
  engineering: "#34d399",
  conference: "#a78bfa",
  research: "#fbbf24",
  lounge: "#f472b6",
  planning: "#818cf8",
  architecture: "#2dd4bf",
  testing: "#a3e635",
  review: "#fb923c",
  break: "#e879f9",
};

/** The exact room names from src/sandbox/rooms.ts, drawn on the composed office at the rooms cue. */
function RoomOverlays({map, frame, at}: {map: OfficeMap; frame: number; at: number}) {
  return (
    <>
      {map.areas.map((area, i) => {
        const name = ROOM_NAMES[area.id];
        if (!name) return null;
        const opacity = Math.max(0, Math.min(1, (frame - (at + i * 2)) / 2));
        if (opacity <= 0) return null;
        const corners = [
          tileToScreen(area.tx, area.ty),
          tileToScreen(area.tx + area.w, area.ty),
          tileToScreen(area.tx + area.w, area.ty + area.h),
          tileToScreen(area.tx, area.ty + area.h),
        ];
        const points = corners.map((c) => `${Math.round(c.x)},${Math.round(c.y)}`).join(" ");
        const cx = corners.reduce((sum, c) => sum + c.x, 0) / corners.length;
        const cy = corners.reduce((sum, c) => sum + c.y, 0) / corners.length;
        const color = ROOM_COLORS[area.id] ?? "#ffffff";
        return (
          <div key={area.id} style={{position: "absolute", inset: 0, opacity, pointerEvents: "none"}}>
            <svg width={1} height={1} style={{position: "absolute", left: 0, top: 0, overflow: "visible"}}>
              <polygon points={points} fill="none" stroke={color} strokeWidth={1.5} />
            </svg>
            <div
              style={{
                position: "absolute",
                left: Math.round(cx),
                top: Math.round(cy) - 8,
                transform: "translate(-50%, -100%)",
                background: "rgba(11,16,32,0.9)",
                border: `1px solid ${color}`,
                padding: "1px 3px",
                whiteSpace: "nowrap",
              }}
            >
              <PixelText text={name} scale={1} color={color} />
            </div>
          </div>
        );
      })}
    </>
  );
}

function RoomLights({map, cues, frame}: {map: OfficeMap; cues: LightCue[]; frame: number}) {
  if (!cues.length) return null;
  const value = (area: string) => {
    const cue = cues.find((c) => c.area === area);
    if (!cue) return 0;
    if (cue.ramp <= 0) return frame >= cue.at ? 1 : 0;
    return Math.max(0, Math.min(1, (frame - cue.at) / cue.ramp));
  };
  // One ambient overlay: the office brightens as more of its rooms come on. A per-room mask
  // produced rectangular bands and covered the furniture badly, so the lights read as a staged
  // brighten plus the particle bursts and flashes in the scene.
  const average = map.areas.reduce((sum, area) => sum + value(area.id), 0) / Math.max(1, map.areas.length);
  const alpha = 0.72 * (1 - 0.85 * average);
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        background: `rgba(6,10,24,${alpha.toFixed(3)})`,
        pointerEvents: "none",
      }}
    />
  );
}

export {DESIGN_W, DESIGN_H};
