// One stylised Office Builder screen (scene 04 Part A): the office canvas on the left, a minimal asset panel on
// the right and a cursor that picks and places, all drawn from a Plan on a frame. Art px throughout; the scene
// scales the screen to whole output pixels at rest.
import {useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode} from "react";
import {PixelText} from "../../effects/PixelText.tsx";
import {DustPuff, PixelBurst, RingPulse} from "../../effects/pixelVfx.tsx";
import {OfficeStage, ROOM_COLORS, ROOM_NAMES} from "../../office/OfficeStage.tsx";
import {PatternBackdrop} from "../../office/PatternBackdrop.tsx";
import {mapBounds, tileToScreen} from "../../office/iso.ts";
import {tileAnchor} from "../../office/loadOffice.ts";
import type {OfficeAssets, OfficeMap} from "../../office/types.ts";
import {patternById, tileCanvas, tintById} from "../../../../src/office/backgrounds";
import {
  cursorAt, DROP, ghostAt, PAGE, PANEL, pageBox, panelAt, progressAt, SCREEN, TABS, tabBox, tileBox, VIEW,
  type Box, type Plan, type PanelItem, type Tab,
} from "./plan.ts";

const C = {
  bezel: "#14121e", hi: "#2b2640", lo: "#07060c", bar: "#1c1930",
  canvas: "#0d1222", grid: "#24335a",
  panel: "#191628", tile: "#221e35", edge: "#342e50", empty: "#1b182b",
  gold: "#ffbc59", goldBg: "#3a2f22", text: "#fff6dc", dim: "#8f86b0",
};
const NAMES: Record<Tab, string> = {floor: "FLOOR", walls: "WALLS", furniture: "FURNITURE", decor: "DECOR", rooms: "ROOMS", theme: "THEME"};

// One-bit art: '#' takes the palette's ink, B and W the cursor's outline and fill.
const ICONS: Record<Tab, readonly string[]> = {
  floor: [
    ".....##.....",
    "...######...",
    ".##########.",
    "############",
    ".##########.",
    "...######...",
    ".....##.....",
  ],
  walls: [
    "###########",
    "#....#....#",
    "###########",
    "#.#....#..#",
    "###########",
    "#....#....#",
    "###########",
  ],
  furniture: [
    "...#####...",
    "...#...#...",
    "...#####...",
    ".....#.....",
    "###########",
    ".#.......#.",
    ".#.......#.",
    ".#.......#.",
  ],
  decor: [
    ".#.....#.",
    ".##...##.",
    "..##.##..",
    "...###...",
    "....#....",
    "..#####..",
    "..#####..",
    "...###...",
  ],
  rooms: [
    "###########",
    "#....#....#",
    "#....#....#",
    "#.........#",
    "###.#######",
    "#.........#",
    "#.........#",
    "###########",
  ],
  theme: [
    ".....#.....",
    ".....#.....",
    "....###....",
    "..#######..",
    "....###....",
    ".....#.....",
    ".....#.....",
  ],
};
const NEXT = ["#...", "##..", "###.", "##..", "#..."];
const CURSOR = [
  "B...........",
  "BB..........",
  "BWB.........",
  "BWWB........",
  "BWWWB.......",
  "BWWWWB......",
  "BWWWWWB.....",
  "BWWWWWWB....",
  "BWWWWWWWB...",
  "BWWWWWWWWB..",
  "BWWWWWWWWWB.",
  "BWWWWWWBBBBB",
  "BWWWBWWB....",
  "BWWB.BWWB...",
  "BWB..BWWB...",
  "BB....BWWB..",
  "B.....BWWB..",
  ".......BWWB.",
  "........BB..",
];
const INK_ON = {"#": C.gold};
const INK_OFF = {"#": C.dim};
const CURSOR_INK = {B: "#0b0a12", W: C.text};

function Bitmap({rows, ink, x, y}: {rows: readonly string[]; ink: Readonly<Record<string, string>>; x: number; y: number}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = rows[0].length;
  const h = rows.length;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (!ink[ch]) return;
      ctx.fillStyle = ink[ch];
      ctx.fillRect(rx, ry, 1, 1);
    }));
  }, [rows, ink, w, h]);
  return <canvas ref={ref} width={w} height={h} style={{position: "absolute", left: x, top: y, width: w, height: h, imageRendering: "pixelated"}} />;
}

