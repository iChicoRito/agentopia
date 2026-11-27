import { useEffect, useRef, useState } from "react";
import { onWindowVisible } from "../ipc/backend";
import { wheelZoom } from "../office/camera";
import { ZoomControls } from "../office/ZoomControls";
import { PlacementBar } from "./PlacementBar";
import { SandboxScene } from "./scene";
import { useSandbox } from "./store";

/** A middle or Space pan starts moving the view only past this many px, so a plain click does not jitter it. */
const DRAG_SLOP = 4;

/** My Office's canvas: the pointer paints, the ghost follows, and the keys match the toolbar's buttons. */
export function SandboxCanvas() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SandboxScene | null>(null);
  const [zoom, setZoom] = useState(1);
  /** Bumped by a pan so the parked ghost's PlacementBar follows the camera (it is positioned in CSS px). */
  const [, setCamTick] = useState(0);
  const office = useSandbox((s) => s.office);
  const ghost = useSandbox((s) => s.ghost);
  const cursor = useSandbox((s) => s.cursor);
  const tool = useSandbox((s) => s.tool);
  const status = useSandbox((s) => s.status);
  /** The camera callback runs outside render, and only a parked ghost needs a re-render per camera move. */
  const parked = useRef(false);
  parked.current = ghost?.parked === true;
  /** Read by the mount effect once the scene is ready: the selectors above can fire before it exists. */
  const latest = useRef({ office, ghost, cursor, tool });
  latest.current = { office, ghost, cursor, tool };
  /** Where the pointer went down, whether this gesture pans (middle or Space+left), and whether it has passed the slop yet. */
  const press = useRef<{ x: number; y: number; pan: boolean; started: boolean } | null>(null);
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
    let docVisible = !document.hidden;
    let winVisible = true;
    const apply = () => (docVisible && winVisible ? s.start() : s.stop());
    // Every camera change re-renders: the ghost's PlacementBar is positioned in CSS px and must follow.
    s.onZoom = (z) => {
      setZoom(z);
      if (parked.current) setCamTick((n) => n + 1);
    };
    s.init(el)
      .then(() => {
        if (disposed) return s.destroy();
        ready = true;
        scene.current = s;
        if (latest.current.office) s.sync(latest.current.office);
        s.setGhost(latest.current.ghost);
        s.setCursor(latest.current.tool.kind === "place" ? null : latest.current.cursor);
        apply();
      })
      .catch((err) => console.error("sandbox canvas failed to start", err));
    const visibility = () => {
      docVisible = !document.hidden;
      apply();
    };
    document.addEventListener("visibilitychange", visibility);
    const offVisible = onWindowVisible((visible) => {
      winVisible = visible;
      apply();
    });
    // Pixi resizeTo follows window resizes only; panels opening or closing change the host too.
    const resize = new ResizeObserver(() => ready && el.clientWidth > 0 && s.app.resize());
    resize.observe(el);
    return () => {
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
    // The ghost draws its own diamonds; every other tool shows the hover mark.
    scene.current?.setCursor(tool.kind === "place" ? null : cursor);
  }, [cursor, tool]);

  /** The cell under the pointer (the top corner of its diamond). */
  const tile = (e: { clientX: number; clientY: number }): { tx: number; ty: number } | null => {
    const s = scene.current;
    const el = host.current;
    if (!s || !el) return null;
    const r = el.getBoundingClientRect();
    return s.cellAt(e.clientX - r.left, e.clientY - r.top);
  };

  const store = () => useSandbox.getState();

  return (
    <div
      className="relative h-full w-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      tabIndex={0}
      role="group"
      aria-label="Office builder. Keys: arrows move, R rotate, Enter place, Esc cancel, Delete remove, + zoom in, − zoom out, 0 fit"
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
        const s = scene.current;
        const st = store();
        switch (e.key) {
          // Tile axes, not screen diagonals: up is −y (up-right on screen).
          case "ArrowUp":
            st.nudge(0, -1);
            break;
          case "ArrowDown":
            st.nudge(0, 1);
            break;
          case "ArrowLeft":
            st.nudge(-1, 0);
            break;
          case "ArrowRight":
            st.nudge(1, 0);
            break;
          case "r":
          case "R":
            st.rotate();
            break;
          case "Enter":
            st.confirm();
            break;
          case "Escape":
            st.cancel();
            break;
          case "Delete":
          case "Backspace":
            st.remove();
            break;
          case "+":
          case "=":
            s?.zoomCentre(1);
            break;
          case "-":
          case "_":
            s?.zoomCentre(-1);
            break;
          case "0":
            s?.fit();
            break;
          default:
            return;
        }
        e.preventDefault();
      }}
      onKeyUp={(e) => {
        if (e.key === " ") space.current = false;
      }}
      onBlur={() => (space.current = false)}
    >
      <div
        ref={host}
        className="absolute inset-0 overflow-hidden bg-office-backdrop"
        role="img"
        aria-label="Office canvas"
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const z = wheelZoom(wheel.current, e.deltaY);
          wheel.current = z.acc;
          if (z.steps) scene.current?.zoomBy(z.steps, e.clientX - r.left, e.clientY - r.top);
        }}
        onPointerDown={(e) => {
          e.currentTarget.parentElement?.focus({ preventScroll: true });
          press.current = null;
          if (e.button === 2) {
            // Picks the asset under the pointer; nothing to pan or paint.
            const t = tile(e);
            if (t) store().edit(t.tx, t.ty);
            return;
          }
          if (e.button === 1 || (e.button === 0 && space.current)) {
            press.current = { x: e.clientX, y: e.clientY, pan: true, started: false };
            return;
          }
          if (e.button !== 0) return;
          press.current = { x: e.clientX, y: e.clientY, pan: false, started: false };
          const t = tile(e);
          if (t) store().press(t.tx, t.ty);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p?.pan) {
            // A middle or Space pan: nothing moves until the pointer has clearly travelled.
            if (!p.started && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= DRAG_SLOP) return;
            p.started = true;
            scene.current?.panBy(e.clientX - p.x, e.clientY - p.y);
            press.current = { x: e.clientX, y: e.clientY, pan: true, started: true };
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
        onPointerUp={() => (press.current = null)}
        onPointerLeave={() => {
          press.current = null;
          last.current = "";
          store().hover(null);
        }}
        onDoubleClick={() => scene.current?.fit()}
      />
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
