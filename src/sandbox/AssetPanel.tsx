import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Armchair, BrickWall, Check, ChevronDown, Flower2, Grid2x2, LampDesk, Monitor, Wallpaper, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Switch } from "../components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { ACTIVE_LOGO_THEME, AGENTOPIA_PATTERN, BACKGROUND_VARIANTS, DEFAULT_BACKGROUND, MOTIONS, PARTICLES_DEFAULT, PARTICLES_MAX, PARTICLES_MIN, PATTERNS, tileRgba, tintById, TINTS, type Background, type Pattern, type Tint } from "../office/backgrounds";
import { playSandbox } from "../sound/sandbox";
import { useLogoTheme } from "../store/logoTheme";
import { LOGO_THEMES, THEME_GROUPS } from "../ui/logo/logoCore";
import { logoMarkURL } from "../ui/logo/logoMark";
import { playThemeStinger } from "../ui/logo/stingers";
import { ASSETS, FLOORS, WALL_THEMES, assetById, floorById, wallPieces } from "./catalog";
import { TAB_KEYS, TOOL_KEYS } from "./keys";
import { RoomsPanel } from "./RoomsPanel";
import { useSandbox } from "./store";
import { Thumb } from "./Thumb";
import { Kbd, pickTool } from "./ToolDock";
import type { CatalogAsset, Facing, PanelTab, Tool } from "./types";

const TABS: readonly { id: PanelTab; label: string; Icon: LucideIcon }[] = [
  { id: "floors", label: "Floors", Icon: Grid2x2 },
  { id: "walls", label: "Walls", Icon: BrickWall },
  { id: "seating", label: "Seating", Icon: Armchair },
  { id: "furniture", label: "Furniture", Icon: LampDesk },
  { id: "decor", label: "Decor", Icon: Flower2 },
  { id: "equipment", label: "Equipment", Icon: Monitor },
  { id: "background", label: "Background", Icon: Wallpaper },
];

