import { cn } from "cn";
import { Card } from "../../components/ui/card";
import { Switch } from "../../components/ui/switch";
import { setIntegrationEnabled } from "../../ipc/backend";
import type { Harness } from "../../types/agent";
import type { IntegrationRow } from "../integrationRows";
import { InstallBlock } from "./InstallBlock";
import { Block, DetailsToggle, HarnessAvatar, KindTag, LocatorHelp, StatsLine, StatusPill } from "./pieces";

/** A coding app with no installation evidence: the same compact anatomy, with its copyable commands on the face and locator help behind the chevron. */
export function MissingCard({ row, now, expanded, onToggle, onChanged }: {
  row: IntegrationRow;
  now: number;
  expanded: boolean;
  onToggle: (harness: Harness) => void;
  onChanged: () => void;
}) {
  const detailsId = `integration-install-${row.harness}`;
  const hasCommands = row.commands.length > 0 || row.guideUrl !== null || row.note !== null;
  const canExpand = row.lookedIn.length > 0 || row.programs.length > 0;
  return (
    <Card className="h-full gap-0 bg-card/60 py-0">
      <div className={cn("flex flex-1 flex-col gap-2", !expanded && "pb-3")}>
        <div className="flex min-w-0 items-start gap-2 px-3.5 pt-3">
          <HarnessAvatar harness={row.harness} muted />
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h3 className="min-w-0 truncate text-sm leading-5 font-semibold text-muted-foreground">{row.name}</h3>
            {row.kind && <KindTag kind={row.kind} />}
            <StatusPill status={row.status} />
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
          {canExpand && <DetailsToggle name={row.name} expanded={expanded} controls={detailsId} onToggle={() => onToggle(row.harness)} />}
        </div>
        <div className="mt-auto">
          <StatsLine running={row.running} liveAgents={row.liveAgents} lastSeenMs={row.lastSeenMs} now={now} className="px-3.5" />
          {hasCommands && (
            <div className="border-t px-3.5 pt-2">
              <InstallBlock row={row} id={row.harness} />
            </div>
          )}
        </div>
        {canExpand && (
          <div id={detailsId} className={cn("mt-auto border-t", !expanded && "hidden")}>
            <div className="px-3.5 py-3">
              <Block label="Find an existing install">
                <LocatorHelp kind={row.kind} names={row.programs} lookedIn={row.lookedIn} />
              </Block>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
