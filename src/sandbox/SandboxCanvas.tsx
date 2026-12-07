import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { onWindowVisible } from "../ipc/backend";
import { wheelZoom } from "../office/camera";
import { ZoomControls } from "../office/ZoomControls";
import { actionForKey, ownedElsewhere } from "./keys";
import { PlacementBar } from "./PlacementBar";
import { roomColor, roomKind } from "./rooms";
import { SandboxScene } from "./scene";
import { useSandbox } from "./store";

/** A pan starts moving the view only past this many px, so a plain click does not jitter it (and stays a click). */
const DRAG_SLOP = 4;
/** CSS px an arrow key moves the view when nothing is in hand. */
const ARROW_PAN = 48;

/**
 * My Office's canvas: the pointer paints, places, erases and marks rooms; a drag with the Hand, in Select, with Space or
 * the middle button moves the view. Tool keys are window-wide (MyOfficeView); arrows, Enter and Space stay here, where
 * a focused button cannot be holding them.
 */
export function SandboxCanvas() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SandboxScene | null>(null);
  const [zoom, setZoom] = useState(1);
  /** Bumped by a camera move while something is pinned to the office in CSS px (the placement bar, room labels). */
  const [, setCamTick] = useState(0);
  const [grabbing, setGrabbing] = useState(false);
  const office = useSandbox((s) => s.office);
  const ghost = useSandbox((s) => s.ghost);
  const cursor = useSandbox((s) => s.cursor);
  const tool = useSandbox((s) => s.tool);
  const status = useSandbox((s) => s.status);
  const roomDraft = useSandbox((s) => s.roomDraft);
  const showRooms = useSandbox((s) => s.tab === "rooms");
  const background = useSandbox((s) => s.office?.background);
  /** The camera callback runs outside render; only pinned overlays need a re-render per camera move. */
  const follow = useRef(false);
  follow.current = ghost?.parked === true || showRooms;
  /** Read by the mount effect once the scene is ready: the selectors above can fire before it exists. */
  const latest = useRef({ office, ghost, cursor, tool, roomDraft, showRooms });
  latest.current = { office, ghost, cursor, tool, roomDraft, showRooms };
  /**
   * Where the pointer went down. pan: this gesture moves the view (Hand, Select, middle, Space+left). started: it has
   * passed the slop. click: a Select press that becomes a click (pick up an asset) if it never starts panning.
   */
  const press = useRef<{ x: number; y: number; pan: boolean; started: boolean; click: boolean } | null>(null);
  /** The cell the pointer is on, so a move inside one diamond does not re-render the store. */
  const last = useRef<string>("");
  const wheel = useRef(0); // touchpads send many small deltas; add them up to whole steps
  const space = useRef(false);

  useEffect(() => {
    const el = host.current!;
    const s = new SandboxScene();
    let ready = false;
    let disposed = false;
    // Pause rendering while the window is hidden; a second WebGL context is expensive. `document.hidden`
    // is not enough: a tray hide does not always report it, so the backend also says when it is visible.
    // Two independent facts, one rule — the live office gates on `document.hidden || !active` the same way.
    // A single flag would be last-event-wins: minimized then `visible=true` would start the ticker unseen.
    // The scene decides the rest: it pauses itself when nothing moves, and the next edit or pointer move wakes it.
    let docVisible = !document.hidden;
    let winVisible = true;
    const apply = () => s.setActive(docVisible && winVisible);
    // Every camera change re-renders while something is pinned to the office in CSS px.
    s.onZoom = (z) => {
      setZoom(z);
      if (follow.current) setCamTick((n) => n + 1);
    };
    s.init(el)
      .then(() => {
        if (disposed) return s.destroy();
        ready = true;
        scene.current = s;
        const now = latest.current;
        if (now.office) s.sync(now.office);
        s.setGhost(now.ghost);
        s.setCursor(now.tool.kind === "place" || now.tool.kind === "pan" ? null : now.cursor, now.tool.kind === "erase");
        s.setRooms(now.office?.rooms ?? [], now.roomDraft, now.showRooms);
        s.setBackground(now.office?.background);
        apply();
      })
      .catch((err) => {
        console.error("sandbox canvas failed to start", err);
        // A start that never finished still holds a WebGL context and its canvas: free them.
        s.destroy();
      });
    const visibility = () => {
      docVisible = !document.hidden;
      apply();
    };
    document.addEventListener("visibilitychange", visibility);
    const offVisible = onWindowVisible((visible) => {
      winVisible = visible;
      apply();
    }).catch(() => () => {});   // no app window to listen to (the website's demo): nothing to do
    // Pixi resizeTo follows window resizes only; panels opening or closing change the host too.
    const resize = new ResizeObserver(() => ready && el.clientWidth > 0 && s.app.resize());
    resize.observe(el);
    // + − 0 work wherever focus is in My Office, as the other builder keys do (keys.ts).
    const zoomKeys = (e: KeyboardEvent) => {
      if (!ready || ownedElsewhere(e)) return;
      const a = actionForKey(e);
      if (a?.kind === "zoom") s.zoomCentre(a.step);
      else if (a?.kind === "fit") s.fit();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", zoomKeys);
    // Wheel zooms around the pointer. A native listener, not React's passive onWheel: the page must not scroll too.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!ready) return;
      const r = el.getBoundingClientRect();
      const z = wheelZoom(wheel.current, e.deltaY);
      wheel.current = z.acc;
      if (z.steps) s.zoomBy(z.steps, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", zoomKeys);
      resize.disconnect();
      disposed = true;
      document.removeEventListener("visibilitychange", visibility);
      void offVisible.then((f) => f(), () => {});
      scene.current = null;
      if (ready) s.destroy();
    };
  }, []);

  useEffect(() => {
    if (office) scene.current?.sync(office);
  }, [office]);

  useEffect(() => {
    scene.current?.setGhost(ghost);
  }, [ghost]);

  useEffect(() => {
    // The ghost draws its own diamonds and the hand marks nothing; every other tool shows the hover mark.
    scene.current?.setCursor(tool.kind === "place" || tool.kind === "pan" ? null : cursor, tool.kind === "erase");
  }, [cursor, tool]);

  useEffect(() => {
    scene.current?.setRooms(office?.rooms ?? [], roomDraft, showRooms);
  }, [office?.rooms, roomDraft, showRooms]);

  useEffect(() => {
    scene.current?.setBackground(background);
  }, [background]);

  /** The cell under the pointer (the top corner of its diamond). */
  const tile = (e: { clientX: number; clientY: number }): { tx: number; ty: number } | null => {
    const s = scene.current;
    const el = host.current;
    if (!s || !el) return null;
    const r = el.getBoundingClientRect();
    return s.cellAt(e.clientX - r.left, e.clientY - r.top);
  };

  const store = () => useSandbox.getState();
  const endGesture = () => {
    press.current = null;
    setGrabbing(false);
    store().release();
  };

  const pointer =
    grabbing ? "cursor-grabbing" : tool.kind === "pan" ? "cursor-grab" : tool.kind === "place" || tool.kind === "select" ? "cursor-default" : "cursor-crosshair";

  return (
    <div
      className="relative h-full w-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      tabIndex={0}
      role="group"
      aria-label="Office builder. Arrows move the asset in hand or the view, Enter places it, Space and drag moves the view. Tool keys: V select, H hand, F floor, W wall, P repaint, E eraser, M rooms; R rotate, Esc put down, Delete remove, + and − zoom, 0 fit"
      data-tour="canvas"
      onKeyDown={(e) => {
        // Keys belong to the canvas only when it has focus itself: a button or input inside it
        // (Remove, Delete asset, Zoom) must keep Enter and Space for itself.
        if (e.target !== e.currentTarget) return;
        if (e.key === " ") {
          space.current = true;
          e.preventDefault();
          return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const st = store();
        // Tile axes, not screen diagonals: up is −y (up-right on screen). With nothing in hand the arrows look around.
        const arrow: Record<string, [number, number, number, number]> = {
          ArrowUp: [0, -1, 0, ARROW_PAN],
          ArrowDown: [0, 1, 0, -ARROW_PAN],
          ArrowLeft: [-1, 0, ARROW_PAN, 0],
          ArrowRight: [1, 0, -ARROW_PAN, 0],
        };
        const move = arrow[e.key];
        if (move) {
          if (st.ghost) st.nudge(move[0], move[1]);
          else scene.current?.panBy(move[2], move[3]);
        } else if (e.key === "Enter") st.confirm();
        else return;
        e.preventDefault();
      }}
      onKeyUp={(e) => {
        if (e.key === " ") space.current = false;
      }}
      onBlur={() => (space.current = false)}
    >
      <div
        ref={host}
        className={cn("absolute inset-0 overflow-hidden bg-office-backdrop", pointer)}
        role="img"
        aria-label="Office canvas"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.currentTarget.parentElement?.focus({ preventScroll: true });
          const r = e.currentTarget.getBoundingClientRect();
          scene.current?.burstAt(e.clientX - r.left, e.clientY - r.top);
          press.current = null;
          if (e.button === 2) {
            // Picks the asset under the pointer; nothing to pan or paint.
            const t = tile(e);
            if (t) store().edit(t.tx, t.ty);
            return;
          }
          if (e.button !== 0 && e.button !== 1) return;
          // A stroke, a room or a pan keeps going outside the canvas until the button is let go.
          e.currentTarget.setPointerCapture(e.pointerId);
          const kind = store().tool.kind;
          if (e.button === 1 || space.current || kind === "pan" || kind === "select") {
            press.current = { x: e.clientX, y: e.clientY, pan: true, started: false, click: e.button === 0 && !space.current && kind === "select" };
            return;
          }
          press.current = { x: e.clientX, y: e.clientY, pan: false, started: false, click: false };
          const t = tile(e);
          if (t) store().press(t.tx, t.ty);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p?.pan) {
            // A pan: nothing moves until the pointer has clearly travelled, so a Select click stays a click.
            if (!p.started && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= DRAG_SLOP) return;
            if (!p.started) setGrabbing(true);
            scene.current?.panBy(e.clientX - p.x, e.clientY - p.y);
            press.current = { ...p, x: e.clientX, y: e.clientY, started: true };
            return;
          }
          const t = tile(e);
          if (!t) {
            // The margin is no cell: drop the hover mark, but never the parked ghost (fix: `hover(null)` keeps it).
            if (last.current !== "") {
              last.current = "";
              store().hover(null);
            }
            return;
          }
          // The pointer moved onto a new cell: follow it, and paint while the left button is held.
          const key = `${t.tx},${t.ty}`;
          if (last.current !== key) {
            last.current = key;
            store().hover(t);
          }
          // Only a stroke opened by a press on the canvas paints: a sweep in from the asset panel must not.
          if (e.buttons === 1 && press.current && !press.current.pan) store().drag(t.tx, t.ty);
        }}
        onPointerUp={(e) => {
          const p = press.current;
          // A Select press that never panned is a click: pick up the asset there, or move the one in hand.
          if (p?.click && !p.started) {
            const t = tile(e);
            if (t) store().press(t.tx, t.ty);
          }
          endGesture();
        }}
        onPointerCancel={endGesture}
        onPointerLeave={() => {
          last.current = "";
          store().hover(null);
        }}
        onDoubleClick={() => scene.current?.fit()}
      />
      {showRooms &&
        office?.rooms.map((r) => {
          const at = scene.current?.screenOf(r.tx + r.w / 2, r.ty + r.h / 2);
          if (!at) return null;
          return (
            <span
              key={r.area}
              aria-hidden
              className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm shadow-black/30"
              style={{ left: at.x, top: at.y }}
            >
              <span className="size-2 rounded-full" style={{ background: roomColor(r.area) }} />
              {roomKind(r.area)?.label ?? r.area}
            </span>
          );
        })}
      <ZoomControls zoom={zoom} onIn={() => scene.current?.zoomCentre(1)} onOut={() => scene.current?.zoomCentre(-1)} onFit={() => scene.current?.fit()} />
      {ghost?.parked && <PlacementBar screenOf={(tx, ty) => scene.current?.screenOf(tx, ty) ?? { x: 0, y: 0 }} />}
      {status && (
        <p role="status" aria-live="polite" className="pointer-events-none absolute bottom-3 left-3 max-w-[24rem] truncate rounded-md bg-surface-raised/90 px-2 py-1 text-xs text-foreground shadow-sm">
          {status}
        </p>
      )}
    </div>
  );
}
