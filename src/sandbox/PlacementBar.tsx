import { Check, RotateCw, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "../ui/IconButton";
import { useSandbox } from "./store";

/** The edge gap the bar keeps from the canvas, and the space it reserves above the ghost. */
const PAD = 8;
const LIFT = 48;

type Props = { screenOf: (tx: number, ty: number) => { x: number; y: number } };

/** ✓ ✕ ⟳ and Remove, floating above a parked ghost. Reads the store directly, like the toolbar. */
export function PlacementBar({ screenOf }: Props) {
  const ghost = useSandbox((s) => s.ghost);
  const confirm = useSandbox((s) => s.confirm);
  const cancel = useSandbox((s) => s.cancel);
  const rotate = useSandbox((s) => s.rotate);
  const remove = useSandbox((s) => s.remove);
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // The camera moves under the bar, so its spot is recomputed after every render.
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent || !ghost) {
      setAt(null);
      return;
    }
    const p = screenOf(ghost.tx, ghost.ty);
    const left = Math.min(Math.max(PAD, p.x - el.offsetWidth / 2), parent.clientWidth - el.offsetWidth - PAD);
    const top = Math.max(PAD, p.y - LIFT);
    // The same point again must not re-render: screenOf is a new closure every parent render.
    setAt((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [ghost, screenOf]);

  if (!ghost?.parked) return null;

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Placement"
      className="absolute flex items-center gap-0.5 rounded-lg border bg-surface-raised p-1 shadow-md shadow-black/20"
      style={{ left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" }}
    >
      <IconButton type="button" aria-label="Confirm placement" tooltip="Confirm (Enter)" sound={false} disabled={!ghost.check.ok} onClick={confirm}>
        <Check className="size-4" />
      </IconButton>
      <IconButton type="button" aria-label="Cancel placement" tooltip="Cancel (Esc)" sound={false} onClick={cancel}>
        <X className="size-4" />
      </IconButton>
      <IconButton type="button" aria-label="Rotate" tooltip="Rotate (R)" sound={false} onClick={rotate}>
        <RotateCw className="size-4" />
      </IconButton>
      {ghost.editing !== null && (
        <IconButton type="button" aria-label="Remove asset" tooltip="Remove (Delete)" sound={false} onClick={remove}>
          <Trash2 className="size-4" />
        </IconButton>
      )}
    </div>
  );
}
