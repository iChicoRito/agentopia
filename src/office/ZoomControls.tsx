import { ExpandIcon, MinusIcon, PlusIcon } from "../ui/icons";
import { IconButton } from "../ui/IconButton";
import { MAX_ZOOM, MIN_ZOOM } from "./camera";

type Props = { zoom: number; onIn: () => void; onOut: () => void; onFit: () => void };

/** Zoom out, zoom in and fit the whole office; the keys −, + and 0 do the same while the office has focus. */
export function ZoomControls({ zoom, onIn, onOut, onFit }: Props) {
  return (
    <div role="toolbar" aria-label="Zoom" className="absolute right-3 bottom-3 flex items-center gap-0.5 rounded-lg border bg-surface-raised p-1 shadow-md shadow-black/20">
      <IconButton type="button" variant="ghost" sound={false} onClick={onOut} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out" tooltip="Zoom out (−)">
        <MinusIcon className="size-4" />
      </IconButton>
      <span className="w-9 text-center text-xs font-medium text-foreground tabular-nums" aria-live="polite" aria-label={`Zoom ${zoom} times`}>
        {zoom}×
      </span>
      <IconButton type="button" variant="ghost" sound={false} onClick={onIn} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in" tooltip="Zoom in (+)">
        <PlusIcon className="size-4" />
      </IconButton>
      <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
      <IconButton type="button" variant="ghost" sound={false} onClick={onFit} aria-label="Fit the whole office" tooltip="Fit the whole office (0)">
        <ExpandIcon className="size-4" />
      </IconButton>
    </div>
  );
}
