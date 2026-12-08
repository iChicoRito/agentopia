import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { playSandbox } from "../sound/sandbox";
import { SoundScope } from "../sound/scope";
import { AssetPanel } from "./AssetPanel";
import { actionForKey, ownedElsewhere } from "./keys";
import { NewOfficeDialog } from "./NewOfficeDialog";
import { useOfficeFiles } from "./OfficeFiles";
import { SandboxCanvas } from "./SandboxCanvas";
import { StartScreen } from "./StartScreen";
import { useSandbox } from "./store";
import { Toolbar } from "./Toolbar";
import { pickTool, ToolDock, ToolHint } from "./ToolDock";
import { markTourSeen, Tour, tourSeen } from "./Tour";
import "./cursors.css";

/**
 * The builder's window-wide keys (keys.ts): tools, asset tabs, rotate, put down, remove, save and the tour. Zoom keys
 * are SandboxCanvas's, which owns the camera. Off while no office is open or the tour runs. Also used by the website's demo.
 */
export function useBuilderKeys(save: () => void, openTour: () => void, on: boolean) {
  const latest = useRef({ save, openTour });
  latest.current = { save, openTour };
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (ownedElsewhere(e)) return;
      const a = actionForKey(e);
      if (!a || a.kind === "zoom" || a.kind === "fit") return;
      const s = useSandbox.getState();
      switch (a.kind) {
        case "tool":
          pickTool(a.tool);
          break;
        case "tab":
          // An asset tab puts the room tool down, as the Assets switch does.
          if (s.tool.kind === "room") s.setTool({ kind: "select" });
          s.setTab(a.tab);
          playSandbox("tab");
          break;
        case "rotate":
          s.rotate();
          break;
        case "cancel":
          s.cancel();
          break;
        case "remove":
          // Nothing picked up: Backspace and Delete stay the browser's.
          if (s.ghost?.editing == null) return;
          s.remove();
          break;
        case "save":
          latest.current.save();
          break;
        case "undo":
          s.undo();
          break;
        case "redo":
          s.redo();
          break;
        case "tour":
          latest.current.openTour();
          break;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
}

/**
 * My Office: the user's own office, edited on a tile grid. The store keeps the work while the view is closed.
 * liveLayout, layoutError and onLayoutChange come from App's layout hook, so an office can become the one agents work in.
 */
export function MyOfficeView({ liveLayout, layoutError, onLayoutChange }: { liveLayout: string; layoutError: string | null; onLayoutChange(): void }) {
  const office = useSandbox((s) => s.office);
  const files = useOfficeFiles({ liveLayout, onLayoutChange });
  const root = useRef<HTMLElement>(null);
  const [tour, setTour] = useState(false);
  const open = office !== null;

  // The first time an office is open in the builder, the tour starts by itself.
  useEffect(() => {
    if (open && !tourSeen()) setTour(true);
  }, [open]);
  // Opened by the user: the toolbar's click is its sound; the tour that starts by itself stays silent.
  const openTour = () => setTour(true);
  useBuilderKeys(files.save, openTour, open && !tour);

  return (
    // Shared controls inside the builder (Button, Tabs, dialogs) play the sandbox's SoundCN sounds, not the general UI's.
    <SoundScope.Provider value="sandbox">
    {/* The toolbar shows only with an office open; without it the start page takes the whole view. */}
    <main ref={root} aria-label="My Office" className={cn("relative grid min-h-0 min-w-0 overflow-hidden", open ? "grid-rows-[auto_minmax(0,1fr)]" : "grid-rows-[minmax(0,1fr)]")}>
      <Toolbar files={files} onTour={openTour} />
      {open ? (
        <div className="flex min-h-0 min-w-0">
          <div className="relative min-h-0 min-w-0 flex-1">
            <SandboxCanvas />
            <ToolDock />
            <ToolHint />
          </div>
          <AssetPanel onUseLive={files.useAsLive} live={files.live} />
        </div>
      ) : (
        <StartScreen files={files} liveLayout={liveLayout} layoutError={layoutError} onLayoutChange={onLayoutChange} />
      )}
      <NewOfficeDialog open={files.newOpen} onOpenChange={files.setNewOpen} onSubmit={files.create} />
      {files.dialogs}
      {tour && open && (
        <Tour
          root={root}
          onClose={() => {
            markTourSeen();
            setTour(false);
          }}
        />
      )}
    </main>
    </SoundScope.Provider>
  );
}
