import { cn } from "cn";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import type { Harness } from "../../types/agent";
import { ChevronDownIcon } from "../icons";
import type { IntegrationRow } from "../integrationRows";
import { InstallBlock } from "./InstallBlock";
import { HarnessAvatar } from "./pieces";

/** A coding app that is not on this computer, with its install command behind Details. */
export function MissingCard({ row, expanded, onToggle, onChanged }: {
  row: IntegrationRow;
  expanded: boolean;
  onToggle: (harness: Harness) => void;
  onChanged: () => void;
}) {
  const detailsId = `integration-install-${row.harness}`;
  return (
    <Card className="h-full gap-0 bg-card/60 py-0">
      <div className="flex flex-1 flex-col">
        <div className="flex items-start gap-2.5 px-4 pt-3.5 pb-3">
          <HarnessAvatar name={row.name} muted />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm leading-5 font-semibold text-muted-foreground">{row.name}</h3>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Not on this computer.</p>
          </div>
        </div>
        {row.install && (
          <div className="mt-auto flex items-center justify-end border-t px-2 py-1.5">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => onToggle(row.harness)}
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={`Details for ${row.name}`}
              className="shrink-0 gap-1 px-2 text-muted-foreground"
            >
              Details
              <ChevronDownIcon aria-hidden className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
            </Button>
          </div>
        )}
        {row.install && (
          <div id={detailsId} className={cn("border-t", !expanded && "hidden")}>
            <div className="px-4 py-3">
              <InstallBlock row={row} onChanged={onChanged} />
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