/** Plain words for the paint hint; the ids alone would read badly ("half_wall"). */
const FAMILY_WORDS: Readonly<Record<string, string>> = {
  desk: "desk",
  half_wall: "partition",
  half_wall_corner: "partition corner",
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

/** The Walls tab's accordion groups, in panel order. Wallpapers hold themes; every other group holds pieces. */
const WALL_GROUPS = [
  { id: "wallpapers", label: "Wallpapers" },
  { id: "walls", label: "Walls" },
  { id: "doors", label: "Doors" },
  { id: "corners", label: "Corners" },
  { id: "others", label: "Others" },
] as const;
type WallGroupId = (typeof WALL_GROUPS)[number]["id"];
type WallAssetGroupId = Exclude<WallGroupId, "wallpapers">;

/**
 * The accordion group a placeable wall piece goes in. The tileset's family names it; a full-height piece carries only
 * its fitting, and the entrance and the old glass doors carry neither, so their ids say it. Anything else is Others.
 * Wallpapers are themes, never assets, so this never returns "wallpapers".
 */
export function wallGroupOf(a: CatalogAsset): WallAssetGroupId {
  if (a.family === "half_wall_corner" || a.fitting?.kind === "corner") return "corners";
  if (a.family === "door" || a.fitting?.kind === "door" || a.id === "entrance_door" || a.id.startsWith("door_")) return "doors";
  if (a.family === "half_wall" || a.fitting?.kind === "partition") return "walls";
  return "others";
}

/** The wall pieces under each asset group, in the order they were given. */
export function wallGroupsOf(assets: readonly CatalogAsset[]): Record<WallAssetGroupId, CatalogAsset[]> {
  const out: Record<WallAssetGroupId, CatalogAsset[]> = { walls: [], doors: [], corners: [], others: [] };
  for (const a of assets) out[wallGroupOf(a)].push(a);
  return out;
}

/** The floor a wall style is paired with, read from the pieces the art tool made for it. */
function themeFloorLabel(theme: string): string | undefined {
  const fitting = ASSETS.find((a) => a.fitting?.theme === theme)?.fitting;
  return fitting ? floorById(fitting.floor)?.label : undefined;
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

/**
 * One card in the panel's grids. "hand": the asset in hand, in the builder's warm accent, like the tool in hand.
 * "chosen": the background in use, in the neutral brand edge the office dialog uses for a choice.
 */
const cardClass = (active: boolean, tone: "hand" | "chosen") =>
  cn(
    "flex min-w-0 flex-col gap-1 rounded-lg border p-1 pb-1.5 text-center transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
    !active && "border-transparent hover:border-border hover:bg-muted/60",
    active && tone === "hand" && "border-selected-edge bg-selected/12 ring-1 ring-selected-edge",
    active && tone === "chosen" && "border-brand bg-brand/7 ring-1 ring-brand",
  );

type SlotProps = {
  gid: number;
  label: string;
  footprint: string;
  active: boolean;
  legacy: boolean;
  floorLabel?: string;
  onClick(): void;
};

/** One card in the panel's grids, with the id it arms. */
type Slot = SlotProps & { id: string };

/** A labelled run of cards. Only the Walls tab has more than one. */
type SlotGroup = { label: string | null; slots: Slot[] };

/** One asset: a square tile with the sprite centred and its footprint, and the name under it in two lines at most. */
function AssetSlot({ gid, label, footprint, active, legacy, floorLabel, onClick }: SlotProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button type="button" aria-pressed={active} aria-label={`${label}, ${footprint}${legacy ? ", legacy" : ""}`} onClick={onClick} className={cardClass(active, "hand")} />
        }
      >
        <span className="relative grid aspect-square place-items-center rounded-md bg-muted/70">
          <Thumb gid={gid} fit={64} className={cn(legacy && !active && "opacity-60")} />
          {footprint !== "1×1" && (
            <span className="absolute top-1 right-1 rounded-sm bg-background/85 px-1 text-[10px] leading-4 font-medium text-muted-foreground tabular-nums">{footprint}</span>
          )}
        </span>
        <span className={cn("line-clamp-2 min-h-[2lh] px-0.5 text-[11px] leading-tight", active ? "font-semibold text-foreground" : legacy ? "text-muted-foreground" : "text-foreground")}>
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {label} · {footprint}
        {legacy ? " · Legacy" : ""}
        {floorLabel && <div>Pairs with {floorLabel} flooring</div>}
      </TooltipContent>
    </Tooltip>
  );
}

/** One Walls accordion group: a heading that opens and closes its run of cards. */
type WallAccordionGroup = { id: WallGroupId; label: string; slots: Slot[] };

