import { Button } from "../components/ui/button";
import { MyOfficeIcon } from "../ui/icons";
import { useSandbox } from "./store";
import { AssetPanel } from "./AssetPanel";
import { SandboxCanvas } from "./SandboxCanvas";
import { Toolbar } from "./Toolbar";
import { useOfficeFiles } from "./OfficeFiles";
import { NewOfficeDialog } from "./NewOfficeDialog";

/** My Office: the user's own office, edited on a tile grid. The store keeps the work while the view is closed. */
export function MyOfficeView() {
  const office = useSandbox((s) => s.office);
  const files = useOfficeFiles();

  return (
    <main aria-label="My Office" className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
      <Toolbar files={files} />
      {office === null ? (
        <div role="status" className="m-6 flex flex-col items-center gap-2 self-start rounded-xl border border-dashed px-6 py-12 text-center">
          <MyOfficeIcon aria-hidden className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">Create your first office</p>
          <p className="text-sm text-muted-foreground">Start from an office type and size, then paint floors, walls and furniture.</p>
          <div className="mt-2 flex items-center gap-2">
            <Button type="button" onClick={files.newOffice} disabled={files.busy}>New office</Button>
            <Button type="button" variant="outline" onClick={files.load} disabled={files.busy}>Load</Button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0">
          <div className="relative min-h-0 min-w-0 flex-1"><SandboxCanvas /></div>
          <AssetPanel />
        </div>
      )}
      <NewOfficeDialog open={files.newOpen} onOpenChange={files.setNewOpen} />
      {files.dialogs}
    </main>
  );
}
