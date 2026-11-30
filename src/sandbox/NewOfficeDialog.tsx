import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { listOffices } from "../ipc/backend";
import { SoundScope } from "../sound/scope";
import { playUi } from "../sound/ui";
import { floorGids } from "./catalog";
import { asLayout } from "./format";
import { OfficeThumb } from "./OfficeThumb";
import { editOffice, existingName, nameProblem, newOffice, OFFICE_TYPES, SIZE_PRESETS, uniqueName } from "./presets";
import { officeToDoc } from "./resolve";
import { Thumb } from "./Thumb";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, type OfficeTypeId, type SandboxOffice } from "./types";

const MEDIUM = SIZE_PRESETS[1];
/** The preview draws every office in a frame at least this big, so a Small office looks small next to a Large one. */
const LARGE = SIZE_PRESETS[2];
const DEFAULT_NAME = "My office";

const sizeOk = (n: number) => Number.isInteger(n) && n >= OFFICE_MIN_SIDE && n <= OFFICE_MAX_SIDE;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** `a`, `a and b`, `a, b and c`. */
const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** A saved office the dialog edits instead of creating one. live: agents work in it. */
export interface EditTarget {
  name: string;
  office: SandboxOffice;
  live: boolean;
}

type Props = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Writes the new or edited office. The dialog closes once it resolves, and shows why when it rejects. */
  onSubmit(office: SandboxOffice): Promise<void>;
  edit?: EditTarget;
};

/**
 * The office dialog: a name, a size and a type, with a picture of the office they make. New office creates it (saved at
 * once, so the name must be free); with `edit` it changes a saved office, and the picture shows that office itself with
 * whatever a smaller size would cut.
 */
