import { IconButton } from "./IconButton";
import { cn } from "cn";
import { useMemo, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { useShown } from "../store/shown";
import type { AgentEvent } from "../types/agent";
import { TONE_TEXT, eventAgentKey, eventDetail, eventLabel, formatTime, stateTone } from "./labels";
import { ActivityIcon, ApprovalIcon, ChevronDownIcon, ChevronUpIcon, EventIcon, FailedIcon, STATE_ICONS } from "./icons";
import { agentColor } from "./palette";
import { ResizeHandle, usePanelSize } from "./ResizeHandle";
import { EvidenceMark } from "./StateBadge";

const SHOWN = 200;

/** The icon and colour of an event row: failures and approvals stand out, a started action shows its state. */
function eventLook(ev: AgentEvent): { Icon: LucideIcon; color: string } {
  if (ev.kind === "tool_failed") return { Icon: FailedIcon, color: TONE_TEXT.error };
  if (ev.kind === "permission_requested") return { Icon: ApprovalIcon, color: TONE_TEXT.attention };
  if (ev.state) return { Icon: STATE_ICONS[ev.state], color: TONE_TEXT[stateTone(ev.state)] };
  return { Icon: EventIcon, color: "text-muted-foreground" };
}

export function ActivityFeed({ open, onToggle }: { open: boolean; onToggle(): void }) {
  const events = useShown((s) => s.events);
  const agents = useShown((s) => s.agents);
  const colors = useShown((s) => s.colors);
  const names = useShown((s) => s.names);
  // successful finishes add little next to the start row; failures stay visible; a renamed task changes no codename
  const panel = useRef<HTMLElement>(null);
  const [height, setHeight] = usePanelSize("panel.feed.height");
  const rows = useMemo(() => events.filter((e) => e.kind !== "tool_finished" && e.kind !== "agent_renamed").slice(-SHOWN).reverse(), [events]);

  return (
    <section
      ref={panel}
      style={open && height ? { height } : undefined}
      className={`relative flex min-h-0 min-w-0 flex-col border-t border-border bg-card ${open ? "h-[clamp(8rem,25vh,13rem)]" : ""}`}
      aria-label="Activity feed"
    >
      {open && <ResizeHandle panel={panel} edge="top" min={96} max={() => Math.max(140, window.innerHeight * 0.7)} label="Resize the activity panel" onResize={setHeight} />}
      <div className="flex h-10 shrink-0 items-center gap-2 pr-2 pl-4">
        <ActivityIcon aria-hidden className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold text-foreground">Activity</h2>
        {rows.length > 0 && (
          <span className="rounded-full bg-muted px-1.5 text-[11px] leading-5 font-medium text-muted-foreground tabular-nums">
            {rows.length}
            <span className="sr-only"> events</span>
          </span>
        )}
        <IconButton type="button" variant="ghost" onClick={onToggle} aria-expanded={open} tooltip={open ? "Hide activity" : "Show activity"} aria-label={open ? "Hide activity" : "Show activity"} className="z-10 ml-auto text-muted-foreground">
          {open ? <ChevronDownIcon className="size-4" /> : <ChevronUpIcon className="size-4" />}
        </IconButton>
      </div>
      {!open ? null : rows.length === 0 ? (
        <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        // newest rows are inserted on top; without this the browser scrolls to keep old rows in view
        <ol className="min-h-0 flex-1 overflow-y-auto border-t border-border text-xs [overflow-anchor:none]">
          {rows.map((ev) => {
            const key = eventAgentKey(ev);
            const agent = agents[key];
            const { Icon, color } = eventLook(ev);
            const detail = eventDetail(ev);
            return (
              <li key={ev.id} className="grid grid-cols-[4.25rem_minmax(5rem,9rem)_minmax(9rem,14rem)_minmax(0,1fr)] items-start gap-3 border-b border-border/60 px-4 py-1.5 text-foreground hover:bg-muted/50">
                <time className="font-mono leading-5 text-muted-foreground tabular-nums" dateTime={new Date(ev.tsMs).toISOString()}>
                  {formatTime(ev.tsMs)}
                </time>
                <span className="flex min-w-0 items-center gap-2 leading-5">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: agentColor(agent?.color ?? colors[key] ?? 0) }} />
                  <span className="truncate font-medium" title={agent?.name ?? names[key]}>{agent?.name ?? names[key] ?? "An earlier agent"}</span>
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 leading-5">
                  <span className={cn("inline-flex min-w-0 items-center gap-1.5", color)}>
                    <Icon aria-hidden className="size-3.5 shrink-0" />
                    <span className="text-foreground">{eventLabel(ev)}</span>
                  </span>
                  <EvidenceMark evidence={ev.evidence} />
                </span>
                <span className="line-clamp-2 font-mono leading-5 wrap-anywhere text-muted-foreground" title={detail || undefined}>
                  {detail}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
