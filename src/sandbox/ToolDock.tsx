import { BrickWall, Eraser, Hand, MousePointer2, Paintbrush, PaintRoller, SquareDashed, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { playSandbox } from "../sound/sandbox";
import { FLOORS, WALL_THEMES, assetById } from "./catalog";
import { TOOL_KEYS, type ToolKey } from "./keys";
import { ROOMS, roomKind } from "./rooms";
import { useSandbox } from "./store";
import type { Ghost, Tool } from "./types";

/** The dock's tools in order, grouped by a gap: look, paint, erase, rooms. */
const DOCK: readonly { tool: ToolKey; label: string; Icon: LucideIcon; tip: string; group: number }[] = [
  { tool: "select", label: "Select", Icon: MousePointer2, tip: "Click an asset to move, turn or remove it", group: 0 },
  { tool: "pan", label: "Hand", Icon: Hand, tip: "Drag to move the view", group: 0 },
  { tool: "floor", label: "Floor brush", Icon: PaintRoller, tip: "Paint floors with the last material", group: 1 },
  { tool: "wall", label: "Wall brush", Icon: BrickWall, tip: "Paint the back walls", group: 1 },
  { tool: "paint", label: "Repaint", Icon: Paintbrush, tip: "Give a placed piece another finish", group: 1 },
  { tool: "erase", label: "Eraser", Icon: Eraser, tip: "Click or drag over assets to remove them", group: 2 },
  { tool: "room", label: "Rooms", Icon: SquareDashed, tip: "Mark the rooms agents work in", group: 3 },
];

/** Plain words for the repaint hint; the family ids alone would read badly ("half_wall"). */
const FAMILY_WORDS: Readonly<Record<string, string>> = { desk: "desk", half_wall: "partition", door: "door", front_wall: "low wall", board: "board", sign: "sign" };

/** Which dock button a tool lights. Placing an asset lights none: the asset's own slot shows it. */
export function dockKey(tool: Tool): ToolKey | null {
  switch (tool.kind) {
    case "place":
      return null;
    case "select":
    case "pan":
    case "floor":
    case "wall":
    case "erase":
    case "room":
      return tool.kind;
    case "paint":
      return "paint";
  }
}

/** Arm a dock tool, as its key does. Floor and Wall bring back the last brush and open their asset tab. */
export function pickTool(key: ToolKey): void {
  const s = useSandbox.getState();
  switch (key) {
    case "select":
    case "pan":
    case "erase":
      s.setTool({ kind: key });
      break;
    case "floor":
      s.setTab("floors");
      s.setTool({ kind: "floor", material: s.brush.floor });
      break;
    case "wall":
      s.setTab("walls");
      s.setTool({ kind: "wall", theme: s.brush.wall.theme, window: s.brush.wall.window });
      break;
    case "paint": {
      const t = s.tool;
      if (t.kind === "paint") return;
      if (t.kind === "place" && assetById(t.asset)?.family) {
        s.setTool({ kind: "paint", asset: t.asset });
        break;
      }
      playSandbox("error");
      return s.say("Pick a desk, partition, door, board or sign first, then repaint");
    }
    case "room": {
      s.setTab("rooms");
      if (s.tool.kind === "room") return;
      // The first required room still unmarked: the order the checklist reads.
      const marked = new Set(s.office?.rooms.map((r) => r.area));
      const next = ROOMS.find((r) => r.required && !marked.has(r.id)) ?? ROOMS[0];
      s.setTool({ kind: "room", area: next.id });
      break;
    }
  }
  playSandbox("tool-switch");
}

/** What a click does right now, in one line for the hint above the office. */
export function toolHint(tool: Tool, ghost: Ghost | null): string {
  if (ghost?.editing != null) return `${assetById(ghost.asset)?.label ?? ghost.asset}: click a cell to move it · R turns · Delete removes · Esc puts it back`;
  switch (tool.kind) {
    case "select":
      return "Click an asset to pick it up · drag to move the view";
    case "pan":
      return "Drag to move the view";
    case "place":
      return `${assetById(tool.asset)?.label ?? tool.asset}: click to place · R turns · Esc puts it down`;
    case "floor":
      return `Floor · ${FLOORS.find((f) => f.id === tool.material)?.label ?? tool.material}: click or drag to paint`;
    case "wall":
      return `Wall · ${WALL_THEMES.find((w) => w.id === tool.theme)?.label ?? tool.theme}${tool.window ? " with windows" : ""}: drag along the back walls`;
    case "paint": {
      const asset = assetById(tool.asset);
      return `Repaint · ${asset?.label ?? tool.asset}: click a placed ${FAMILY_WORDS[asset?.family ?? ""] ?? "piece"}`;
    }
    case "erase":
      return "Eraser: click or drag over assets to remove them";
    case "room":
      return `${roomKind(tool.area)?.label ?? tool.area}: drag on the floor to mark the room`;
  }
}

/** A key cap: the dock's badges and the tooltips. */
export function Kbd({ children, className }: { children: string; className?: string }) {
  return (
    <kbd data-slot="kbd" className={cn("inline-grid min-w-4 place-items-center rounded-sm px-1 font-sans text-[10px] leading-4 font-semibold", className)}>
      {children}
    </kbd>
  );
}

/** The floating tool dock at the office's top left: every tool with its key, the active one in the warm accent. */
export function ToolDock() {
  const tool = useSandbox((s) => s.tool);
  const active = dockKey(tool);
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      aria-orientation="vertical"
      data-tour="tools"
      className="absolute top-3 left-3 flex flex-col gap-1 rounded-xl bg-surface-raised/95 p-1.5 shadow-lg ring-1 shadow-black/25 ring-foreground/10"
    >
      {DOCK.map((d, i) => {
        const on = active === d.tool;
        return (
          <div key={d.tool} className={cn(i > 0 && DOCK[i - 1].group !== d.group && "mt-1 border-t pt-2")}>
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={d.label}
                    aria-keyshortcuts={TOOL_KEYS[d.tool]}
                    onClick={() => pickTool(d.tool)}
                    className={cn(
                      "relative grid size-10 place-items-center rounded-lg border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      on ? "border-selected-edge bg-selected text-selected-foreground" : "border-transparent text-foreground hover:bg-muted",
                    )}
                  />
                }
              >
                <d.Icon aria-hidden className="size-5" strokeWidth={on ? 2.25 : 1.75} />
                <Kbd className={cn("absolute right-0.5 bottom-0.5 min-w-3 px-0.5 text-[9px] leading-3", on ? "bg-selected-foreground/15" : "bg-muted text-muted-foreground")}>{TOOL_KEYS[d.tool]}</Kbd>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span className="font-medium">{d.label}</span>
                <span className="opacity-80">{d.tip}</span>
                <Kbd className="bg-background/20">{TOOL_KEYS[d.tool]}</Kbd>
              </TooltipContent>
            </Tooltip>
          </div>
        );
      })}
    </div>
  );
}

/** The one-line hint at the top of the office: what a click does with the tool in hand. */
export function ToolHint() {
  const tool = useSandbox((s) => s.tool);
  const ghost = useSandbox((s) => s.ghost);
  return (
    <p
      data-tour="hint"
      className="pointer-events-none absolute top-3 left-1/2 max-w-[calc(100%-9rem)] -translate-x-1/2 truncate rounded-full bg-surface-raised/95 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-md ring-1 shadow-black/20 ring-foreground/10"
    >
      {toolHint(tool, ghost)}
    </p>
  );
}
