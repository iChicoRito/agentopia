import { IconButton } from "./IconButton";
import { cn } from "cn";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { playUi } from "../sound/ui";
import { useShown } from "../store/shown";
import { formatDuration } from "../history/historyRows";
import { folderName, formatTime } from "./labels";
import { HARNESS_LABELS } from "./palette";
import { ActivityIcon, AppIcon, CheckIcon, ClockIcon, CloseIcon, CopyIcon, FolderIcon, IdIcon, ModelIcon, RoleIcon, TaskIcon, TeamIcon, ToolIcon } from "./icons";
import { AgentAvatar } from "./Page";
import { ResizeHandle, usePanelSize } from "./ResizeHandle";
import { StateBadge } from "./StateBadge";

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

export function AgentDetails() {
  const agent = useShown((s) => (s.selected ? s.agents[s.selected] : undefined));
  const parent = useShown((s) => (agent?.parentKey ? s.agents[agent.parentKey] : undefined));
  const helpers = useShown((s) => (agent ? Object.values(s.agents).filter((a) => a.parentKey === agent.key).length : 0));
  const select = useShown((s) => s.select);
  const panel = useRef<HTMLElement>(null);
  const [width, setWidth] = usePanelSize("panel.details.width");

  // The drawer only exists while an agent is selected; the office keeps the space otherwise.
  if (!agent) return null;
  const app = HARNESS_LABELS[agent.harness] ?? agent.harness;
  const gone = agent.state === "disconnected";
  return (
    <aside ref={panel} style={width ? { width } : undefined} className="@container relative flex w-[clamp(15rem,26vw,19rem)] min-h-0 shrink-0 flex-col border-l border-border bg-card" aria-label="Agent details">
      <ResizeHandle panel={panel} edge="left" min={220} max={() => Math.max(260, window.innerWidth * 0.45)} label="Resize the details panel" onResize={setWidth} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <header className="border-b border-border px-4 pt-4 pb-4 @max-[17rem]:px-3">
          <div className="flex items-start gap-3">
            <AgentAvatar model={agent.model} harness={agent.harness} color={agent.color} size="md" dim={gone} className="@max-[15rem]:hidden" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base leading-snug font-semibold wrap-anywhere text-foreground">{agent.name}</h2>
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                <span>{app}</span>
                <span aria-hidden>·</span>
                <span>{agent.parentKey ? "Helper" : "Lead agent"}</span>
              </p>
            </div>
            <IconButton type="button" variant="ghost" onClick={() => select(null)} tooltip="Close details" side="bottom" aria-label="Close details" className="-mt-1 -mr-1.5 shrink-0 text-muted-foreground">
              <CloseIcon className="size-4" />
            </IconButton>
          </div>
          <StateBadge state={agent.state} evidence={agent.evidence} className="mt-3" />
        </header>

        <Section icon={ActivityIcon} title="Current activity">
          {agent.title && (
            <div className="mb-2.5 flex items-start gap-2">
              <TaskIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <p className="min-w-0 text-sm font-medium wrap-anywhere text-foreground" title="Working on">{agent.title}</p>
            </div>
          )}
          <div className="rounded-lg border bg-muted/40">
            <div className="flex items-center gap-2 px-3 py-2 text-xs">
              <ToolIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">Action</span>
              <span className={cn("ml-auto min-w-0 truncate font-medium", agent.toolName ? "text-foreground" : "text-muted-foreground italic")}>{agent.toolName ?? "Unknown"}</span>
            </div>
            {agent.target ? (
              <code className="block max-h-40 overflow-y-auto border-t px-3 py-2 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground">{agent.target}</code>
            ) : (
              <p className="border-t px-3 py-2 text-xs text-muted-foreground italic">Details unknown</p>
            )}
          </div>
        </Section>

        <Section icon={IdIcon} title="Session">
          <dl className="grid gap-3">
            <Row icon={AppIcon} label="App">{app}</Row>
            <Row icon={ModelIcon} label="Model">{agent.model && <span className="font-mono text-xs">{agent.model}</span>}</Row>
            <Row icon={FolderIcon} label="Project folder" copy={agent.workspace}>
              {agent.workspace && (
                <>
                  <span className="block font-medium">{folderName(agent.workspace)}</span>
                  <span className="mt-0.5 block font-mono text-xs leading-relaxed break-all text-muted-foreground">{agent.workspace}</span>
                </>
              )}
            </Row>
            <Row icon={TeamIcon} label={agent.parentKey ? "Lead agent" : "Team"}>
              {parent ? (
                <button
                  type="button"
                  onClick={() => select(parent.key)}
                  className="-mx-1 flex max-w-full items-center gap-2 rounded-md px-1 py-0.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <AgentAvatar model={parent.model} harness={parent.harness} color={parent.color} />
                  <span className="min-w-0 font-medium wrap-anywhere">{parent.name}</span>
                </button>
              ) : agent.parentKey ? (
                "not visible"
              ) : helpers ? (
                `Lead agent with ${helpers} ${helpers === 1 ? "helper" : "helpers"}`
              ) : (
                "Lead agent, no helpers"
              )}
            </Row>
            {agent.agentType && <Row icon={RoleIcon} label="Role">{agent.agentType}</Row>}
            <Row icon={IdIcon} label="Session ID" copy={agent.sessionId}>
              {agent.sessionId && <span className="font-mono text-xs break-all">{agent.sessionId}</span>}
            </Row>
          </dl>
        </Section>

        <Section icon={ClockIcon} title="Time" last>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2">
            <Stat label="Started" value={formatTime(agent.startedAtMs)} />
            <Stat label="Last update" value={formatTime(agent.updatedAtMs)} />
            <Stat label="Active for" value={formatDuration(Math.max(0, agent.updatedAtMs - agent.startedAtMs))} />
          </dl>
        </Section>
      </div>
    </aside>
  );
}

/** A titled block of the panel, split from the next by a divider. */
function Section({ icon: Icon, title, last = false, children }: { icon: IconType; title: string; last?: boolean; children: ReactNode }) {
  return (
    <section className={cn("px-4 py-4 @max-[17rem]:px-3 @max-[17rem]:py-3", !last && "border-b border-border")}>
      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-foreground">
        <Icon aria-hidden className="size-3.5 text-muted-foreground" />
        {title}
      </h3>
      {children}
    </section>
  );
}

/** One fact: icon and label above, value below (readable at any panel width). `copy` adds a copy button. */
function Row({ icon: Icon, label, copy, children }: { icon: IconType; label: string; copy?: string | null; children: ReactNode }) {
  return (
    <div className="group/row min-w-0">
      <dt className="flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {label}
        {copy && <CopyButton text={copy} label={label} />}
      </dt>
      <dd className="mt-0.5 pl-5 text-sm wrap-anywhere text-foreground">{children || <span className="text-muted-foreground italic">Unknown</span>}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/40 px-2.5 py-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

/** Copies a value (a path, an id) and shows a check for a moment. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <IconButton
      type="button"
      variant="ghost"
      size="icon-xs"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          playUi("success");
        }, () => {})
      }
      tooltip={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
      aria-label={`Copy ${label.toLowerCase()}`}
      className="ml-auto size-5 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
    >
      {copied ? <CheckIcon className="size-3" /> : <CopyIcon className="size-3" />}
    </IconButton>
  );
}
