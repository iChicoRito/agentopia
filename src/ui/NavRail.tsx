import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { cn } from "cn";
import { useRef, type ComponentType } from "react";
import type { MonitorStatus } from "../ipc/backend";
import { useUiSound } from "../sound/scope";
import { useAgents } from "../store/agents";
import { useLogoTheme } from "../store/logoTheme";
import { AgentList } from "./AgentList";
import { HistoryIcon, MyOfficeIcon, OfficeIcon, PlugIcon, SettingsIcon } from "./icons";
import { AgentopiaLogo } from "./logo/AgentopiaLogo";
import { StatusDot } from "./Page";
import { ResizeHandle, usePanelSize } from "./ResizeHandle";

export type View = "office" | "myoffice" | "history" | "integrations" | "settings";

const VIEWS: { id: View; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { id: "office", label: "Home", Icon: OfficeIcon },
  { id: "myoffice", label: "My Office", Icon: MyOfficeIcon },
  { id: "history", label: "History", Icon: HistoryIcon },
  { id: "integrations", label: "Integrations", Icon: PlugIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

interface Props {
  connectError: string | null;
  status: MonitorStatus | null;
  view: View;
  onView(view: View): void;
  agentsOpen: boolean;
  onToggleAgents(): void;
}

/** Sidebar for the five views, the active agents and monitor health. Open agents make it wider and resizable. */
export function NavRail({ connectError, status, view, onView, agentsOpen, onToggleAgents }: Props) {
  const nav = useRef<HTMLElement>(null);
  const [width, setWidth] = usePanelSize("panel.agents.width");
  const live = useAgents((s) => Object.values(s.agents).filter((a) => a.state !== "disconnected").length);
  const logoTheme = useLogoTheme((s) => s.theme);
  const sound = useUiSound();
  const problems = [...(connectError ? ["Not watching right now: " + connectError] : []), ...(status?.errors ?? [])];
  const watching = status ? `Watching ${status.watchedRoots.length} folders:\n${status.watchedRoots.join("\n")}` : "Starting to watch";
  const health = problems.length ? `${problems.length} ${problems.length === 1 ? "issue" : "issues"}` : status ? "Watching" : "Starting";
  const healthDot = problems.length ? "bg-attention" : status ? "bg-positive" : "bg-muted-foreground";
  const healthMeta = problems.length ? "Point here for details" : status ? `${status.watchedRoots.length} ${status.watchedRoots.length === 1 ? "folder" : "folders"}` : "One moment";

  return (
    <nav
      ref={nav}
      aria-label="Views"
      style={agentsOpen && width ? { width } : undefined}
      className={cn(
        "relative z-10 flex min-h-0 shrink-0 flex-col gap-0.5 border-r bg-card px-2.5 py-3",
        agentsOpen ? "w-[clamp(15.5rem,27vw,19rem)]" : "w-[clamp(9.5rem,17vw,11rem)]",
      )}
    >
      {agentsOpen && (
        <ResizeHandle panel={nav} edge="right" min={200} max={() => Math.max(240, window.innerWidth * 0.4)} label="Resize the agents panel" onResize={setWidth} />
      )}
      <div className="mb-4 flex min-h-9 shrink-0 items-center justify-center">
        <AgentopiaLogo theme={logoTheme} size="rail" />
      </div>
      {VIEWS.map(({ id, label, Icon }) => {
        const active = view === id;
        return (
          <button
            key={id}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => {
              sound("navigate");
              onView(id);
            }}
            className={cn(
              "group flex h-9 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "bg-brand/12 font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-muted-foreground group-hover:text-foreground")} />
            <span className="min-w-0 flex-1 truncate text-left">{label}</span>
            {id === "office" && live > 0 && (
              <span className={cn("rounded-full px-1.5 text-[11px] leading-5 font-medium tabular-nums", active ? "bg-brand text-brand-foreground" : "bg-muted text-foreground")}>
                <span className="sr-only">live agents: </span>
                {live}
              </span>
            )}
          </button>
        );
      })}
      <AgentList open={agentsOpen} onToggle={onToggleAgents} onPick={() => onView("office")} />
      <div className="mt-auto shrink-0 pt-3">
        <Tooltip>
          <TooltipTrigger
            render={<div role="status" tabIndex={0} />}
            className="flex items-center gap-2.5 rounded-lg border bg-background/60 px-2.5 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <StatusDot className={healthDot} />
            <span className="min-w-0 flex-1">
              <span className={cn("block text-xs font-medium", problems.length ? "text-attention" : "text-foreground")}>{health}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{healthMeta}</span>
            </span>
            <span className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">{live} live</span>
          </TooltipTrigger>
          <TooltipContent side="right" className="wrap-anywhere whitespace-pre-wrap">
            {problems.length ? problems.join("\n") : watching}
          </TooltipContent>
        </Tooltip>
      </div>
    </nav>
  );
}
