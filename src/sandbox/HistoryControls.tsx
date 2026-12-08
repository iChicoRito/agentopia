/**
 * Undo and Redo: one step back through the office's changes, and one step forward again after an undo.
 * Both buttons are disabled when there is nothing to undo or redo. The store plays the undo sound, so the
 * buttons stay silent.
 */
import { Redo2, Undo2 } from "lucide-react";
import { cn } from "cn";
import { IconButton } from "../ui/IconButton";
import { useSandbox } from "./store";

/** The Undo and Redo buttons, side by side. `side` is where their tooltip opens. */
export function HistoryControls({ className, side = "bottom" }: { className?: string; side?: "top" | "bottom" }) {
  const canUndo = useSandbox((s) => s.canUndo);
  const canRedo = useSandbox((s) => s.canRedo);
  const undo = useSandbox((s) => s.undo);
  const redo = useSandbox((s) => s.redo);

  return (
    <div role="group" aria-label="Undo and redo" className={cn("flex items-center gap-1", className)}>
      <IconButton type="button" aria-label="Undo" aria-keyshortcuts="Control+Z" tooltip="Undo (Ctrl+Z)" side={side} sound={false} onClick={undo} disabled={!canUndo}>
        <Undo2 className="size-4" />
      </IconButton>
      <IconButton type="button" aria-label="Redo" aria-keyshortcuts="Control+Y" tooltip="Redo (Ctrl+Y)" side={side} sound={false} onClick={redo} disabled={!canRedo}>
        <Redo2 className="size-4" />
      </IconButton>
    </div>
  );
}
