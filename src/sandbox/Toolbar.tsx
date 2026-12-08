import { ArrowLeft, CircleHelp, CloudAlert, CloudCheck, LoaderCircle } from "lucide-react";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { IconButton } from "../ui/IconButton";
import { StatusDot } from "../ui/Page";
import { CopyIcon, FolderOpenIcon, OfficeIcon, PlusIcon } from "../ui/icons";
import { HistoryControls } from "./HistoryControls";
import type { OfficeFiles } from "./OfficeFiles";
import { OFFICE_TYPES } from "./presets";
import { useSandbox } from "./store";

/**
 * Whether the office's changes are on disk: "Saving…" while a change waits for its write or is being written, then
 * "Saved"; "Not saved" with Retry when a write failed. Only a failure is announced: a "Saved" after every brush
 * stroke would talk over the user.
 */
function SaveStatus({ files }: { files: OfficeFiles }) {
  const dirty = useSandbox((s) => s.dirty);
  const failed = dirty && files.saveError !== null;
  const pending = dirty || files.saving;
  const Icon = failed ? CloudAlert : pending ? LoaderCircle : CloudCheck;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span
        title={failed ? (files.saveError ?? undefined) : undefined}
        className={cn(
          "inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-medium",
          failed ? "bg-attention-panel text-attention" : "text-muted-foreground",
        )}
      >
        <Icon aria-hidden className={cn("size-3.5", pending && !failed && "animate-spin")} />
        {failed ? "Not saved" : pending ? "Saving…" : "Saved"}
      </span>
      {failed && (
        <Button type="button" variant="outline" size="xs" onClick={files.save}>
          Retry
        </Button>
      )}
      {/* Kept mounted: a live region that appears with its text is not announced. */}
      <span role="status" aria-live="polite" className="sr-only">
        {failed ? `Changes not saved: ${files.saveError}` : ""}
      </span>
    </div>
  );
}

/**
 * The strip above the builder: Back to My Office's start screen, the office's name, size and type, whether its
 * changes are saved (they save by themselves), the file actions, whether agents work in it (or the button that makes
 * them), and the tour. The empty state has its own buttons, so the strip shows only while an office is open.
 */
export function Toolbar({ files, onTour }: { files: OfficeFiles; onTour(): void }) {
  const office = useSandbox((s) => s.office);
  if (!office) return null;
  const type = OFFICE_TYPES.find((t) => t.id === office.type)?.label ?? office.type;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <IconButton type="button" size="icon" aria-label="Back to My Office" tooltip="Back to My Office" side="bottom" onClick={files.back} disabled={files.busy} data-tour="back">
          <ArrowLeft className="size-4" />
        </IconButton>
        <div className="min-w-0">
          <h2 className="max-w-56 truncate text-sm leading-tight font-semibold text-foreground" title={office.name}>
            {office.name}
          </h2>
          <p className="text-xs leading-tight text-muted-foreground tabular-nums">
            {office.width} × {office.height} · {type}
          </p>
        </div>
        <SaveStatus files={files} />
      </div>

      <div role="group" aria-label="Office file" data-tour="files" className="flex items-center gap-1">
        <IconButton type="button" aria-label="New office" tooltip="New office" side="bottom" onClick={files.newOffice} disabled={files.busy}>
          <PlusIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Open office" tooltip="Open a saved office" side="bottom" onClick={files.load} disabled={files.busy}>
          <FolderOpenIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Save a copy" tooltip="Save a copy under a new name" side="bottom" onClick={files.saveAs} disabled={files.busy}>
          <CopyIcon className="size-4" />
        </IconButton>
      </div>

      <HistoryControls />

      <div className="ml-auto flex items-center gap-2">
        <span data-tour="live" className="inline-flex">
          {files.live ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full border border-positive/30 bg-positive/10 px-2.5 text-xs font-medium text-positive outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                }
              >
                <StatusDot className="bg-positive" pulse />
                Live office
              </TooltipTrigger>
              <TooltipContent side="bottom">Agents work in this office. They get your changes when you leave the builder.</TooltipContent>
            </Tooltip>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={files.useAsLive} disabled={files.busy}>
              <OfficeIcon aria-hidden />
              Use as live office
            </Button>
          )}
        </span>
        <IconButton type="button" aria-label="Tour and shortcuts" aria-keyshortcuts="?" tooltip="Tour and shortcuts (?)" side="bottom" onClick={onTour} data-tour="help">
          <CircleHelp className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}