/** The Walls tab's collapsible groups. Every group starts open, so the tab looks as it did before the accordion. */
function WallAccordion({ groups }: { groups: readonly WallAccordionGroup[] }) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<WallGroupId>>(() => new Set());
  const toggle = (id: WallGroupId) => {
    const open = collapsed.has(id);
    playSandbox(open ? "toggle-on" : "toggle-off");
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (open) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  return (
    <div className="grid gap-3">
      {groups.map((group) => {
        const open = !collapsed.has(group.id);
        const contentId = `wall-group-${group.id}`;
        return (
          <section key={group.id} className="grid gap-1.5">
            <h4>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={contentId}
                onClick={() => toggle(group.id)}
                className="flex w-full items-center gap-1.5 rounded-md px-0.5 py-1 text-left text-xs font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <ChevronDown aria-hidden className={cn("size-3.5 shrink-0 transition-transform", !open && "-rotate-90")} />
                <span className="flex-1">{group.label}</span>
                <span className="tabular-nums">{group.slots.length}</span>
              </button>
            </h4>
            <div id={contentId} className={cn("grid grid-cols-3 gap-1.5", !open && "hidden")}>
              {group.slots.map(({ id, ...s }) => (
                <AssetSlot key={id} {...s} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** The right-hand column: floors, walls and every placeable asset in uniform cards, the background, or the Rooms view. */
export function AssetPanel({ onUseLive, live }: { onUseLive?: () => void; live: boolean }) {
  const tool = useSandbox((s) => s.tool);
  const setTool = useSandbox((s) => s.setTool);
  const office = useSandbox((s) => s.office);
  const tab = useSandbox((s) => s.tab);
  const setTab = useSandbox((s) => s.setTab);
  const [windowed, setWindowed] = useState(() => useSandbox.getState().brush.wall.window);
  const [showLegacy, setShowLegacy] = useState(false);
  /** The panel tab to come back to from the Rooms view. */
  const lastCategory = useRef<PanelTab>("floors");
  if (tab !== "rooms") lastCategory.current = tab;
  const rooms = tab === "rooms";
  const category = TABS.find((t) => t.id === tab) ?? TABS[0];

  const shown = (legacy: boolean) => showLegacy || !legacy;
  const arm = (id: string, next: Tool) => {
    setTool(slotTool(tool, id, next));
    playSandbox("asset-pick");
  };

  /** One card: the asset's first view, named, with the floor its wall piece is paired with. */
  const slotOf = (a: CatalogAsset): Slot | null => {
    const first = firstView(a);
    if (!first) return null;
    return {
      id: a.id, gid: gidOf(a), label: a.label, footprint: `${first.view.w}×${first.view.h}`,
      active: isSwatchActive(tool, a.id), legacy: a.legacy,
      floorLabel: a.fitting ? floorById(a.fitting.floor)?.label : undefined,
      onClick: () => arm(a.id, { kind: "place", asset: a.id, facing: first.facing }),
    };
  };
  const assetSlots = ASSETS.filter((a) => a.category === tab && shown(a.legacy)).flatMap((a) => slotOf(a) ?? []);

  // The Walls tab groups its cards into the accordion, so wallpapers, walls, doors, corners and the rest never mix.
  const wallGroups: WallAccordionGroup[] =
    tab === "walls"
      ? (() => {
          const byGroup = wallGroupsOf(ASSETS.filter((a) => a.category === "walls" && shown(a.legacy)));
          return WALL_GROUPS.flatMap(({ id, label }) => {
            const slots =
              id === "wallpapers"
                ? WALL_THEMES.filter((w) => shown(w.legacy)).map((w) => ({
                    id: w.id,
                    gid: wallPieces(w.id)?.plain.sw ?? 0,
                    label: `${w.label} wall`,
                    footprint: "1×1",
                    active: isSwatchActive(tool, w.id),
                    legacy: w.legacy,
                    floorLabel: themeFloorLabel(w.id),
                    onClick: () => arm(w.id, { kind: "wall", theme: w.id, window: windowed }),
                  }))
                : byGroup[id]
                    // Current pieces first and legacy last, in the catalog's order inside each run.
                    .sort((a, b) => Number(a.legacy) - Number(b.legacy))
                    .flatMap((a) => slotOf(a) ?? []);
            return slots.length > 0 ? [{ id, label, slots }] : [];
          });
        })()
      : [];
  const slots: Slot[] =
    tab === "floors"
      ? FLOORS.map((f) => ({ id: f.id, gid: f.gid, label: f.label, footprint: "1×1", active: isSwatchActive(tool, f.id), legacy: f.legacy, onClick: () => arm(f.id, { kind: "floor", material: f.id }) }))
      : tab === "walls"
        ? wallGroups.flatMap((g) => g.slots)
        : assetSlots;
  const groups: readonly SlotGroup[] = [{ label: null, slots }];
  // The Legacy switch shows only where it changes the list.
  const hasLegacy =
    (tab === "walls" && WALL_THEMES.some((w) => w.legacy)) ||
    (tab !== "floors" && tab !== "background" && ASSETS.some((a) => a.category === tab && a.legacy));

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
    playSandbox("tab");
  };

  return (
    <aside aria-label="Assets and rooms" className="flex w-72 min-h-0 shrink-0 flex-col border-l border-border bg-card">
      <header className="grid gap-2.5 border-b border-border p-3">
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
                "flex h-8 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                v.on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v.label}
              {v.id === "rooms" && <Kbd className="bg-foreground/8 text-muted-foreground">{TOOL_KEYS.room}</Kbd>}
            </button>
          ))}
        </div>
        {!rooms && (
          <div className="grid grid-cols-7 gap-0.5" role="group" aria-label="Panel tabs" data-tour="asset-tabs">
            {TABS.map((t) => {
              const key = String(TAB_KEYS.indexOf(t.id) + 1);
              const on = tab === t.id;
              return (
                <Tooltip key={t.id}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={t.label}
                        aria-keyshortcuts={key}
                        onClick={() => {
                          setTab(t.id);
                          playSandbox("tab");
                        }}
                        className={cn(
                          "grid h-9 place-items-center rounded-md transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      />
                    }
                  >
                    <t.Icon aria-hidden className="size-[18px]" strokeWidth={on ? 2.1 : 1.75} />
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {t.label}
                    <Kbd className="bg-background/20">{key}</Kbd>
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        )}
      </header>

      {rooms ? (
        <RoomsPanel onUseLive={onUseLive} live={live} />
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-2 px-3 pt-2.5 pb-2">
            <h3 className="flex min-w-0 items-baseline gap-1.5 text-sm font-semibold text-foreground">
              {category.label}
              {tab !== "background" && <span className="text-xs font-normal text-muted-foreground tabular-nums">{slots.length}</span>}
            </h3>
            <div className="flex shrink-0 items-center gap-3">
              {tab === "walls" && (
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                  Windows
                  <Switch
                    checked={windowed}
                    sound={false}
                    onCheckedChange={(on) => {
                      setWindowed(on);
                      playSandbox(on ? "toggle-on" : "toggle-off");
                    }}
                  />
                </label>
              )}
              {hasLegacy && (
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                  Legacy
                  <Switch
                    checked={showLegacy}
                    sound={false}
                    onCheckedChange={(on) => {
                      setShowLegacy(on);
                      playSandbox(on ? "toggle-on" : "toggle-off");
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {tab !== "background" && family && variants.length > 0 && (
            <div className="mx-3 mb-2 rounded-lg border border-border bg-muted/30 p-2">
              <p className="text-[11px] leading-snug text-muted-foreground">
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
                            onClick={() => {
                              setTool(variantTool(tool, v.id, repaintable));
                              playSandbox("asset-pick");
                            }}
                            className={cn(
                              "grid size-11 place-items-center rounded-md bg-muted/70 ring-inset transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                              on ? "ring-2 ring-selected-edge" : "ring-1 ring-foreground/5 hover:bg-muted",
                            )}
                          />
                        }
                      >
                        <Thumb gid={gidOf(v)} fit={40} />
                      </TooltipTrigger>
                      <TooltipContent>{v.label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3" data-tour="asset-grid">
            {tab === "background" ? (
              <BackgroundPicker />
            ) : slots.length > 0 ? (
              tab === "walls" ? (
                <WallAccordion groups={wallGroups} />
              ) : (
                <div className="grid gap-4">
                  {groups.map((group) => (
                    <div key={group.label ?? "all"} className="grid gap-1.5">
                      {group.label && (
                        <h4 className="flex items-baseline gap-1.5 px-0.5 text-xs font-medium text-muted-foreground">
                          {group.label}
                          <span className="tabular-nums">{group.slots.length}</span>
                        </h4>
                      )}
                      <div className="grid grid-cols-3 gap-1.5">
                        {group.slots.map(({ id, ...s }) => (
                          <AssetSlot key={id} {...s} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <p className="px-1 py-6 text-center text-sm text-muted-foreground">Nothing here without legacy art. Turn on Legacy to see it.</p>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

/** Swatch size in art pixels: at 2 CSS px per art pixel it fills a card in the three-column grid. */
const SWATCH = { w: 38, h: 26 };

/** Per pattern, the swatch window that shows the most of it: a sparse tile (stars, bubbles) would otherwise show empty sky. */
const swatchOffsets = new Map<string, readonly [number, number]>();
function swatchOffset(p: Pattern): readonly [number, number] {
  const known = swatchOffsets.get(p.id);
  if (known) return known;
  const px = p.paint(0);
  let best: readonly [number, number] = [0, 0];
  let most = -1;
  for (let oy = 0; oy < p.h; oy += 2) {
    for (let ox = 0; ox < p.w; ox += 2) {
      let n = 0;
      for (let y = 0; y < SWATCH.h; y++) for (let x = 0; x < SWATCH.w; x++) if (px[((oy + y) % p.h) * p.w + ((ox + x) % p.w)] > 1) n++;
      if (n > most) [most, best] = [n, [ox, oy]];
    }
  }
  swatchOffsets.set(p.id, best);
  return best;
}

/** A pattern's first frame tiled over a small canvas, in the tint in use. */
function PatternSwatch({ pattern, tint }: { pattern: Pattern; tint: Tint }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = new ImageData(tileRgba(pattern, tint, 0), pattern.w, pattern.h);
    const [ox, oy] = swatchOffset(pattern);
    for (let y = -oy; y < SWATCH.h; y += pattern.h) for (let x = -ox; x < SWATCH.w; x += pattern.w) ctx.putImageData(img, x, y);
  }, [pattern, tint]);
  return <canvas ref={ref} width={SWATCH.w} height={SWATCH.h} aria-hidden className="block aspect-[38/26] w-full rounded-md [image-rendering:pixelated]" />;
}

/** A labelled group of small choices under the pattern grid. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

const BACKGROUND_SECTIONS = [
  { id: "patterns", label: "Patterns" },
  { id: "themes", label: "Logo themes" },
] as const;
type BackgroundSection = (typeof BACKGROUND_SECTIONS)[number]["id"];

/** The logo themes in panel order as two captioned groups (Classic, Agentopia Office); an unknown id is dropped. */
export function logoThemeGroups(): { label: string; themes: { id: string; label: string }[] }[] {
  const labelOf = new Map(LOGO_THEMES.map((t) => [t.id, t.label]));
  const group = (label: string, ids: readonly string[]) => ({
    label,
    themes: ids.flatMap((id) => (labelOf.has(id) ? [{ id, label: labelOf.get(id)! }] : [])),
  });
  return [group("Classic", THEME_GROUPS.classic), group("Agentopia Office", THEME_GROUPS.office)];
}

/**
 * The Background tab (prompt-10): the animated pattern around the office, its colour and its speed, or an Agentopia
 * logo-theme gradient with its particles. Each pick changes the office, so it saves with it; the section switch is only
 * a view.
 */
function BackgroundPicker() {
  const current = useSandbox((s) => s.office?.background) ?? DEFAULT_BACKGROUND;
  const setBackground = useSandbox((s) => s.setBackground);
  const activeLogoTheme = useLogoTheme((s) => s.theme);
  const pick = (patch: Partial<Background>) => setBackground({ ...current, ...patch });
  const tint = tintById(current.tint);
  const plain = current.pattern === "none";
  const agentopia = current.pattern === AGENTOPIA_PATTERN;
  const activeThemeOn = agentopia && current.theme === ACTIVE_LOGO_THEME;
  const activeThemeLabel = LOGO_THEMES.find((t) => t.id === activeLogoTheme)?.label ?? activeLogoTheme;
  const particles = current.particles ?? PARTICLES_DEFAULT;
  const themeMarks = useMemo(() => new Map(LOGO_THEMES.map((t) => [t.id, logoMarkURL(t.id, 56, 40)])), []);
  const activeMark = useMemo(() => logoMarkURL(activeLogoTheme, 56, 40), [activeLogoTheme]);
  const groups = useMemo(() => logoThemeGroups(), []);
  const flatThemes = useMemo(() => groups.flatMap((g) => g.themes), [groups]);
  const themeIndex = useMemo(() => new Map(flatThemes.map((t, i) => [t.id, i])), [flatThemes]);
  const variant = current.variant ?? "gradient";
  const themeRowClass = (on: boolean) =>
    cn(
      "flex w-full items-center gap-2.5 rounded-lg border px-2 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      on ? "border-brand bg-brand/7 ring-1 ring-brand" : "border-transparent hover:border-border hover:bg-muted/60",
    );
  /** Arrow keys move through the theme radios and choose the one they land on, as a radiogroup does. */
  const moveTheme = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    const rows = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    if (!rows?.length) return;
    const next = rows[(index + step + rows.length) % rows.length];
    next.focus();
    next.click();
  };
  /** Plays the theme's stinger over the editor canvas only; the pick is applied at its cut. */
  const pickTheme = (theme: string, commit: () => void) => {
    const host = document.querySelector<HTMLElement>('[data-tour="canvas"]');
    if (!host) return commit();
    void playThemeStinger(host, theme, commit);
  };
  const [section, setSection] = useState<BackgroundSection>(agentopia ? "themes" : "patterns");
  const shownAgentopia = useRef(agentopia);
  // Opens on the current background's section and follows it when it changes elsewhere (undo, opening another office).
  useEffect(() => {
    if (shownAgentopia.current === agentopia) return;
    shownAgentopia.current = agentopia;
    setSection(agentopia ? "themes" : "patterns");
  }, [agentopia]);

  const showSection = (next: BackgroundSection) => {
    if (next === section) return;
    playSandbox("tab");
    setSection(next);
  };

  return (
    <div className="grid gap-5">
      <div role="radiogroup" aria-label="Background sections" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {BACKGROUND_SECTIONS.map((s) => {
          const on = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              data-section={s.id}
              onClick={() => showSection(s.id)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                const next: BackgroundSection = section === "patterns" ? "themes" : "patterns";
                showSection(next);
                e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-section="${next}"]`)?.focus();
              }}
              className={cn(
                "flex h-8 items-center justify-center rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {section === "patterns" ? (
        <>
          <div role="group" aria-label="Patterns" className="grid grid-cols-3 gap-1.5">
            <button type="button" aria-pressed={plain} onClick={() => pick({ pattern: "none" })} className={cardClass(plain, "chosen")}>
              <span aria-hidden className="block aspect-[38/26] w-full rounded-md bg-office-backdrop" />
              <span className={cn("truncate px-0.5 text-[11px] leading-tight", plain ? "font-semibold" : "")}>None</span>
            </button>
            {PATTERNS.map((p) => {
              const on = current.pattern === p.id;
              return (
                <button key={p.id} type="button" aria-pressed={on} onClick={() => pick({ pattern: p.id })} className={cardClass(on, "chosen")}>
                  <PatternSwatch pattern={p} tint={tint} />
                  <span className={cn("truncate px-0.5 text-[11px] leading-tight", on ? "font-semibold" : "")}>{p.label}</span>
                </button>
              );
            })}
          </div>

          {!agentopia && (
            <Field label="Colour">
              <div className="grid grid-cols-7 gap-1.5">
                {TINTS.map((t) => {
                  const on = current.tint === t.id;
                  return (
                    <Tooltip key={t.id}>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            aria-pressed={on}
                            aria-label={t.label}
                            disabled={plain}
                            onClick={() => pick({ tint: t.id })}
                            className={cn(
                              "relative grid aspect-square place-items-center rounded-md border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
                              on ? "border-brand ring-1 ring-brand" : "border-foreground/10 hover:border-foreground/40",
                            )}
                            style={{ background: t.colors[0] }}
                          />
                        }
                      >
                        <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: t.colors[3], outline: `2px solid ${t.colors[2]}` }} />
                      </TooltipTrigger>
                      <TooltipContent>{t.label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </Field>
          )}

          {!agentopia && (
            <Field label="Motion">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {MOTIONS.map((m) => {
                  const on = current.motion === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      disabled={plain}
                      onClick={() => pick({ motion: m.id })}
                      className={cn(
                        "h-7 rounded-md text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                        on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </Field>
          )}

          <p className="text-xs leading-snug text-muted-foreground">
            {plain
              ? "Pick a pattern to choose its colour and motion. It fills the space around the office, never the floor."
              : "It fills the space around the office, never the floor. With animation effects off in Windows it stays still."}
          </p>
        </>
      ) : (
        <>
          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Agentopia</span>
            <div role="radiogroup" aria-label="Logo themes" className="grid gap-1">
              <button
                type="button"
                role="radio"
                aria-checked={activeThemeOn}
                tabIndex={activeThemeOn || !agentopia ? 0 : -1}
                onClick={() => {
                  if (activeThemeOn) return;
                  pickTheme(activeLogoTheme, () => pick({ pattern: AGENTOPIA_PATTERN, theme: ACTIVE_LOGO_THEME }));
                }}
                onKeyDown={(e) => moveTheme(e, 0)}
                className={themeRowClass(activeThemeOn)}
              >
                <img src={activeMark} alt="" width={56} height={40} className="h-10 w-14 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-xs leading-tight", activeThemeOn && "font-semibold")}>Active logo theme</span>
                  <span className="block text-[10px] leading-tight text-muted-foreground">{activeThemeLabel}</span>
                </span>
                {activeThemeOn && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
              </button>
              {groups.map((group) => (
                <Fragment key={group.label}>
                  <span className="px-0.5 pt-1 text-xs font-medium text-muted-foreground">{group.label}</span>
                  {group.themes.map((t) => {
                    const on = agentopia && current.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        tabIndex={on ? 0 : -1}
                        onClick={() => {
                          if (on) return;
                          pickTheme(t.id, () => pick({ pattern: AGENTOPIA_PATTERN, theme: t.id }));
                        }}
                        onKeyDown={(e) => moveTheme(e, (themeIndex.get(t.id) ?? 0) + 1)}
                        className={themeRowClass(on)}
                      >
                        <img src={themeMarks.get(t.id)} alt="" width={56} height={40} className="h-10 w-14 shrink-0 rounded-md" />
                        <span className={cn("min-w-0 flex-1 text-xs leading-snug", on && "font-semibold")}>{t.label}</span>
                        {on && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>

          <Field label="Backdrop">
            <div role="radiogroup" aria-label="Backdrop" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              {BACKGROUND_VARIANTS.map((v) => {
                const on = variant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on ? 0 : -1}
                    data-variant={v.id}
                    disabled={!agentopia}
                    onClick={() => pick({ variant: v.id })}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                      e.preventDefault();
                      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
                      const next = BACKGROUND_VARIANTS[(BACKGROUND_VARIANTS.findIndex((x) => x.id === variant) + step + BACKGROUND_VARIANTS.length) % BACKGROUND_VARIANTS.length];
                      pick({ variant: next.id });
                      e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-variant="${next.id}"]`)?.focus();
                    }}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                      on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <label className="grid gap-1">
            <span className="flex items-center justify-between px-0.5 text-xs font-medium text-muted-foreground">
              <span>Particles</span>
              <span className="tabular-nums">{particles === 0 ? "Off" : `${Math.round(particles * 100)}%`}</span>
            </span>
            <input
              type="range"
              min={PARTICLES_MIN}
              max={PARTICLES_MAX}
              step={0.1}
              value={particles}
              disabled={!agentopia}
              aria-label="Particles"
              aria-valuetext={particles === 0 ? "Off" : `${Math.round(particles * 100)}%`}
              onChange={(e) => pick({ particles: Number(e.target.value) })}
              className="w-full accent-primary disabled:opacity-50"
            />
          </label>
          {!agentopia && <p className="text-xs leading-snug text-muted-foreground">Pick a logo theme first</p>}

          <p className="text-xs leading-snug text-muted-foreground">
            The logo theme's gradient or scene, its floating particles, and a sparkle where you click. It fills the space around the office, never the floor.
          </p>
        </>
      )}
    </div>
  );
}
