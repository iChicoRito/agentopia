import { Button } from "../components/ui/button";
import { IconButton } from "../ui/IconButton";
import { StatusDot } from "../ui/Page";
import { CopyIcon, FolderOpenIcon, PlusIcon, SaveIcon, ToolIcon } from "../ui/icons";
import { useSandbox } from "./store";
import { FLOORS, WALL_THEMES, assetById } from "./catalog";
import type { OfficeFiles } from "./OfficeFiles";
import type { Tool } from "./types";

/** The active tool in plain words. */
function toolLabel(tool: Tool): string {
  switch (tool.kind) {
    case "select": return "Select";
    case "place": return assetById(tool.asset)?.label ?? tool.asset;
    case "paint": return `Paint: ${assetById(tool.asset)?.label ?? tool.asset}`;
    case "floor": return `Floor: ${FLOORS.find((f) => f.id === tool.material)?.label ?? tool.material}`;
    case "wall": return `Wall: ${WALL_THEMES.find((w) => w.id === tool.theme)?.label ?? tool.theme}${tool.window ? " (window)" : ""}`;
  }
}

/** The strip at the top of My Office: office name, file actions, the active tool and the last status. */
export function Toolbar({ files }: { files: OfficeFiles }) {
  const office = useSandbox((s) => s.office);
  const dirty = useSandbox((s) => s.dirty);
  const tool = useSandbox((s) => s.tool);
  const status = useSandbox((s) => s.status);
  const setTool = useSandbox((s) => s.setTool);
  const name = office?.name;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card/60 px-3 py-2">
      <span className="min-w-0 max-w-56 truncate text-sm font-semibold text-foreground" title={name}>{name ?? "No office open"}</span>
      {dirty && <StatusDot className="bg-attention" pulse />}
      {/* Kept mounted: a live region that appears with its text is not announced. */}
      <span role="status" aria-live="polite" className="sr-only">{dirty ? "Unsaved changes" : ""}</span>
      <div className="flex items-center gap-1">
        <IconButton type="button" aria-label="New office" tooltip="New office" onClick={files.newOffice} disabled={files.busy}>
          <PlusIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Save" tooltip="Save" onClick={files.save} disabled={!office || files.busy}>
          <SaveIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Save as" tooltip="Save as" onClick={files.saveAs} disabled={!office || files.busy}>
          <CopyIcon className="size-4" />
        </IconButton>
        <IconButton type="button" aria-label="Load office" tooltip="Load office" onClick={files.load} disabled={files.busy}>
          <FolderOpenIcon className="size-4" />
        </IconButton>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
        <ToolIcon aria-hidden className="size-3.5" />
        {toolLabel(tool)}
      </span>
      {tool.kind !== "select" && (
        <Button type="button" variant="ghost" size="sm" onClick={() => setTool({ kind: "select" })}>
          Select (Esc)
        </Button>
      )}
      <span aria-live="polite" className="ml-auto truncate text-xs text-muted-foreground">{status}</span>
    </div>
  );
}
