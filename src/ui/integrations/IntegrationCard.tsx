import { cn } from "cn";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Switch } from "../../components/ui/switch";
import { setIntegrationEnabled, type HookAction } from "../../ipc/backend";
import type { Harness } from "../../types/agent";
import { HookSetup } from "../HookSetup";
import { LiveIcon } from "../icons";
import { hookRow, hookSummary, type HookSummary, type IntegrationRow } from "../integrationRows";
import { StatusDot } from "../Page";
import { InstallBlock } from "./InstallBlock";
import { Block, DetailsToggle, evidenceGroups, HarnessAvatar, hookTone, KindTag, LocatorHelp, PathList, StatsLine, StatusPill } from "./pieces";
import { SignatureEditor } from "./SignatureEditor";

const SUMMARY_DOT: Record<HookSummary["tone"], string> = {
  muted: "bg-muted-foreground/60",
  info: "bg-info",
  positive: "bg-positive",
  attention: "bg-attention",
  negative: "bg-negative",
};

const ACTION_LABEL = {
  install: "Set up live updates…",
  repair: "Repair…",
  remove: "Remove live updates…",
} as const;

/** One coding app on this computer: a compact header and one line of numbers, with details behind a chevron. */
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
  const hooks = hookRow(row.hooks, now, row.harness);
  const action = hooks?.action ?? null;
  const summary = hookSummary(row.hooks, row.harness);
  const detailsId = `integration-details-${row.harness}`;
  const evidence = evidenceGroups(row.evidence);
  const canCopy = row.commands.length > 0 || row.guideUrl !== null || row.note !== null;

  return (
    <Card className="h-full gap-0 py-0">
      <div className={cn("flex flex-1 flex-col gap-2", !expanded && "pb-3")}>
        <div className="flex min-w-0 items-start gap-2 px-3.5 pt-3">
          <HarnessAvatar harness={row.harness} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 truncate text-sm leading-5 font-semibold text-foreground">{row.name}</h3>
              {row.kind && <KindTag kind={row.kind} />}
              <StatusPill status={row.status} />
            </div>
            <p className="mt-1 truncate text-xs leading-5 text-muted-foreground" title={row.monitoring}>
              {row.monitoring}
            </p>
          </div>
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-foreground">
            Follow
            <Switch
              checked={row.enabled}
              onCheckedChange={(checked) => {
                setIntegrationEnabled(row.harness, checked).then(onChanged, onChanged);
              }}
            />
          </label>
          <DetailsToggle name={row.name} expanded={expanded} controls={detailsId} onToggle={() => onToggle(row.harness)} />
        </div>
        <div className="mt-auto">
          <StatsLine running={row.running} liveAgents={row.liveAgents} lastSeenMs={row.lastSeenMs} now={now} className="px-3.5" />
          {summary && (
            <p className="flex min-w-0 items-center gap-1.5 px-3.5 text-xs leading-5 text-muted-foreground">
              <StatusDot className={SUMMARY_DOT[summary.tone]} />
              <span className="truncate" title={summary.text}>{summary.text}</span>
            </p>
          )}
        </div>
        {row.status === "files_found_only" && canCopy && (
          <div className="border-t px-3.5 pt-2">
            <InstallBlock row={row} id={row.harness} />
          </div>
        )}
        <div id={detailsId} className={cn("mt-auto border-t", !expanded && "hidden")}>
          <div className="grid gap-4 px-3.5 py-3">
            {row.harness === "generic" ? (
              <Block label="Programs">
                <SignatureEditor names={row.found} onSaved={onChanged} />
              </Block>
            ) : (
              evidence.map((group) => (
                <Block key={group.label} label={group.label}>
                  <PathList label={group.label} items={group.paths} />
                </Block>
              ))
            )}
            {row.status === "files_found_only" && (
              <Block label="Find an existing install">
                <LocatorHelp kind={row.kind} names={row.programs} lookedIn={row.lookedIn} />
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
