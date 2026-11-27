import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { listOffices } from "../ipc/backend";
import { nameProblem, newOffice, OFFICE_TYPES, SIZE_PRESETS } from "./presets";
import { useSandbox } from "./store";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, type OfficeTypeId } from "./types";

const MEDIUM = SIZE_PRESETS[1];

/** Pick a name, a size and an office type, then open a fresh office in the sandbox. */
export function NewOfficeDialog({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const [name, setName] = useState("My office");
  const [size, setSize] = useState<string>("medium");
  const [width, setWidth] = useState(MEDIUM.width);
  const [height, setHeight] = useState(MEDIUM.height);
  const [type, setType] = useState<OfficeTypeId>("startup");
  const [exists, setExists] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("My office");
    setSize("medium");
    setWidth(MEDIUM.width);
    setHeight(MEDIUM.height);
    setType("startup");
  }, [open]);

  // Only a hint, not a blocker: saving asks before it replaces a file.
  useEffect(() => {
    if (!open) return;
    const wanted = name.trim().toLowerCase();
    listOffices()
      .then((names) => setExists(names.some((n) => n.toLowerCase() === wanted)))
      .catch(() => setExists(false));
  }, [open, name]);

  const preset = SIZE_PRESETS.find((p) => p.id === size);
  const w = preset ? preset.width : width;
  const h = preset ? preset.height : height;
  const problem = nameProblem(name);
  const nameOk = problem === null;
  const sizeOk = (n: number) => Number.isInteger(n) && n >= OFFICE_MIN_SIDE && n <= OFFICE_MAX_SIDE;

  const create = () => {
    useSandbox.getState().open(newOffice(name.trim(), w, h, type), false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label="New office">
        <div className="grid gap-1">
          <DialogTitle>New office</DialogTitle>
          <DialogDescription>Pick a name, a size and an office type. You can change everything later.</DialogDescription>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="new-office-name" className="text-sm font-medium text-foreground">
            Name
          </label>
          <Input
            id="new-office-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={!nameOk}
            aria-describedby="new-office-name-hint"
          />
          <p id="new-office-name-hint" className="text-xs text-muted-foreground">
            {problem ?? "This is also the file name."}
          </p>
        </div>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-foreground">Size</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
            {SIZE_PRESETS.map((p) => (
              <RadioCard key={p.id} name="new-office-size" value={p.id} checked={size === p.id} onSelect={() => setSize(p.id)}>
                <span className="text-sm font-semibold text-foreground">{p.label}</span>
                <span className="text-xs text-muted-foreground">{p.width} × {p.height}</span>
              </RadioCard>
            ))}
            <RadioCard name="new-office-size" value="custom" checked={size === "custom"} onSelect={() => setSize("custom")}>
              <span className="text-sm font-semibold text-foreground">Custom</span>
              <span className="text-xs text-muted-foreground">Any size</span>
            </RadioCard>
          </div>
          {size === "custom" && (
            <div className="flex gap-3">
              <div className="grid gap-1.5">
                <label htmlFor="new-office-width" className="text-xs text-muted-foreground">
                  Width
                </label>
                <Input
                  id="new-office-width"
                  type="number"
                  min={OFFICE_MIN_SIDE}
                  max={OFFICE_MAX_SIDE}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  aria-invalid={!sizeOk(width)}
                  className="w-24"
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="new-office-height" className="text-xs text-muted-foreground">
                  Height
                </label>
                <Input
                  id="new-office-height"
                  type="number"
                  min={OFFICE_MIN_SIDE}
                  max={OFFICE_MAX_SIDE}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  aria-invalid={!sizeOk(height)}
                  className="w-24"
                />
              </div>
            </div>
          )}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium text-foreground">Type</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            {OFFICE_TYPES.map((t) => (
              <RadioCard key={t.id} name="new-office-type" value={t.id} checked={type === t.id} onSelect={() => setType(t.id)}>
                <span className="text-sm font-semibold text-foreground">{t.label}</span>
                <span className="text-xs text-muted-foreground">{t.description}</span>
              </RadioCard>
            ))}
          </div>
        </fieldset>

        {exists && (
          <Alert className="border-attention bg-attention-panel text-attention text-sm">
            A saved office called “{name.trim()}” already exists. Saving will ask before it is replaced.
          </Alert>
        )}

        <div className="flex justify-end gap-2">
          <DialogClose render={<Button variant="outline">Cancel</Button>} />
          <Button onClick={create} disabled={!nameOk || !sizeOk(w) || !sizeOk(h)}>
            Create office
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A radio card, as the Settings theme picker: the whole card is the label, the radio is visually hidden. */
function RadioCard({ name, value, checked, onSelect, children }: {
  name: string;
  value: string;
  checked: boolean;
  onSelect(): void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "group cursor-pointer rounded-xl border p-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        checked ? "border-brand bg-brand/8" : "border-border hover:bg-muted/50",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} className="sr-only" />
      <span className="flex items-center gap-2.5 px-1">
        <span
          aria-hidden
          className={cn("grid size-4.5 shrink-0 place-items-center rounded-full border", checked ? "border-brand bg-brand" : "border-muted-foreground/50 bg-muted")}
        >
          {checked && <span className="size-1.5 rounded-full bg-brand-foreground" />}
        </span>
        <span className="grid min-w-0 gap-0.5">{children}</span>
      </span>
    </label>
  );
}
