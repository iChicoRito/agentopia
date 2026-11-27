import { useRef, useState } from "react";
import { cn } from "cn";
import { Switch } from "../components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { ASSETS, FLOORS, WALL_THEMES, assetById, wallPieces } from "./catalog";
import { TAB_KEYS, TOOL_KEYS } from "./keys";
import { RoomsPanel } from "./RoomsPanel";
import { useSandbox } from "./store";
import { Thumb } from "./Thumb";
import { Kbd, pickTool } from "./ToolDock";
import type { CatalogAsset, CategoryId, Facing, Tool } from "./types";

const TABS: readonly { id: CategoryId; label: string }[] = [
  { id: "floors", label: "Floors" },
  { id: "walls", label: "Walls" },
  { id: "seating", label: "Seating" },
  { id: "furniture", label: "Furniture" },
  { id: "decor", label: "Decor" },
  { id: "equipment", label: "Equipment" },
];

/** Plain words for the paint hint; the ids alone would read badly ("half_wall"). */
const FAMILY_WORDS: Readonly<Record<string, string>> = {
  desk: "desk",
  half_wall: "partition",
  door: "door",
  front_wall: "low wall",
  board: "board",
  sign: "sign",
};

/** The tileset's order, so the first view is the one the panel shows and places. */
const FACING_ORDER: readonly Facing[] = ["sw", "se", "ne", "nw"];

/** The first view an asset has, preferring sw. Null for an asset with no views. */
function firstView(asset: CatalogAsset) {
  for (const facing of FACING_ORDER) {
    const view = asset.views[facing];
    if (view) return { facing, view };
  }
  return null;
}

/**
 * The tool a variant click arms. Mid-placement with nothing of that family placed yet it stays a placement, so the
 * ghost and the armed facing survive (W4's P4 finding). Once a piece of that family stands in the office, the click
 * arms the brush instead, which is how a placed finish gets repainted (prompt-08 Phase 5, item 6).
 */
export function variantTool(tool: Tool, asset: string, repaintable = false): Tool {
  return tool.kind === "place" && !repaintable ? { kind: "place", asset, facing: tool.facing } : { kind: "paint", asset };
}

/** A list swatch is pressed only while it arms placement — the same asset under the brush is the chip's job. */
export function isSwatchActive(tool: Tool, id: string): boolean {
  return (tool.kind === "place" && tool.asset === id) || (tool.kind === "floor" && tool.material === id) || (tool.kind === "wall" && tool.theme === id);
}

/** A variant chip is pressed only while the brush is armed with it, never for the asset being placed. */
export function isVariantActive(tool: Tool, id: string): boolean {
  return tool.kind === "paint" && tool.asset === id;
}

/** A click on the slot in hand puts it down (back to Select, prompt-09); any other slot arms `next`. */
export function slotTool(tool: Tool, id: string, next: Tool): Tool {
  return isSwatchActive(tool, id) ? { kind: "select" } : next;
}

const gidOf = (asset: CatalogAsset): number => firstView(asset)?.view.parts[0]?.gid ?? 0;

type SlotProps = {
  gid: number;
  label: string;
  footprint: string;
  active: boolean;
  legacy: boolean;
  onClick(): void;
};

/** One asset: a fixed square slot with the sprite centred, its footprint, and the label centred under it. */
function AssetSlot({ gid, label, footprint, active, legacy, onClick }: SlotProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-pressed={active}
            aria-label={`${label}, ${footprint}${legacy ? ", legacy" : ""}`}
            onClick={onClick}
            className={cn(
              "flex min-w-0 flex-col items-center gap-1.5 rounded-lg p-1.5 text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "bg-selected/15" : "hover:bg-muted/70",
            )}
          />
        }
      >
        <span
          className={cn(
            "relative grid size-18 shrink-0 place-items-center rounded-md bg-muted/70 ring-inset",
            active ? "ring-2 ring-selected-edge" : "ring-1 ring-foreground/5",
          )}
        >
          <Thumb gid={gid} fit={64} className={cn(legacy && !active && "opacity-60")} />
          {footprint !== "1×1" && (
            <span className="absolute top-1 right-1 rounded-sm bg-background/85 px-1 text-[10px] leading-4 font-medium text-muted-foreground tabular-nums">{footprint}</span>
          )}
        </span>
        <span className={cn("line-clamp-2 min-h-[2lh] w-full text-xs leading-tight text-balance", active ? "font-semibold text-foreground" : legacy ? "text-muted-foreground" : "text-foreground")}>
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {label} · {footprint}
        {legacy ? " · Legacy" : ""}
      </TooltipContent>
    </Tooltip>
  );
}