export function NewOfficeDialog({ open, onOpenChange, onSubmit, edit }: Props) {
  const [name, setName] = useState(DEFAULT_NAME);
  const [size, setSize] = useState<string>("medium");
  const [width, setWidth] = useState(MEDIUM.width);
  const [height, setHeight] = useState(MEDIUM.height);
  const [type, setType] = useState<OfficeTypeId>("startup");
  const [saved, setSaved] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** The user typed a name: the free default must not replace it when the office list arrives. */
  const typed = useRef(false);

  // Each opening starts again: from the office being edited, or from a Medium Startup office with a free name.
  useEffect(() => {
    if (!open) return;
    const o = edit?.office;
    setName(o?.name ?? DEFAULT_NAME);
    setSize(o ? (SIZE_PRESETS.find((p) => p.width === o.width && p.height === o.height)?.id ?? "custom") : MEDIUM.id);
    setWidth(o?.width ?? MEDIUM.width);
    setHeight(o?.height ?? MEDIUM.height);
    setType(o?.type ?? "startup");
    setFailure(null);
    setBusy(false);
    typed.current = false;
    let alive = true;
    listOffices().then(
      (list) => {
        if (!alive) return;
        setSaved(list);
        if (!o && !typed.current) setName(uniqueName(list, DEFAULT_NAME));
      },
      () => alive && setSaved([]),
    );
    return () => {
      alive = false;
    };
    // Only an opening resets the form; `edit` is read as it is at that moment.
  }, [open]);

  const preset = SIZE_PRESETS.find((p) => p.id === size);
  const w = preset ? preset.width : width;
  const h = preset ? preset.height : height;
  const clean = name.trim();
  const hit = existingName(saved, clean);
  // Saved at once, so a taken name is an error; an edit may keep its own name, in any case.
  const taken = hit !== null && (!edit || hit.toLowerCase() !== edit.name.toLowerCase());
  const nameError = nameProblem(name) ?? (taken ? `“${hit}” is taken. Pick another name.` : null);
  const sizesOk = sizeOk(w) && sizeOk(h);
  const kind = OFFICE_TYPES.find((t) => t.id === type) ?? OFFICE_TYPES[0];
  const editing = edit?.office;
  const unchanged = editing !== undefined && clean === edit?.name && w === editing.width && h === editing.height && type === editing.type;

  // The office the dialog makes, drawn as it will open: a fresh one, or the edited one with what no longer fits cut.
  const shape = useMemo(() => {
    if (!sizesOk) return null;
    if (!editing) return { office: newOffice("preview", w, h, type), cut: null };
    return editOffice(editing, { name: editing.name, width: w, height: h, type });
  }, [sizesOk, w, h, type, editing]);
  const preview = useMemo(() => (shape ? officeToDoc(shape.office) : null), [shape]);
  // Agents work in the edited office: say so when the change takes away what they need.
  const breaksLive = useMemo(
    () => Boolean(edit?.live && editing && preview && "errors" in asLayout(preview) && !("errors" in asLayout(officeToDoc(editing)))),
    [edit?.live, editing, preview],
  );

  const cut = shape?.cut;
  const losses = cut
    ? [cut.assets && `removes ${count(cut.assets, "asset")}`, cut.rooms && `removes ${count(cut.rooms, "room")}`, cut.clipped && `makes ${count(cut.clipped, "room")} smaller`].filter(
        (s): s is string => Boolean(s),
      )
    : [];
  const notes = [
    ...(losses.length ? [`This size ${listed(losses)}.`] : []),
    ...(breaksLive ? ["Agents work in this office. After this change it misses something they need, so they use the Default office until it is fixed."] : []),
  ];

  const submit = () => {
    if (busy || nameError !== null || !sizesOk || unchanged) return;
    const office = editing ? editOffice(editing, { name: clean, width: w, height: h, type }).office : newOffice(clean, w, h, type);
    setBusy(true);
    setFailure(null);
    onSubmit(office)
      .then(
        () => {
          playUi("success");
          onOpenChange(false);
        },
        (e) => {
          playUi("error");
          setFailure(message(e));
        },
      )
      .finally(() => setBusy(false));
  };

  return (
    <SoundScope.Provider value="ui">
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label={edit ? "Edit office" : "New office"} className="max-h-[calc(100vh-3rem)] w-[min(56rem,calc(100vw-2rem))] gap-0 overflow-y-auto overscroll-contain p-0">
        <form
          className="grid"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <header className="grid gap-1 px-6 pt-6 pb-5">
            <DialogTitle className="text-lg font-semibold">{edit ? "Edit office" : "New office"}</DialogTitle>
            <DialogDescription>
              {edit ? `Change the name, size or type of “${edit.name}”.` : "Pick a name, a size and a type. You can change all of it later."}
            </DialogDescription>
          </header>

          <div className="grid gap-8 px-6 pb-6 md:grid-cols-[minmax(0,1fr)_18.5rem]">
            <div className="grid content-start gap-6">
              <div className="grid gap-2">
                <label htmlFor="office-name" className="text-sm font-medium text-foreground">
                  Name
                </label>
                <Input
                  id="office-name"
                  value={name}
                  onChange={(e) => {
                    typed.current = true;
                    setName(e.target.value);
                  }}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-invalid={nameError !== null}
                  aria-describedby="office-name-hint"
                />
                <p id="office-name-hint" className={cn("text-xs", nameError ? "text-destructive" : "text-muted-foreground")}>
                  {nameError ?? "Also the file name."}
                </p>
              </div>

              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">Size</legend>
                <div className="grid grid-cols-4 gap-2">
                  {SIZE_PRESETS.map((p) => (
                    <SelectCard key={p.id} group="office-size" value={p.id} checked={size === p.id} onSelect={() => setSize(p.id)} className="grid gap-2.5 p-3">
                      <SizeGlyph size={p} on={size === p.id} />
                      <span className="grid gap-0.5">
                        <span className="text-sm font-semibold">{p.label}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {p.width} × {p.height}
                        </span>
                      </span>
                    </SelectCard>
                  ))}
                  <SelectCard group="office-size" value="custom" checked={size === "custom"} onSelect={() => setSize("custom")} className="grid gap-2.5 p-3">
                    <SizeGlyph on={size === "custom"} />
                    <span className="grid gap-0.5">
                      <span className="text-sm font-semibold">Custom</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {OFFICE_MIN_SIDE} to {OFFICE_MAX_SIDE}
                      </span>
                    </span>
                  </SelectCard>
                </div>
                {size === "custom" && (
                  <div className="flex flex-wrap items-end gap-x-2 gap-y-1 pt-1">
                    {(
                      [
                        ["office-width", "Width", width, setWidth],
                        ["office-height", "Height", height, setHeight],
                      ] as const
                    ).map(([id, label, value, set], i) => (
                      <div key={id} className="flex items-end gap-2">
                        {i > 0 && (
                          <span aria-hidden className="pb-1.5 text-sm text-muted-foreground">
                            ×
                          </span>
                        )}
                        <div className="grid gap-1.5">
                          <label htmlFor={id} className="text-xs text-muted-foreground">
                            {label}
                          </label>
                          <Input
                            id={id}
                            type="number"
                            min={OFFICE_MIN_SIDE}
                            max={OFFICE_MAX_SIDE}
                            value={value}
                            onChange={(e) => set(Number(e.target.value))}
                            aria-invalid={!sizeOk(value)}
                            className="w-24 tabular-nums"
                          />
                        </div>
                      </div>
                    ))}
                    <span className="pb-1.5 text-xs text-muted-foreground">
                      tiles, {OFFICE_MIN_SIDE} to {OFFICE_MAX_SIDE} a side
                    </span>
                  </div>
                )}
              </fieldset>

              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium text-foreground">Type</legend>
                <div className="grid grid-cols-5 gap-2">
                  {OFFICE_TYPES.map((t) => (
                    <SelectCard
                      key={t.id}
                      group="office-type"
                      value={t.id}
                      checked={type === t.id}
                      onSelect={() => setType(t.id)}
                      className="grid justify-items-center gap-2 px-1.5 pt-2 pb-2.5 text-center"
                    >
                      <span className="grid h-11 w-full place-items-center rounded-md bg-office-backdrop">
                        <Thumb gid={floorGids(t.floor)?.base ?? 0} fit={40} />
                      </span>
                      <span className="text-xs leading-tight font-medium text-balance">{t.label}</span>
                    </SelectCard>
                  ))}
                </div>
                <p className="text-sm text-muted-foreground">
                  {kind.description} {edit && type !== edit.office.type && "Floors and walls still in the old type's style change with it; your own painting stays."}
                </p>
              </fieldset>

              {notes.length > 0 && (
                <div role="note" className="grid gap-1.5 rounded-lg bg-attention-panel px-3 py-2.5 text-sm text-attention">
                  {notes.map((n) => (
                    <p key={n} className="flex gap-2">
                      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                      {n}
                    </p>
                  ))}
                </div>
              )}
            </div>

            <figure className="grid content-start gap-3">
              <div className="overflow-hidden rounded-xl bg-office-backdrop ring-1 ring-foreground/10">
                {preview ? (
                  <OfficeThumb
                    map={preview}
                    frame={{ width: Math.max(LARGE.width, w), height: Math.max(LARGE.height, h) }}
                    label={`Preview: a ${w} by ${h} ${kind.label} office`}
                    className="aspect-[5/4] w-full"
                  />
                ) : (
                  <p className="grid aspect-[5/4] place-items-center px-6 text-center text-xs text-white/70">
                    Each side is {OFFICE_MIN_SIDE} to {OFFICE_MAX_SIDE} tiles.
                  </p>
                )}
              </div>
              <figcaption className="grid gap-0.5">
                <span className="text-sm font-medium text-foreground tabular-nums">
                  {sizesOk ? `${w} × ${h} tiles` : "No size yet"} · {kind.label}
                </span>
                <span className="text-xs text-muted-foreground">Drawn at the scale of Large, so sizes compare.</span>
              </figcaption>
            </figure>
          </div>

          {/* Pinned to the dialog's bottom edge: in a short window the form scrolls, the buttons stay in reach. */}
          <footer className="sticky bottom-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-t bg-surface-raised px-6 py-4">
            <p role={failure ? "alert" : undefined} className={cn("mr-auto min-w-0 text-xs wrap-anywhere", failure ? "text-destructive" : "text-muted-foreground")}>
              {failure ?? (edit ? "Changes are written to the saved file." : "The office saves itself as you build.")}
            </p>
            <div className="flex gap-2">
              <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
              <Button type="submit" sound={false} disabled={busy || nameError !== null || !sizesOk || unchanged}>
                {edit ? "Save changes" : "Create office"}
              </Button>
            </div>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
    </SoundScope.Provider>
  );
}

