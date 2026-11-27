import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "cn";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { listOffices } from "../ipc/backend";
import { floorGids } from "./catalog";
import { OfficeThumb } from "./OfficeThumb";
import { nameProblem, newOffice, OFFICE_TYPES, SIZE_PRESETS } from "./presets";
import { officeToDoc } from "./resolve";
import { useSandbox } from "./store";
import { Thumb } from "./Thumb";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, type OfficeTypeId } from "./types";

const MEDIUM = SIZE_PRESETS[1];
/** The preview draws every office in a frame at least this big, so a Small office looks small next to a Large one. */
const LARGE = SIZE_PRESETS[2];

const sizeOk = (n: number) => Number.isInteger(n) && n >= OFFICE_MIN_SIDE && n <= OFFICE_MAX_SIDE;

/** Pick a name, a size and an office type, see the office it makes, then open it in the sandbox. */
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
  const sizesOk = sizeOk(w) && sizeOk(h);
  const typeLabel = OFFICE_TYPES.find((t) => t.id === type)?.label ?? type;
  // The office Create makes, drawn as it will open: the type's floor and walls at the chosen size.
  const preview = useMemo(() => (sizesOk ? officeToDoc(newOffice("preview", w, h, type)) : null), [sizesOk, w, h, type]);

  const create = () => {
    if (!nameOk || !sizesOk) return;
    useSandbox.getState().open(newOffice(name.trim(), w, h, type), false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label="New office" className="max-h-[calc(100vh-3rem)] w-[min(54rem,calc(100vw-2rem))] overflow-y-auto">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <div className="grid gap-1">
            <DialogTitle>New office</DialogTitle>
            <DialogDescription>Pick a name, a size and a type. The picture shows the office you get; you can change everything later.</DialogDescription>
          </div>

          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
            <div className="grid content-start gap-5">
              <div className="grid gap-1.5">
                <label htmlFor="new-office-name" className="text-sm font-medium text-foreground">
                  Name
                </label>
                <Input
                  id="new-office-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-invalid={!nameOk}
                  aria-describedby="new-office-name-hint"
                />
                <p id="new-office-name-hint" className="text-xs text-muted-foreground">
                  {problem ?? "This is also the file name."}
                </p>
              </div>

              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">Size</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SIZE_PRESETS.map((p) => (
                    <RadioCard key={p.id} name="new-office-size" value={p.id} checked={size === p.id} onSelect={() => setSize(p.id)}>
                      <span className="text-sm font-semibold text-foreground">{p.label}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {p.width} × {p.height}
                      </span>
                    </RadioCard>
                  ))}
                  <RadioCard name="new-office-size" value="custom" checked={size === "custom"} onSelect={() => setSize("custom")}>
                    <span className="text-sm font-semibold text-foreground">Custom</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {OFFICE_MIN_SIDE} to {OFFICE_MAX_SIDE}
                    </span>
                  </RadioCard>
                </div>
                {size === "custom" && (
                  <div className="flex flex-wrap gap-3">
                    {(
                      [
                        ["new-office-width", "Width", width, setWidth],
                        ["new-office-height", "Height", height, setHeight],
                      ] as const
                    ).map(([id, label, value, set]) => (
                      <div key={id} className="grid gap-1.5">
                        <label htmlFor={id} className="text-xs text-muted-foreground">
                          {label} (tiles)
                        </label>
                        <Input
                          id={id}
                          type="number"
                          min={OFFICE_MIN_SIDE}
                          max={OFFICE_MAX_SIDE}
                          value={value}
                          onChange={(e) => set(Number(e.target.value))}
                          aria-invalid={!sizeOk(value)}
                          className="w-28"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </fieldset>

              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">Type</legend>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
                  {OFFICE_TYPES.map((t) => (
                    <RadioCard
                      key={t.id}
                      name="new-office-type"
                      value={t.id}
                      checked={type === t.id}
                      onSelect={() => setType(t.id)}
                      art={<Thumb gid={floorGids(t.floor)?.base ?? 0} fit={40} />}
                    >
                      <span className="text-sm font-semibold text-foreground">{t.label}</span>
                      <span className="text-xs leading-snug text-muted-foreground">{t.description}</span>
                    </RadioCard>
                  ))}
                </div>
              </fieldset>
            </div>

            <figure className="grid content-start gap-2 md:sticky md:top-0">
              <div className="relative overflow-hidden rounded-xl bg-office-backdrop ring-1 ring-foreground/10">
                {preview ? (
                  <OfficeThumb map={preview} frame={{ width: Math.max(LARGE.width, w), height: Math.max(LARGE.height, h) }} label={`Preview: a ${w} by ${h} ${typeLabel} office`} className="aspect-[16/10] w-full" />
                ) : (
                  <p className="grid aspect-[16/10] place-items-center px-6 text-center text-xs text-white/70">
                    Each side is {OFFICE_MIN_SIDE} to {OFFICE_MAX_SIDE} tiles.
                  </p>
                )}
              </div>
              <figcaption className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground tabular-nums">
                  {sizesOk ? `${w} × ${h} tiles` : "No size yet"}
                </span>{" "}
                · {typeLabel}. Shown at the same scale as Large, so sizes compare.
              </figcaption>
            </figure>
          </div>

          {exists && (
            <Alert className="border-attention bg-attention-panel text-attention text-sm">
              A saved office called “{name.trim()}” already exists. Saving will ask before it is replaced.
            </Alert>
          )}

          {/* Pinned to the dialog's bottom edge: in a short window the form scrolls, Create stays in reach. */}
          <div className="sticky -bottom-6 -mx-6 -mb-6 flex justify-end gap-2 border-t bg-surface-raised px-6 py-4">
            <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
            <Button type="submit" disabled={!nameOk || !sizesOk}>
              Create office
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A radio card, as the Settings theme picker: the whole card is the label, the radio is visually hidden. */
function RadioCard({ name, value, checked, onSelect, art, children }: {
  name: string;
  value: string;
  checked: boolean;
  onSelect(): void;
  /** A picture on the card's left (a type's floor tile). */
  art?: ReactNode;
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
        {art && <span className="grid size-10 shrink-0 place-items-center rounded-md bg-office-backdrop">{art}</span>}
        <span className="grid min-w-0 gap-0.5">{children}</span>
      </span>
    </label>
  );
}
