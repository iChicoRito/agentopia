import { useState } from "react";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { ASSETS, FLOORS, WALL_THEMES, assetById, wallPieces } from "./catalog";
import { useSandbox } from "./store";
import { Thumb } from "./Thumb";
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

const gidOf = (asset: CatalogAsset): number => firstView(asset)?.view.parts[0]?.gid ?? 0;

type TileProps = {
  gid: number;
  label: string;
  footprint: string;
  active: boolean;
  legacy: boolean;
  onClick(): void;
};

/** One swatch: its thumbnail, its label, and a tooltip with the footprint. */
function TileButton({ gid, label, footprint, active, legacy, onClick }: TileProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant={active ? "default" : "ghost"}
            aria-pressed={active}
            aria-label={`${label}, ${footprint}`}
            onClick={onClick}
            className="h-auto min-w-0 flex-col items-start gap-1 px-1.5 py-1.5 text-left"
          />
        }
      >
        <Thumb gid={gid} />
        <span className={`w-full truncate text-xs ${legacy && !active ? "text-muted-foreground" : ""}`}>{label}</span>
      </TooltipTrigger>
      <TooltipContent>
        {label} · {footprint}
        {legacy ? " · Legacy" : ""}
      </TooltipContent>
    </Tooltip>
  );
}

/** The right-hand column: floors, walls, and every placeable asset, plus the paint and legacy switches. */
export function AssetPanel() {
  const tool = useSandbox((s) => s.tool);
  const setTool = useSandbox((s) => s.setTool);
  const office = useSandbox((s) => s.office);
  const [tab, setTab] = useState<CategoryId>("floors");
  const [windowed, setWindowed] = useState(false);
  const [showLegacy, setShowLegacy] = useState(false);

  const shown = (legacy: boolean) => showLegacy || !legacy;
  const assets = ASSETS.filter((a) => a.category === tab && shown(a.legacy));
  const themes = WALL_THEMES.filter((w) => shown(w.legacy));

  /** Counts include legacy only while it is shown, so the tab does not promise hidden items. */
  const count = (id: CategoryId) => {
    if (id === "floors") return FLOORS.length;
    const own = ASSETS.filter((a) => a.category === id && shown(a.legacy)).length;
    return id === "walls" ? own + themes.length : own;
  };

  const isActive = (id: string) => isSwatchActive(tool, id);

  // The paint strip stays up for both the place and paint tools; under paint it also marks the active finish.
  const picked = tool.kind === "place" || tool.kind === "paint" ? assetById(tool.asset) : undefined;
  const family = picked?.family ?? null;
  // Under place the active asset is left out; under paint it stays, so the strip shows which finish is armed.
  const variants = family
    ? ASSETS.filter((a) => a.family === family && shown(a.legacy) && (tool.kind === "paint" || a.id !== picked?.id))
    : [];
  // A family member already standing in the office: the strip then repaints rather than places.
  const repaintable = family !== null && (office?.assets ?? []).some((a) => assetById(a.asset)?.family === family);

  return (
    <aside aria-label="Assets" className="flex w-60 min-h-0 shrink-0 flex-col border-l border-border bg-card">
      <header className="border-b border-border p-2">
        <h2 className="mb-1.5 text-sm font-semibold text-foreground">Assets</h2>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Asset categories">
          {TABS.map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tab === t.id ? "default" : "ghost"}
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              title={`${t.label} (${count(t.id)})`}
              className="px-1"
            >
              {t.label}
            </Button>
          ))}
        </div>
      </header>

      {family && variants.length > 0 && (
        <div className="border-b border-border px-2 py-1.5">
          <p className="text-[11px] text-muted-foreground">
            {tool.kind === "paint" || repaintable ? `Click a placed ${FAMILY_WORDS[family] ?? family} to repaint it` : `Swap for another ${FAMILY_WORDS[family] ?? family}`}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {variants.map((v) => (
              <Tooltip key={v.id}>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant={isVariantActive(tool, v.id) ? "default" : "ghost"}
                      aria-pressed={isVariantActive(tool, v.id)}
                      aria-label={v.label}
                      onClick={() => setTool(variantTool(tool, v.id, repaintable))}
                      className="p-1"
                    />
                  }
                >
                  <Thumb gid={gidOf(v)} />
                </TooltipTrigger>
                <TooltipContent>{v.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {tab === "floors" ? (
          <div className="grid grid-cols-2 gap-1">
            {FLOORS.map((f) => (
              <TileButton
                key={f.id}
                gid={f.gid}
                label={f.label}
                footprint="1×1"
                active={isActive(f.id)}
                legacy={f.legacy}
                onClick={() => setTool({ kind: "floor", material: f.id })}
              />
            ))}
          </div>
        ) : (
          <>
            {tab === "walls" && (
              <>
                <label className="mb-2 flex items-center justify-between gap-2 px-0.5 text-xs font-medium text-foreground">
                  Windows
                  <Switch checked={windowed} onCheckedChange={setWindowed} />
                </label>
                <div className="mb-2 grid grid-cols-2 gap-1">
                  {themes.map((w) => (
                    <TileButton
                      key={w.id}
                      gid={wallPieces(w.id)?.plain.sw ?? 0}
                      label={w.label}
                      footprint="1×1"
                      active={isActive(w.id)}
                      legacy={w.legacy}
                      onClick={() => setTool({ kind: "wall", theme: w.id, window: windowed })}
                    />
                  ))}
                </div>
              </>
            )}
            <div className="grid grid-cols-2 gap-1">
              {assets.map((a) => {
                const first = firstView(a);
                if (!first) return null;
                return (
                  <TileButton
                    key={a.id}
                    gid={gidOf(a)}
                    label={a.label}
                    footprint={`${first.view.w}×${first.view.h}`}
                    active={isActive(a.id)}
                    legacy={a.legacy}
                    onClick={() => setTool({ kind: "place", asset: a.id, facing: first.facing })}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>

      <footer className="border-t border-border p-2">
        <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground">
          Show legacy
          <Switch checked={showLegacy} onCheckedChange={setShowLegacy} />
        </label>
      </footer>
    </aside>
  );
}
