import { Fragment, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { Button } from "../components/ui/button";
import { playSandbox } from "../sound/sandbox";
import { SHORTCUTS } from "./keys";
import { useSandbox } from "./store";
import { Kbd } from "./ToolDock";
import type { PanelTab } from "./types";

/** Set once the tour has been finished or skipped, so it starts by itself only the first time (per computer). */
const SEEN_KEY = "myoffice.tourSeen";

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true; // no storage: never force the tour on every visit
  }
}

export function markTourSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // no storage: the tour may start again next time, which is harmless
  }
}

/** Which side of the spotlit part the card prefers; "over" puts it inside a part as big as the office itself. */
export type Side = "right" | "left" | "bottom" | "top" | "over";
type Rect = { left: number; top: number; width: number; height: number };
type Step = { target?: string; title: string; body: ReactNode; side?: Side; tab?: PanelTab };

const STEPS: readonly Step[] = [
  {
    title: "Welcome to My Office",
    body: "Build an office for your agents: paint floors and walls, place furniture, then mark the rooms they work in. This tour shows each part of the builder. Esc skips it.",
  },
  {
    target: "[data-tour='files']",
    title: "Your office file",
    body: "Start a new office, open a saved one, or save a copy under a new name. Every change saves by itself; the note beside the name says when it is saved. The arrows next to these buttons undo and redo changes (Ctrl+Z, Ctrl+Y). The arrow on the far left goes back to the My Office start screen.",
    side: "bottom",
  },
  {
    target: "[data-tour='tools']",
    title: "Tools",
    body: "Select (V), Hand (H), Floor brush (F), Wall brush (W), Repaint (P), Eraser (E) and Rooms (M). The tool in hand glows amber.",
    side: "right",
  },
  {
    target: "[data-tour='canvas']",
    title: "The office",
    body: "Click to place or paint. In Select, click a placed asset to pick it up, then click where it goes, turn it (R) or remove it (Delete); the bar above it does the same. Drag with the Hand or in Select, hold Space, or use the middle button to move the view. Scroll to zoom.",
    side: "over",
  },
  {
    target: "[data-tour='hint']",
    title: "What a click does",
    body: "This line always says what the tool in hand does. Esc puts anything down and goes back to Select.",
    side: "bottom",
  },
  {
    target: "[data-tour='asset-tabs']",
    title: "Panel tabs",
    body: "Floors, walls, seating, furniture, decor, equipment, and the background around the office. The keys 1 to 7 switch between them.",
    side: "left",
    tab: "floors",
  },
  {
    target: "[data-tour='asset-grid']",
    title: "Assets",
    body: "Click an asset to pick it up; click it again or press Esc to put it down. Desks, partitions, doors, boards and signs come in several finishes, and a strip above the list swaps them. The Legacy switch adds older art.",
    side: "left",
    tab: "floors",
  },
  {
    target: "[data-tour='rooms']",
    title: "Rooms",
    body: "Agents need five rooms: Reception, Engineering, Meeting room, Library and Lounge. Pick a room, then drag on the floor to mark it. Chairs, sofas and shelves inside become places agents use.",
    side: "left",
    tab: "rooms",
  },
  {
    target: "[role='toolbar'][aria-label='Zoom']",
    title: "Zoom",
    body: "Zoom out (−), in (+), or fit the whole office (0). A double-click on the office fits it too.",
    side: "top",
  },
  {
    target: "[data-tour='live']",
    title: "Make it the live office",
    body: "When the five rooms are ready, this saves the office and makes it the one your agents work in. It also shows under My offices on the My Office page.",
    side: "bottom",
  },
  {
    target: "[data-tour='help']",
    title: "Keys",
    body: (
      <div className="grid gap-2.5">
        <p>Press ? or this button to see the tour again.</p>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs">
          {SHORTCUTS.map((s) => (
            <Fragment key={s.keys}>
              <dt className="justify-self-start">
                <Kbd className="bg-muted text-foreground">{s.keys}</Kbd>
              </dt>
              <dd>{s.what}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
    ),
    side: "bottom",
  },
];

/** Space between the spotlit part and its ring, between the ring and the card, and the card and the window's edge. */
const PAD = 6;
const GAP = 14;
const EDGE = 12;

/**
 * Where the tour card goes: beside the spotlit part on its preferred side when it fits there, else on the first side
 * that fits, else centred; always inside the window. No part (the welcome step): centred.
 */
export function placeCard(hole: Rect | null, card: { w: number; h: number }, side: Side, view: { w: number; h: number }): { left: number; top: number } {
  const centre = { left: (view.w - card.w) / 2, top: (view.h - card.h) / 2 };
  const clamp = (v: number, hi: number) => Math.round(Math.min(Math.max(v, EDGE), Math.max(EDGE, hi)));
  const inside = (p: { left: number; top: number }) => ({ left: clamp(p.left, view.w - card.w - EDGE), top: clamp(p.top, view.h - card.h - EDGE) });
  if (!hole) return inside(centre);
  const right = hole.left + hole.width;
  const bottom = hole.top + hole.height;
  const cx = hole.left + hole.width / 2;
  const cy = hole.top + hole.height / 2;
  const options: Record<Side, { left: number; top: number; fits: boolean }> = {
    right: { left: right + GAP, top: cy - card.h / 2, fits: right + GAP + card.w <= view.w - EDGE },
    left: { left: hole.left - GAP - card.w, top: cy - card.h / 2, fits: hole.left - GAP - card.w >= EDGE },
    bottom: { left: cx - card.w / 2, top: bottom + GAP, fits: bottom + GAP + card.h <= view.h - EDGE },
    top: { left: cx - card.w / 2, top: hole.top - GAP - card.h, fits: hole.top - GAP - card.h >= EDGE },
    // Inside the part, near its bottom: the office fills the view, so beside it there is no room.
    over: { left: cx - card.w / 2, top: bottom - card.h - 3 * GAP, fits: card.h + 4 * GAP <= hole.height },
  };
  const order: Side[] = [side, "right", "left", "bottom", "top"];
  const pick = order.map((s) => options[s]).find((o) => o.fits);
  return inside(pick ?? centre);
}

/**
 * The guided tour, game-tutorial style: each step dims the window and spotlights the part it explains, with a card
 * beside it. `root` is My Office's own element, so a part with the same name elsewhere (the live office's zoom) is
 * never picked. Esc or Skip ends it; the panel tab it switched is put back.
 */
export function Tour({ root, onClose }: { root: RefObject<HTMLElement | null>; onClose(): void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const [hole, setHole] = useState<Rect | null>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [cardSize, setCardSize] = useState({ w: 336, h: 180 });
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  // Put back the panel the user had when the tour ends.
  useLayoutEffect(() => {
    const before = useSandbox.getState().tab;
    return () => useSandbox.getState().setTab(before);
  }, []);

  useLayoutEffect(() => {
    if (step.tab) useSandbox.getState().setTab(step.tab);
    const measure = () => {
      setView({ w: window.innerWidth, h: window.innerHeight });
      const el = step.target ? root.current?.querySelector(step.target) : null;
      const r = el?.getBoundingClientRect();
      setHole(r && r.width > 0 && r.height > 0 ? { left: r.left - PAD, top: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 } : null);
    };
    measure();
    // A panel this step switched renders after this effect: measure again once it has.
    const raf = requestAnimationFrame(() => requestAnimationFrame(measure));
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [step, root]);

  // The card's height changes with each step's text; place it by its real size.
  useLayoutEffect(() => {
    const el = card.current;
    if (el) setCardSize((prev) => (prev.w === el.offsetWidth && prev.h === el.offsetHeight ? prev : { w: el.offsetWidth, h: el.offsetHeight }));
  });

  const go = (to: number) => {
    if (to < 0) return;
    playSandbox("tour-step");
    if (to >= STEPS.length) onClose();
    else setI(to);
  };
  const at = placeCard(hole, cardSize, step.side ?? "bottom", view);
  const dim = "0 0 0 200vmax rgb(0 0 0 / 0.6)";

  return (
    <DialogPrimitive.Root open modal disablePointerDismissal onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        {/* The page stays visible but out of reach while the tour runs. */}
        <div aria-hidden className="fixed inset-0 z-50" />
        <div
          aria-hidden
          className={cn("pointer-events-none fixed z-50 rounded-xl transition-[left,top,width,height] duration-300 ease-out", hole && "ring-2 ring-selected-edge")}
          style={hole ? { ...hole, boxShadow: dim } : { left: "50%", top: "50%", width: 0, height: 0, boxShadow: dim }}
        />
        <DialogPrimitive.Popup
          ref={card}
          initialFocus={next}
          className="fixed z-50 grid w-[21rem] max-w-[calc(100vw-1.5rem)] gap-3 rounded-xl bg-surface-raised p-4 text-foreground shadow-2xl ring-1 shadow-black/40 ring-foreground/10 transition-[left,top] duration-300 ease-out outline-none"
          style={{ left: at.left, top: at.top }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(i + 1);
            else if (e.key === "ArrowLeft") go(i - 1);
            else return;
            e.preventDefault();
          }}
        >
          <DialogPrimitive.Title className="text-base leading-snug font-semibold">{step.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description render={<div />} className="text-sm leading-relaxed text-muted-foreground">
            {step.body}
          </DialogPrimitive.Description>
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground tabular-nums">
              {i + 1} of {STEPS.length}
            </span>
            <div className="ml-auto flex items-center gap-2">
              {!last && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  sound={false}
                  onClick={() => {
                    playSandbox("tour-step");
                    onClose();
                  }}
                >
                  Skip
                </Button>
              )}
              {i > 0 && (
                <Button type="button" variant="outline" size="sm" sound={false} onClick={() => go(i - 1)}>
                  Back
                </Button>
              )}
              <Button ref={next} type="button" size="sm" sound={false} onClick={() => go(i + 1)}>
                {last ? "Finish" : "Next"}
              </Button>
            </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
