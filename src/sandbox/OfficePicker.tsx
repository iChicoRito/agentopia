import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { SquarePen, Trash2, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "../components/ui/context-menu";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { listOffices, OFFICE_LAYOUT_PREFIX, readLayout, readOffice } from "../ipc/backend";
import { DEFAULT_TSJ, parseLayout } from "../office/layout";
import { SoundScope } from "../sound/scope";
import { PlusIcon } from "../ui/icons";
import { fromTmj } from "./format";
import { OfficeThumb } from "./OfficeThumb";
import type { Drawable } from "./picture";
import { OFFICE_TYPES } from "./presets";

/** An office as its card shows it: the picture, whether agents can work in it and its size line, or why it cannot be opened. */
type Saved = { map: Drawable; ready: boolean; line: string } | { errors: string[] };

/**
 * Files read for the cards. Cleared each time a list of cards appears (the picker opens, the start page mounts), so a
 * file saved a moment ago is read again.
 */
const cache = new Map<string, Promise<Saved>>();

/** Forget every read file, before a fresh list of cards. */
export const forgetSavedOffices = () => cache.clear();

function readSaved(name: string): Promise<Saved> {
  let p = cache.get(name);
  if (!p) {
    p = readOffice(name).then(
      (text): Saved => {
        const parsed = fromTmj(text);
        if ("errors" in parsed) return { errors: parsed.errors };
        const doc = parsed.doc;
        const type = OFFICE_TYPES.find((t) => t.id === doc.officeType)?.label ?? doc.officeType;
        // The live office's own check, so "Ready for agents" means what the live office will accept.
        return { map: doc, ready: "map" in parseLayout(text, DEFAULT_TSJ), line: `${doc.width} × ${doc.height} · ${type}` };
      },
      (e): Saved => ({ errors: [String(e)] }),
    );
    cache.set(name, p);
  }
  return p;
}

/** A saved office's file, read once its card scrolls into view; null until then. */
function useSaved(name: string, ref: RefObject<HTMLElement | null>): Saved | null {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    const el = ref.current!;
    let alive = true;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      void readSaved(name).then((s) => alive && setSaved(s));
    });
    seen.observe(el);
    return () => {
      alive = false;
      seen.disconnect();
    };
  }, [name, ref]);
  return saved;
}

/** A small label on a card's picture. */
function Badge({ tone, children }: { tone: "live" | "ready" | "bad"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm shadow-black/30",
        tone === "live" && "bg-emerald-400 text-emerald-950",
        tone === "ready" && "bg-white/90 text-zinc-900",
        tone === "bad" && "bg-amber-300 text-amber-950",
      )}
    >
      {children}
    </span>
  );
}

/** What every office card shows: the picture with its badges, then the name, size and type (or why it cannot be read). */
function CardFace({ name, saved, live, extra }: { name: string; saved: Saved | null; live: boolean; extra?: ReactNode }) {
  const map = saved && "map" in saved ? saved.map : null;
  return (
    <>
      <span className="relative block aspect-[16/10] bg-office-backdrop">
        {saved === null ? (
          <span aria-hidden className="absolute inset-3 animate-pulse rounded-lg bg-white/5" />
        ) : map ? (
          <OfficeThumb map={map} className="absolute inset-2" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-amber-300">
            <TriangleAlert aria-hidden className="size-6" />
          </span>
        )}
        <span className="absolute top-2 left-2 flex flex-wrap gap-1">
          {live && <Badge tone="live">Live</Badge>}
          {extra}
          {saved && "map" in saved && saved.ready && !live && <Badge tone="ready">Ready for agents</Badge>}
          {saved && "errors" in saved && <Badge tone="bad">Can't open</Badge>}
        </span>
      </span>
      <span className="grid gap-0.5 px-3 py-2.5 text-left">
        <span className="truncate text-sm font-semibold text-foreground" title={name}>
          {name}
        </span>
        <span className="truncate text-xs text-muted-foreground tabular-nums" title={saved && "errors" in saved ? saved.errors.join("\n") : undefined}>
          {saved === null ? "Reading…" : "map" in saved ? saved.line : saved.errors[0]}
        </span>
      </span>
    </>
  );
}

const CARD = "group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-[border-color,box-shadow,translate]";

const USE_CARD = cn(CARD, "border-border text-left outline-none hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-lg hover:shadow-black/20 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60");

/** A built-in office on the start page: one click makes it the live office. The app never edits or deletes it. */
export function BuiltinTile({ name, map, live, disabled, onUse }: { name: string; map: Drawable; live: boolean; disabled?: boolean; onUse(): void }) {
  return (
    <button type="button" onClick={onUse} disabled={disabled} aria-label={`Use ${name}`} className={USE_CARD}>
      {/* ready: false: a built-in office is always usable, so it shows no "Ready for agents" badge. */}
      <CardFace name={name} saved={{ map, ready: false, line: `${map.width} × ${map.height}` }} live={live} extra={<Badge tone="ready">Built-in</Badge>} />
    </button>
  );
}

/** A layout from the layouts folder: one click makes it the live office. The app never edits or deletes it. */
export function LayoutTile({ name, live, disabled, onUse }: { name: string; live: boolean; disabled?: boolean; onUse(): void }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    let alive = true;
    setSaved(null);
    readLayout(name).then(
      (text) => {
        if (!alive) return;
        const parsed = parseLayout(text, DEFAULT_TSJ);
        setSaved("map" in parsed ? { map: parsed.map, ready: true, line: `${parsed.map.width} × ${parsed.map.height}` } : { errors: parsed.errors });
      },
      (e) => alive && setSaved({ errors: [String(e)] }),
    );
    return () => {
      alive = false;
    };
  }, [name]);
  return (
    <button type="button" onClick={onUse} disabled={disabled} aria-label={`Use ${name}`} className={USE_CARD}>
      <CardFace name={name} saved={saved} live={live} />
    </button>
  );
}

