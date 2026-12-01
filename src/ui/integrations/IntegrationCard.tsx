import { cn } from "cn";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Switch } from "../../components/ui/switch";
import { setIntegrationEnabled, type HookAction } from "../../ipc/backend";
import type { Harness } from "../../types/agent";
import { HookSetup } from "../HookSetup";
import { ChevronDownIcon, LiveIcon } from "../icons";
import { hookRow, hookSummary, type HookSummary, type IntegrationRow } from "../integrationRows";
import { formatAgo, formatTime } from "../labels";
import { StatusDot } from "../Page";
import { InstallBlock } from "./InstallBlock";
import { Block, HarnessAvatar, hookTone, providerStatus, Stat } from "./pieces";
import { SignatureEditor } from "./SignatureEditor";

const ACTION_LABEL = {
  install: "Set up live updates…",
  repair: "Repair…",
  remove: "Remove live updates…",
} as const;

const SUMMARY_DOT: Record<HookSummary["tone"], string> = {
  muted: "bg-muted-foreground/60",
  info: "bg-info",
  positive: "bg-positive",
  attention: "bg-attention",
  negative: "bg-negative",
};

/** One coding app on this computer: its status and numbers, with details behind a toggle. */
export function IntegrationCard({
  row,
  now,
  expanded,
  anySetup,
  setupAction,
  onToggle,
  onSetup,
  onSetupDone,
  onChanged,
}: {
  row: IntegrationRow;
  now: number;
  expanded: boolean;
  /** True while any hook setup panel is open anywhere on the page. */
  anySetup: boolean;
  /** The open setup action for THIS card, or null. */
  setupAction: HookAction | null;
  onToggle: (harness: Harness) => void;
  onSetup: (harness: Harness, action: HookAction) => void;
  onSetupDone: (applied: boolean) => void;
  onChanged: () => void;
}) {
  const st = providerStatus(row);
  const hooks = hookRow(row.hooks, now, row.harness);
  const action = hooks?.action ?? null;
  const summary = hookSummary(row.hooks, row.harness);
  const paths = [...new Set(row.program ? [row.program, ...row.found] : row.found)];
  const detailsId = `integration-details-${row.harness}`;

  return (
    <Card className="h-full gap-0 py-0">
      <div className="flex flex-1 flex-col">
        <div className="flex items-start gap-2.5 px-4 pt-3.5 pb-3">
          <HarnessAvatar name={row.name} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="truncate text-sm leading-5 font-semibold text-foreground">{row.name}</h3>
              <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 text-[11px] leading-5 font-medium", st.text)}>
                <StatusDot className={st.dot} />
                {st.label}
              </span>
            </div>
          </div>
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 pt-0.5 text-xs text-foreground">
            Follow
            <Switch
              checked={row.enabled}
              onCheckedChange={(checked) => {
                setIntegrationEnabled(row.harness, checked).then(onChanged, onChanged);
              }}
            />
          </label>
        </div>
        <p className="px-4 pb-3 text-xs leading-5 text-muted-foreground">{row.monitoring}</p>
        <div className="mt-auto">
          <div className="grid grid-cols-3 divide-x border-t">
            <Stat label="Running" title={row.running === 1 ? "1 process" : `${row.running} processes`}>
              {row.running}
            </Stat>
            <Stat label="Live agents" title={`${row.liveAgents} live ${row.liveAgents === 1 ? "agent" : "agents"}`}>
              {row.liveAgents}
            </Stat>
            <Stat
              label="Last event"
              meta={row.lastSeenMs === null ? undefined : formatTime(row.lastSeenMs)}
            >
              {row.lastSeenMs === null ? "none yet" : formatAgo(row.lastSeenMs, now)}
            </Stat>
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
            {summary && (
              <span className="flex min-w-0 items-center gap-1.5 pl-2 text-xs text-muted-foreground">
                <StatusDot className={SUMMARY_DOT[summary.tone]} />
                <span className="truncate">{summary.text}</span>
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => onToggle(row.harness)}
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={`Details for ${row.name}`}
              className="ml-auto shrink-0 gap-1 px-2 text-muted-foreground"
            >
              Details
              <ChevronDownIcon aria-hidden className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
            </Button>
          </div>
        </div>
        <div id={detailsId} className={cn("border-t", !expanded && "hidden")}>
          <div className="grid gap-4 px-4 py-3">
            {row.harness === "generic" ? (
              <Block label="Programs">
                <SignatureEditor names={row.found} onSaved={onChanged} />
              </Block>
            ) : (
              <Block label="Found on this computer">
                <ul className="rounded-md bg-muted/70 px-2.5 py-1.5">
                  {paths.map((path) => (
                    <li key={path} className="font-mono text-xs leading-5 break-all text-foreground">
                      {path}
                    </li>
                  ))}
                </ul>
              </Block>
            )}
            {row.install && (
              <Block label="Install">
                <p className="mb-2 text-sm text-muted-foreground">The {row.name} command was not found on this computer.</p>
                <InstallBlock row={row} onChanged={onChanged} />
              </Block>
            )}
            {hooks && (
              <Block label={row.harness === "open_code" ? "Plugin" : "Live updates"}>
                <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-3 py-2", hookTone(hooks, row.hooks?.lastHookMs != null))}>
                  <LiveIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 basis-48 text-sm text-foreground">{hooks.text}</span>
                  {action && !anySetup && (
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      onClick={() => onSetup(row.harness, action === "remove" ? "remove" : "install")}
                    >
                      {row.harness === "open_code"
                        ? ACTION_LABEL[action].replace("live updates", "the plugin")
                        : ACTION_LABEL[action]}
                    </Button>
                  )}
                </div>
              </Block>
            )}
          </div>
        </div>
        {expanded && setupAction && (
          <HookSetup harness={row.harness} name={row.name} action={setupAction} onDone={onSetupDone} />
        )}
      </div>
    </Card>
  );
}
