import { ArrowLeft, CircleHelp } from "lucide-react";
import { Button } from "../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { IconButton } from "../ui/IconButton";
import { StatusDot } from "../ui/Page";
import { CopyIcon, FolderOpenIcon, OfficeIcon, PlusIcon, SaveIcon } from "../ui/icons";
import type { OfficeFiles } from "./OfficeFiles";
import { OFFICE_TYPES } from "./presets";
import { useSandbox } from "./store";

/**
 * The strip above the builder: Back to My Office's start screen, the office's name, size and type, whether it has
 * unsaved changes, the file actions, whether agents work in it (or the button that makes them), and the tour. The
 * empty state has its own buttons, so the strip shows only while an office is open.
 */
export function Toolbar({ files, onTour }: { files: OfficeFiles; onTour(): void }) {
  const office = useSandbox((s) => s.office);
  const dirty = useSandbox((s) => s.dirty);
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
        {dirty && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-attention-panel px-2 py-0.5 text-xs font-medium text-attention">
            <StatusDot className="bg-attention" />
            Unsaved
          </span>
        )}
        {/* Kept mounted: a live region that appears with its text is not announced. */}
        <span role="status" aria-live="polite" className="sr-only">
          {dirty ? "Unsaved changes" : ""}
        </span>
      </div>

      <div role="group" aria-label="Office file" data-tour="files" className="flex items-center gap-1">
        <IconButton type="button" aria-label="New office" tooltip="New office" side="bottom" onClick={files.newOffice} disabled={files.busy}>
          <PlusIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Open office" tooltip="Open a saved office" side="bottom" onClick={files.load} disabled={files.busy}>
          <FolderOpenIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Save" aria-keyshortcuts="Control+S" tooltip="Save (Ctrl+S)" side="bottom" onClick={() => files.save()} disabled={files.busy}>
          <SaveIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Save as" tooltip="Save a copy under a new name" side="bottom" onClick={files.saveAs} disabled={files.busy}>
          <CopyIcon className="size-4" />
        </IconButton>
      </div>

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
              <TooltipContent side="bottom">Agents work in this office. Saving it updates them.</TooltipContent>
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