/** A saved office on the start page: one click opens it; a right-click (or the Menu key) offers Edit and Delete. */
export function OfficeTile({ name, live, onOpen, onEdit, onDelete, disabled }: {
  name: string;
  live: boolean;
  onOpen(): void;
  onEdit(): void;
  onDelete(): void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const saved = useSaved(name, ref);
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <button
            ref={ref}
            type="button"
            onClick={onOpen}
            disabled={disabled}
            aria-label={`Open ${name}`}
            className={cn(
              CARD,
              "border-border outline-none hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-lg hover:shadow-black/20 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 data-popup-open:border-foreground/40",
            )}
          />
        }
      >
        <CardFace name={name} saved={saved} live={live} />
      </ContextMenuTrigger>
      <ContextMenuContent aria-label={`${name} actions`}>
        {/* A file that cannot be read has nothing to edit; it can still be deleted. */}
        <ContextMenuItem onClick={onEdit} disabled={disabled || (saved !== null && "errors" in saved)}>
          <SquarePen aria-hidden />
          Edit office…
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={onDelete} disabled={disabled}>
          <Trash2 aria-hidden />
          Delete office…
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** The first card: start a new office, game-save style. */
export function NewOfficeTile({ onClick, disabled, className }: { onClick(): void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/20 text-sm font-medium text-muted-foreground transition-colors outline-none hover:border-foreground/40 hover:bg-muted/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
        className,
      )}
    >
      <span className="grid size-10 place-items-center rounded-full bg-muted text-foreground">
        <PlusIcon aria-hidden className="size-5" />
      </span>
      New office
    </button>
  );
}

/** One saved office in the picker: a radio card, so the arrow keys move between them; a double-click opens it. */
function PickerCard({ name, checked, live, onSelect, onOpen }: { name: string; checked: boolean; live: boolean; onSelect(): void; onOpen(): void }) {
  const ref = useRef<HTMLLabelElement>(null);
  const saved = useSaved(name, ref);
  return (
    <label
      ref={ref}
      onDoubleClick={onOpen}
      className={cn(CARD, "cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", checked ? "border-selected-edge ring-2 ring-selected-edge/50" : "border-border hover:border-foreground/25")}
    >
      <input type="radio" name="saved-office" value={name} checked={checked} onChange={onSelect} className="sr-only" />
      <CardFace name={name} saved={saved} live={live} />
    </label>
  );
}

type Props = {
  open: boolean;
  onOpenChange(open: boolean): void;
  onOpen(name: string): void;
  onNew(): void;
  /** The layout the live office draws, to mark the saved office agents work in. */
  liveLayout: string;
  busy: boolean;
  /** Why the last open failed, shown under the cards. */
  error: ReactNode;
};

/** The saved offices as cards with pictures, from the builder's Open button: pick one and open it, or start a new office. */
export function OfficePicker({ open, onOpenChange, onOpen, onNew, liveLayout, busy, error }: Props) {
  const [names, setNames] = useState<string[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  // A fresh list each time, so a file saved a moment ago is there. A failure shows the error alone, not "none yet".
  useEffect(() => {
    if (!open) return;
    forgetSavedOffices();
    setNames(null);
    setPicked(null);
    setListError(null);
    listOffices().then(
      (list) => setNames([...list].sort((a, b) => a.localeCompare(b))),
      (e) => setListError(String(e)),
    );
  }, [open]);

  const choose = () => picked && !busy && onOpen(picked);

  return (
    <SoundScope.Provider value="ui">
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label="Open a saved office" className="max-h-[calc(100vh-3rem)] w-[min(56rem,calc(100vw-2rem))] grid-rows-[auto_minmax(0,1fr)_auto]">
        <div className="grid gap-1">
          <DialogTitle>Open office</DialogTitle>
          <DialogDescription>
            {names === null ? "The offices saved on this computer." : `${names.length} ${names.length === 1 ? "office" : "offices"} saved on this computer.`}
          </DialogDescription>
        </div>

        <div className="-m-1 min-h-0 overflow-y-auto p-1">
          {listError ? (
            <p className="text-sm text-destructive">The saved offices could not be read: {listError}</p>
          ) : (
            <div
              role="radiogroup"
              aria-label="Saved offices"
              className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3"
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
                e.preventDefault();
                choose();
              }}
            >
              <NewOfficeTile onClick={onNew} />
              {names === null
                ? [0, 1, 2].map((i) => <span key={i} aria-hidden className="min-h-40 animate-pulse rounded-xl bg-muted/60" />)
                : names.map((name) => (
                    <PickerCard
                      key={name}
                      name={name}
                      checked={picked === name}
                      live={liveLayout === OFFICE_LAYOUT_PREFIX + name}
                      onSelect={() => setPicked(name)}
                      onOpen={() => {
                        setPicked(name);
                        if (!busy) onOpen(name);
                      }}
                    />
                  ))}
            </div>
          )}
          {names?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No saved offices yet. Build one and save it, and it shows up here.</p>}
        </div>

        <div className="grid gap-3">
          {error}
          <div className="flex items-center justify-end gap-2">
            <p className="mr-auto hidden text-xs text-muted-foreground sm:block">Double-click a card to open it.</p>
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button sound={false} onClick={choose} disabled={busy || !picked}>
              Open
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    </SoundScope.Provider>
  );
}