/** A panel box with a one-pixel notch at each corner. */
function Notched({box, fill, edge, children}: {box: Box; fill: string; edge: string; children?: ReactNode}) {
  return (
    <div style={{position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, background: fill, boxShadow: `inset 0 0 0 1px ${edge}`, overflow: "hidden"}}>
      {children}
      {[[0, 0], [box.w - 1, 0], [0, box.h - 1], [box.w - 1, box.h - 1]].map(([x, y]) => (
        <div key={`${x},${y}`} style={{position: "absolute", left: x, top: y, width: 1, height: 1, background: C.panel}} />
      ))}
    </div>
  );
}

function atlasStyle(assets: OfficeAssets, gid: number): CSSProperties | null {
  const tile = assets.tiles.get(gid);
  if (!tile) return null;
  return {
    position: "absolute", width: tile.w, height: tile.h,
    backgroundImage: `url(${assets.atlasUrl})`, backgroundPosition: `-${tile.x}px -${tile.y}px`, imageRendering: "pixelated",
  };
}

// The app's background patterns, one still frame each, for the theme swatches.
const swatches = new Map<string, {url: string; w: number; h: number} | null>();
function swatch(assets: OfficeAssets, office: string) {
  if (!swatches.has(office)) {
    const bg = assets.offices[office]?.app.background;
    const pattern = bg ? patternById(bg.pattern) : undefined;
    swatches.set(office, bg && pattern ? {url: tileCanvas(pattern, tintById(bg.tint), 0).toDataURL(), w: pattern.w, h: pattern.h} : null);
  }
  return swatches.get(office) ?? null;
}

// The empty room's cell grid, drawn once per office with 2:1 pixel lines.
const grids = new Map<string, string>();
function gridUrl(office: string, map: OfficeMap): string {
  const cached = grids.get(office);
  if (cached) return cached;
  const b = mapBounds(map.width, map.height);
  const canvas = document.createElement("canvas");
  canvas.width = b.w;
  canvas.height = b.h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = C.grid;
  map.floor.forEach((gid, i) => {
    if (!gid) return;
    const p = tileToScreen(i % map.width, Math.floor(i / map.width));
    const ox = p.x - b.x;
    const oy = p.y - b.y;
    for (let k = 0; k < 16; k++) {
      const dy = Math.floor(k / 2);
      for (const [x, y] of [[ox + k, oy + dy], [ox - 1 - k, oy + dy], [ox + k, oy + 15 - dy], [ox - 1 - k, oy + 15 - dy]]) ctx.fillRect(x, y, 1, 1);
    }
  });
  const url = canvas.toDataURL();
  grids.set(office, url);
  return url;
}

function TileContent({assets, item}: {assets: OfficeAssets; item: PanelItem}) {
  const box = tileBox(0);
  if (item.kind === "tile") {
    const style = atlasStyle(assets, item.gid);
    const tile = assets.tiles.get(item.gid);
    if (!style || !tile) return null;
    return <div style={{...style, left: Math.floor((box.w - tile.w) / 2), top: Math.max(2, Math.floor((box.h - tile.h) / 2))}} />;
  }
  if (item.kind === "room") {
    const color = ROOM_COLORS[item.area] ?? C.text;
    return (
      <svg width={box.w} height={box.h} style={{position: "absolute", left: 0, top: 0}} shapeRendering="crispEdges">
        <polygon points="27,20 47,30 27,40 7,30" fill={color} fillOpacity={0.55} stroke={color} strokeWidth={1} />
      </svg>
    );
  }
  const s = swatch(assets, item.office);
  return s ? (
    <div style={{position: "absolute", left: 4, top: 4, width: box.w - 8, height: box.h - 8, backgroundImage: `url(${s.url})`, backgroundSize: `${s.w}px ${s.h}px`, imageRendering: "pixelated"}} />
  ) : null;
}

