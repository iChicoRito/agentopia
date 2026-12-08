// The Office Builder demo page, shown in an iframe on the landing page. It runs the app's own builder (src/sandbox/)
// on an unsaved office, so nothing is written anywhere and no app (Tauri) call is made.
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./builder.css";
import "../../../src/sandbox/cursors.css";
import { TooltipProvider } from "../../../src/components/ui/tooltip";
import { AssetPanel } from "../../../src/sandbox/AssetPanel";
import { HistoryControls } from "../../../src/sandbox/HistoryControls";
import { useBuilderKeys } from "../../../src/sandbox/MyOfficeView";
import { newOffice } from "../../../src/sandbox/presets";
import { SandboxCanvas } from "../../../src/sandbox/SandboxCanvas";
import { useSandbox } from "../../../src/sandbox/store";
import { ToolDock, ToolHint } from "../../../src/sandbox/ToolDock";
import { SoundScope } from "../../../src/sound/scope";
import { RESET_MESSAGE } from "../sections/BuilderDemo";

/** The starting room: an empty 12 x 12 Startup loft (wood floor, walls with windows). Reset brings it back. */
const startOver = () => useSandbox.getState().open(newOffice("Demo office", 12, 12, "startup"), false);

function Demo() {
  const open = useSandbox((s) => s.office !== null);

  useEffect(() => {
    startOver();
    const onMessage = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data === RESET_MESSAGE) startOver();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The app's keyboard shortcuts; saving and the tour do nothing here.
  useBuilderKeys(() => {}, () => {}, open);

  if (!open) return null;
  return (
    <SoundScope.Provider value="sandbox">
      <main aria-label="Office Builder demo" className="flex h-full min-h-0 min-w-0">
        <div className="relative min-h-0 min-w-0 flex-1">
          <SandboxCanvas />
          <ToolDock />
          <ToolHint />
          {/* Above the canvas's status line, which also sits at the bottom left. */}
          <HistoryControls side="top" className="absolute bottom-14 left-3 z-10" />
        </div>
        <AssetPanel live={false} />
      </main>
    </SoundScope.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <Demo />
    </TooltipProvider>
  </StrictMode>,
);