/** The right-hand column: floors, walls and every placeable asset in uniform slots, or the Rooms view. */
export function AssetPanel({ onUseLive, live }: { onUseLive(): void; live: boolean }) {
  const tool = useSandbox((s) => s.tool);
  const setTool = useSandbox((s) => s.setTool);
  const office = useSandbox((s) => s.office);
  const tab = useSandbox((s) => s.tab);
  const setTab = useSandbox((s) => s.setTab);
  const [windowed, setWindowed] = useState(() => useSandbox.getState().brush.wall.window);
  const [showLegacy, setShowLegacy] = useState(false);
  /** The asset tab to come back to from the Rooms view. */
  const lastCategory = useRef<CategoryId>("floors");
  if (tab !== "rooms") lastCategory.current = tab;
  const rooms = tab === "rooms";

  const shown = (legacy: boolean) => showLegacy || !legacy;
  const assets = rooms ? [] : ASSETS.filter((a) => a.category === tab && shown(a.legacy));
  const themes = WALL_THEMES.filter((w) => shown(w.legacy));
  const arm = (id: string, next: Tool) => setTool(slotTool(tool, id, next));

  // The paint strip stays up for both the place and paint tools; under paint it also marks the active finish.
  const picked = tool.kind === "place" || tool.kind === "paint" ? assetById(tool.asset) : undefined;
  const family = picked?.family ?? null;
  // Under place the active asset is left out; under paint it stays, so the strip shows which finish is armed.
  const variants = family
    ? ASSETS.filter((a) => a.family === family && shown(a.legacy) && (tool.kind === "paint" || a.id !== picked?.id))
    : [];
  // A family member already standing in the office: the strip then repaints rather than places.
  const repaintable = family !== null && (office?.assets ?? []).some((a) => assetById(a.asset)?.family === family);

  const showAssets = () => {
    // Leaving the Rooms view puts the room tool down, so a drag on the office no longer draws a room.
    if (tool.kind === "room") setTool({ kind: "select" });
    setTab(lastCategory.current);
  };

  return (
    <aside aria-label="Assets and rooms" className="flex w-60 min-h-0 shrink-0 flex-col border-l border-border bg-card">
      <header className="grid gap-2 border-b border-border p-2">
        <div role="group" aria-label="Panel" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(
            [
              { id: "assets", label: "Assets", on: !rooms, onClick: showAssets },
              { id: "rooms", label: "Rooms", on: rooms, onClick: () => pickTool("room") },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.on}
              data-tour={v.id === "rooms" ? "rooms-switch" : undefined}
              aria-keyshortcuts={v.id === "rooms" ? TOOL_KEYS.room : undefined}
              onClick={v.onClick}
              className={cn(
                "flex h-7 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                v.on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v.label}
              {v.id === "rooms" && <Kbd className="bg-foreground/8 text-muted-foreground">{TOOL_KEYS.room}</Kbd>}
            </button>
          ))}
        </div>
        {!rooms && (
          <div className="grid grid-cols-3 gap-1" role="group" aria-label="Asset categories" data-tour="asset-tabs">
            {TABS.map((t) => {
              const key = String(TAB_KEYS.indexOf(t.id) + 1);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tab === t.id}
                  aria-keyshortcuts={key}
                  // The key goes in the tooltip: a badge on the button crowds "Equipment" in a third of 240 px.
                  title={`${t.label} (${key})`}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "h-7 rounded-md px-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    tab === t.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {rooms ? (
        <RoomsPanel onUseLive={onUseLive} live={live} />
      ) : (
        <>
          {family && variants.length > 0 && (
            <div className="border-b border-border px-2 py-2">
              <p className="px-0.5 text-[11px] text-muted-foreground">
                {tool.kind === "paint" || repaintable ? `Click a placed ${FAMILY_WORDS[family] ?? family} to repaint it` : `Swap for another ${FAMILY_WORDS[family] ?? family}`}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {variants.map((v) => {
                  const on = isVariantActive(tool, v.id);
                  return (
                    <Tooltip key={v.id}>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            aria-pressed={on}
                            aria-label={v.label}
                            onClick={() => setTool(variantTool(tool, v.id, repaintable))}
                            className={cn(
                              "grid size-12 place-items-center rounded-md bg-muted/70 ring-inset transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                              on ? "ring-2 ring-selected-edge" : "ring-1 ring-foreground/5 hover:bg-muted",
                            )}
                          />
                        }
                      >
                        <Thumb gid={gidOf(v)} fit={44} />
                      </TooltipTrigger>
                      <TooltipContent>{v.label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto p-2" data-tour="asset-grid">
            {tab === "walls" && (
              <label className="mb-2 flex items-center justify-between gap-2 px-1 text-xs font-medium text-foreground">
                Windows
                <Switch checked={windowed} onCheckedChange={setWindowed} />
              </label>
            )}
            <div className="grid grid-cols-2 gap-1">
              {tab === "floors" &&
                FLOORS.map((f) => (
                  <AssetSlot key={f.id} gid={f.gid} label={f.label} footprint="1×1" active={isSwatchActive(tool, f.id)} legacy={f.legacy} onClick={() => arm(f.id, { kind: "floor", material: f.id })} />
                ))}
              {tab === "walls" &&
                themes.map((w) => (
                  <AssetSlot
                    key={w.id}
                    gid={wallPieces(w.id)?.plain.sw ?? 0}
                    label={`${w.label} wall`}
                    footprint="1×1"
                    active={isSwatchActive(tool, w.id)}
                    legacy={w.legacy}
                    onClick={() => arm(w.id, { kind: "wall", theme: w.id, window: windowed })}
                  />
                ))}
              {assets.map((a) => {
                const first = firstView(a);
                if (!first) return null;
                return (
                  <AssetSlot
                    key={a.id}
                    gid={gidOf(a)}
                    label={a.label}
                    footprint={`${first.view.w}×${first.view.h}`}
                    active={isSwatchActive(tool, a.id)}
                    legacy={a.legacy}
                    onClick={() => arm(a.id, { kind: "place", asset: a.id, facing: first.facing })}
                  />
                );
              })}
            </div>
          </div>

          <footer className="border-t border-border p-2">
            <label className="flex items-center justify-between gap-2 px-1 text-xs font-medium text-foreground">
              Show legacy
              <Switch checked={showLegacy} onCheckedChange={setShowLegacy} />
            </label>
          </footer>
        </>
      )}
    </aside>
  );
}