function Panel({assets, plan, frame}: {assets: OfficeAssets; plan: Plan; frame: number}) {
  const state = panelAt(plan, frame);
  const items = state.tab ? plan.items[state.tab] : [];
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  const progress = progressAt(plan, frame);
  const done = frame >= plan.done;
  const barW = PANEL.w - 46;
  return (
    <>
      <div style={{position: "absolute", left: PANEL.x, top: PANEL.y, width: PANEL.w, height: PANEL.h, background: C.panel, boxShadow: `inset 0 0 0 1px ${C.hi}`}} />
      {TABS.map((tab, i) => {
        const on = tab === state.tab;
        const box = tabBox(i);
        const icon = ICONS[tab];
        return (
          <Notched key={tab} box={box} fill={on ? C.goldBg : C.tile} edge={on ? C.gold : C.edge}>
            <Bitmap rows={icon} ink={on ? INK_ON : INK_OFF} x={Math.floor((box.w - icon[0].length) / 2)} y={Math.floor((box.h - icon.length) / 2)} />
          </Notched>
        );
      })}
      {state.tab ? <PixelText text={NAMES[state.tab]} scale={1} color={C.text} style={{position: "absolute", left: PANEL.x + 7, top: PANEL.y + 34}} /> : null}
      {pages > 1 ? (
        <>
          <PixelText text={`${state.page + 1}/${pages}`} scale={1} color={C.dim} style={{position: "absolute", left: pageBox.x - 22, top: PANEL.y + 34}} />
          <Bitmap rows={NEXT} ink={frame - state.since < 3 && state.page > 0 ? INK_ON : INK_OFF} x={pageBox.x + 4} y={pageBox.y + 3} />
        </>
      ) : null}
      {Array.from({length: PAGE}, (_, slot) => {
        const index = state.page * PAGE + slot;
        const item = items[index];
        const box = tileBox(slot);
        // A new page drops in tile by tile.
        const shown = frame - state.since;
        if (item && shown < slot) return <Notched key={slot} box={box} fill={C.empty} edge={C.edge} />;
        const on = state.pick === index && item !== undefined;
        const lifted = {...box, y: box.y + (item && shown === slot ? -2 : 0)};
        return (
          <Notched key={slot} box={lifted} fill={on ? C.goldBg : item ? C.tile : C.empty} edge={on ? C.gold : C.edge}>
            {item ? <TileContent assets={assets} item={item} /> : null}
          </Notched>
        );
      })}
      <PixelText text={done ? "DONE" : "BUILD"} scale={1} color={done ? C.gold : C.dim} style={{position: "absolute", left: PANEL.x + 7, top: PANEL.y + PANEL.h - 16}} />
      <div style={{position: "absolute", left: PANEL.x + 40, top: PANEL.y + PANEL.h - 14, width: barW, height: 5, background: C.edge}} />
      <div style={{position: "absolute", left: PANEL.x + 40, top: PANEL.y + PANEL.h - 14, width: Math.round(progress * barW), height: 5, background: C.gold}} />
    </>
  );
}

function Rooms({plan, map, frame}: {plan: Plan; map: OfficeMap; frame: number}) {
  const o = plan.offset;
  return (
    <>
      {plan.rooms.map(({area, at}) => {
        const opacity = Math.min(1, (frame - at + 1) / 3, (plan.roomsOff + 6 - frame) / 6);
        if (opacity <= 0) return null;
        const a = map.areas[area];
        const color = ROOM_COLORS[a.id] ?? C.text;
        const name = ROOM_NAMES[a.id] ?? a.id;
        const points = [[a.tx, a.ty], [a.tx + a.w, a.ty], [a.tx + a.w, a.ty + a.h], [a.tx, a.ty + a.h]]
          .map(([x, y]) => tileToScreen(x, y)).map((p) => `${o.x + p.x},${o.y + p.y}`).join(" ");
        const mid = tileToScreen(a.tx + a.w / 2, a.ty + a.h / 2);
        const w = name.length * 6 + 7;
        return (
          <div key={area} style={{position: "absolute", inset: 0, opacity}}>
            <svg width={VIEW.w} height={VIEW.h} style={{position: "absolute", left: 0, top: 0}} shapeRendering="crispEdges">
              <polygon points={points} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1} />
            </svg>
            <div style={{position: "absolute", left: Math.round(o.x + mid.x - w / 2), top: Math.round(o.y + mid.y) - 7, width: w, height: 13, boxSizing: "border-box", background: "rgba(11,16,32,0.9)", border: `1px solid ${color}`, padding: "1px 3px"}}>
              <PixelText text={name} scale={1} color={color} />
            </div>
          </div>
        );
      })}
    </>
  );
}

