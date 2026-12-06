import { useMemo } from "react";
import { CircleCheck, CircleDashed, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { IconButton } from "../ui/IconButton";
import { OfficeIcon } from "../ui/icons";
import { playSandbox } from "../sound/sandbox";
import { asLayout } from "./format";
import { officeToDoc } from "./resolve";
import { friendlyError, roomColor, roomStatus, spotsFor, type RoomStatus } from "./rooms";
import { useSandbox } from "./store";

/** What a room line says: how many spots it gives, or what it still needs. */
function statusText({ kind, room, spots }: RoomStatus): string {
  if (!room) return "Not marked";
  if (spots > 0) return `${spots} ${spots === 1 ? "spot" : "spots"}`;
  if (kind.id === "entrance") return "No free floor";
  return kind.id === "research" ? "No seats or shelves" : "No seats";
}

/**
 * The Rooms view: which rooms are marked, how many spots each gives, and whether agents can work in this office yet.
 * Clicking a room arms its tool (again: puts it down); the live office runs the same check (`asLayout`).
 * Without onUseLive (the website's demo, which has no live office) the footer is left out.
 */
export function RoomsPanel({ onUseLive, live }: { onUseLive?: () => void; live: boolean }) {
  const office = useSandbox((s) => s.office);
  const tool = useSandbox((s) => s.tool);
  const setTool = useSandbox((s) => s.setTool);
  const removeRoom = useSandbox((s) => s.removeRoom);
  const report = useMemo(() => {
    if (!office) return null;
    const doc = officeToDoc(office);
    const check = asLayout(doc);
    return { lines: roomStatus(office.rooms, spotsFor(doc)), errors: "errors" in check ? check.errors : [] };
  }, [office]);
  if (!report) return null;

  const required = report.lines.filter((l) => l.kind.required);
  const optional = report.lines.filter((l) => !l.kind.required);
  const done = required.filter((l) => l.room && l.spots > 0).length;
  const ready = report.errors.length === 0;
  // The checklist already says which rooms are missing or empty; list only the other problems (blocked, unreachable).
  const other = report.errors.filter((e) => !/^no "\w+" area$|^area "\w+" has no interaction point$/.test(e)).map(friendlyError);

  const row = (line: RoomStatus) => {
    const armed = tool.kind === "room" && tool.area === line.kind.id;
    const ok = line.room !== undefined && line.spots > 0;
    return (
      <li key={line.kind.id} className={cn("flex items-center gap-0.5 rounded-lg", armed && "bg-selected/15 ring-1 ring-selected-edge")}>
        <button
          type="button"
          aria-pressed={armed}
          onClick={() => {
            setTool(armed ? { kind: "select" } : { kind: "room", area: line.kind.id });
            playSandbox("tool-switch");
          }}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] ring-1 ring-black/20 ring-inset" style={{ background: roomColor(line.kind.id) }} />
          {/* Name over status: a third of the 240 px panel is too narrow for "Meeting room" beside "Not marked". */}
          <span className="grid min-w-0 flex-1">
            <span className="truncate text-sm leading-tight font-medium text-foreground">{line.kind.label}</span>
            <span className={cn("truncate text-xs leading-tight tabular-nums", !ok && line.kind.required ? "text-attention" : "text-muted-foreground")}>{statusText(line)}</span>
          </span>
          {line.kind.required &&
            (ok ? <CircleCheck aria-hidden className="size-3.5 shrink-0 text-positive" /> : <CircleDashed aria-hidden className="size-3.5 shrink-0 text-attention" />)}
        </button>
        {line.room && (
          <IconButton type="button" variant="ghost" size="icon-xs" aria-label={`Clear the ${line.kind.label}`} tooltip={`Clear the ${line.kind.label}`} sound={false} onClick={() => removeRoom(line.kind.id)}>
            <X />
          </IconButton>
        )}
      </li>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-tour="rooms">
      <div className="border-b border-border px-3 py-2.5">
        <p role="status" className={cn("flex items-center gap-1.5 text-sm font-semibold", ready ? "text-positive" : "text-foreground")}>
          {ready && <CircleCheck aria-hidden className="size-4" />}
          {ready ? "Ready for agents" : `${done} of ${required.length} rooms ready`}
        </p>
        <p className="mt-1 text-xs leading-snug text-muted-foreground">Pick a room, then drag on the floor to mark it. Chairs, sofas and shelves inside become places agents use.</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">Needed for agents</h3>
        <ul className="grid gap-0.5">{required.map(row)}</ul>
        <h3 className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">Optional</h3>
        <ul className="grid gap-0.5">{optional.map(row)}</ul>
        {other.length > 0 && (
          <ul className="mt-3 grid gap-1 rounded-lg bg-attention-panel px-2.5 py-2 text-xs leading-snug text-attention">
            {other.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>
      {onUseLive && <footer className="border-t border-border p-2">
        {live ? (
          <p className="px-1 py-1 text-xs text-positive">Agents work in this office now.</p>
        ) : (
          <>
            <Button type="button" className="w-full" sound={false} disabled={!ready} onClick={onUseLive}>
              <OfficeIcon aria-hidden />
              Use as live office
            </Button>
            {!ready && <p className="mt-1.5 px-1 text-xs text-muted-foreground">Mark the five rooms first.</p>}
          </>
        )}
      </footer>}
    </div>
  );
}