/**
 * A choice that shows its own state: the whole card is the label, selected reads from a heavier brand edge and a tint,
 * and the radio itself stays for keyboards and screen readers only (no dot).
 */
function SelectCard({ group, value, checked, onSelect, className, children }: {
  group: string;
  value: string;
  checked: boolean;
  onSelect(): void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "cursor-pointer rounded-lg border text-foreground transition-[border-color,background-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
        checked ? "border-brand bg-brand/7 ring-1 ring-brand" : "border-border hover:border-foreground/25 hover:bg-muted/40",
        className,
      )}
    >
      <input
        type="radio"
        name={group}
        value={value}
        checked={checked}
        onChange={() => {
          playUi("click");
          onSelect();
        }}
        className="sr-only"
      />
      {children}
    </label>
  );
}

/** A size at a glance: its footprint drawn against Large, the biggest preset; Custom is a dashed outline. */
function SizeGlyph({ size, on }: { size?: { width: number; height: number }; on: boolean }) {
  return (
    <span aria-hidden className="relative block h-5 w-[1.625rem] rounded-[3px] bg-foreground/6">
      {size ? (
        <span
          className={cn("absolute bottom-0 left-0 rounded-[3px] transition-colors duration-150", on ? "bg-brand" : "bg-foreground/30")}
          style={{ width: `${(size.width / LARGE.width) * 100}%`, height: `${(size.height / LARGE.height) * 100}%` }}
        />
      ) : (
        <span className={cn("absolute inset-0 rounded-[3px] border border-dashed transition-colors duration-150", on ? "border-brand" : "border-foreground/40")} />
      )}
    </span>
  );
}