export function BuilderScreen({assets, office, plan, frame, pulse}: {
  assets: OfficeAssets;
  office: string;
  plan: Plan;
  /** The scene frame. */
  frame: number;
  /** The frame every screen flashes together. */
  pulse: number | null;
}) {
  const entry = assets.offices[office];
  const map = entry.map;
  const o = plan.offset;
  const camera = useMemo(() => ({zoom: 1, x: o.x, y: o.y}), [o.x, o.y]);
  const grid = useMemo(() => gridUrl(office, map), [office, map]);
  const b = mapBounds(map.width, map.height);
  const cursor = cursorAt(plan.stops, frame);
  const ghost = ghostAt(plan, assets.tiles, frame, cursor);
  const ghostStyle = ghost ? atlasStyle(assets, ghost.gid) : null;
  const ghostAt0 = ghost ? tileAnchor(assets.tiles, ghost.gid, ghost.tx, ghost.ty) : null;
  const setup = Math.min(1, Math.max(0, (frame - plan.setup) / 10));
  const theme = plan.themeAt === null ? 0 : Math.min(1, Math.max(0, (frame - plan.themeAt + 1) / 10));
  const flash = [plan.done, pulse].some((t) => t !== null && frame >= t && frame < t + 8);
  const click = plan.stops.findLast((s) => !s.drag && s.at <= frame && frame < s.at + 8);
  const footprint = (tx: number, ty: number, w: number, h: number) =>
    [[tx, ty], [tx + w, ty], [tx + w, ty + h], [tx, ty + h]].map(([x, y]) => tileToScreen(x, y)).map((p) => `${o.x + p.x},${o.y + p.y}`).join(" ");
  return (
    <div style={{
      position: "absolute", left: 0, top: 0, width: SCREEN.w, height: SCREEN.h, overflow: "hidden", background: C.bezel,
      boxShadow: flash ? `inset 0 0 0 2px ${C.gold}` : `inset 1px 1px 0 ${C.hi}, inset -1px -1px 0 ${C.lo}`,
    }}>
      <div style={{position: "absolute", left: 2, top: 2, width: SCREEN.w - 4, height: 13, background: C.bar}} />
      <PixelText text={office.toUpperCase()} scale={1} color={C.text} style={{position: "absolute", left: 8, top: 4}} />
      {frame >= plan.done ? <PixelText text="COMPLETE" scale={1} color={C.gold} style={{position: "absolute", left: SCREEN.w - 8 - 47, top: 4}} /> : null}
      <div style={{position: "absolute", left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h, overflow: "hidden", background: C.canvas, boxShadow: `0 0 0 1px ${C.hi}`}}>
        {theme > 0 ? (
          <div style={{position: "absolute", inset: 0, clipPath: theme < 1 ? `circle(${Math.round((1 - (1 - theme) ** 3) * 260)}px at ${VIEW.w / 2}px ${VIEW.h / 2}px)` : undefined}}>
            <PatternBackdrop background={entry.app.background} frame={frame} />
          </div>
        ) : null}
        {setup > 0 ? (
          <div style={{
            position: "absolute", left: o.x + b.x, top: o.y + b.y, width: b.w, height: b.h, backgroundImage: `url(${grid})`, imageRendering: "pixelated",
            clipPath: setup < 1 ? `inset(0 ${Math.round((1 - setup) * 100)}% 0 0)` : undefined,
          }} />
        ) : null}
        <OfficeStage assets={assets} map={map} frame={frame} camera={camera} build={plan.build} />
        <Rooms plan={plan} map={map} frame={frame} />
        {ghost && ghostStyle && ghostAt0 ? (
          <>
            <svg width={VIEW.w} height={VIEW.h} style={{position: "absolute", left: 0, top: 0}} shapeRendering="crispEdges">
              <polygon points={footprint(ghost.tx, ghost.ty, ghost.w, ghost.h)} fill={C.gold} fillOpacity={0.2} stroke={C.gold} strokeWidth={1} />
            </svg>
            <div style={{...ghostStyle, left: o.x + Math.round(ghostAt0.x), top: o.y + Math.round(ghostAt0.y) - DROP, opacity: 0.6}} />
          </>
        ) : null}
        {plan.events.map((e, i) => {
          if (e.kind !== "land" || frame < e.at || frame >= e.at + 12) return null;
          const f = map.furniture[e.uids[0]];
          const p = tileToScreen(f.tx + f.w / 2, f.ty + f.h / 2);
          return <DustPuff key={i} at={e.at} x={o.x + p.x} y={o.y + p.y} count={6} duration={12} speed={1.4} seed={`${office}-${i}`} />;
        })}
        {frame >= plan.done && frame < plan.done + 16 ? (
          <PixelBurst at={plan.done} x={VIEW.w / 2} y={VIEW.h / 2 - 20} count={18} duration={16} speed={4} seed={`${office}-done`} />
        ) : null}
      </div>
      <Panel assets={assets} plan={plan} frame={frame} />
      {click ? <RingPulse at={click.at} x={click.path[0].x} y={click.path[0].y} duration={8} radius={10} thickness={1} color={C.gold} /> : null}
      <Bitmap rows={CURSOR} ink={CURSOR_INK} x={Math.round(cursor.x) + (cursor.pressed ? 1 : 0)} y={Math.round(cursor.y) + (cursor.pressed ? 1 : 0)} />
    </div>
  );
}
