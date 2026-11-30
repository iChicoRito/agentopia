import { useEffect, useState } from "react";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "../components/ui/dialog";
import { listLayouts, listOffices, OFFICE_LAYOUT_PREFIX, openLayoutsFolder } from "../ipc/backend";
import { BUILTIN_MAP, DEFAULT_MAP } from "../office/layout";
import { playSandbox } from "../sound/sandbox";
import { PageHeader } from "../ui/Page";
import { NewOfficeDialog, type EditTarget } from "./NewOfficeDialog";
import { setLayout, type OfficeFiles } from "./OfficeFiles";
import { BuiltinTile, forgetSavedOffices, LayoutTile, NewOfficeTile, OfficeTile } from "./OfficePicker";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * My Office with no office open: the start page. Built-in offices, then the offices saved on this computer, then the
 * ones in the layouts folder, each as a card with its picture. One click opens a saved office or makes a built-in or
 * layout office the one agents work in; a saved office's right-click offers Edit and Delete.
 */
export function StartScreen({ files, liveLayout, layoutError, onLayoutChange }: {
  files: OfficeFiles;
  /** The layout the live office draws, to mark the card agents work in. */
  liveLayout: string;
  /** Why the chosen layout could not be loaded; the Default office is shown instead. */
  layoutError: string | null;
  /** Redraw the live office after its layout changed. */
  onLayoutChange(): void;
}) {
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Bumped after an edit or a delete: the list and every card's picture are read again. */
  const [version, setVersion] = useState(0);
  /** Names of the layouts-folder files; null until read. */
  const [layouts, setLayouts] = useState<string[] | null>(null);
  const [layoutsError, setLayoutsError] = useState<string | null>(null);
  /** A card's office is being made the live one. */
  const [switching, setSwitching] = useState(false);
  /** The office in the Edit dialog. Kept after the dialog closes, so its closing frames still show that office. */
  const [editing, setEditing] = useState<Omit<EditTarget, "live"> | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  /** Why the last edit, delete, layout switch or folder open could not be done. */
  const [failure, setFailure] = useState<string | null>(null);

  // Read fresh on every visit (Back from the builder included) and after each change, so the cards show the files.
  useEffect(() => {
    forgetSavedOffices();
    listOffices().then(
      (list) => setNames([...list].sort((a, b) => a.localeCompare(b))),
      (e) => {
        setError(String(e));
        setNames([]);
      },
    );
    listLayouts().then(
      (list) => setLayouts([...list].sort((a, b) => a.localeCompare(b))),
      (e) => {
        setLayoutsError(String(e));
        setLayouts([]);
      },
    );
  }, [version]);

  const edit = (name: string) => {
    setFailure(null);
    files.readSaved(name).then(
      (office) => {
        setEditing({ name, office });
        setEditOpen(true);
      },
      (e) => {
        playSandbox("error");
        setFailure(`“${name}” cannot be edited: ${message(e)}`);
      },
    );
  };

  const confirmDelete = () => {
    const name = deleting;
    if (!name || removing) return;
    setRemoving(true);
    setFailure(null);
    files
      .deleteSaved(name)
      .then(
        () => {
          playSandbox("office-delete");
          setVersion((v) => v + 1);
        },
        (e) => {
          playSandbox("error");
          setFailure(`“${name}” could not be deleted: ${message(e)}`);
        },
      )
      .finally(() => {
        setRemoving(false);
        setDeleting(null);
      });
  };

  /** Make the built-in office or layout agents work in; a failure says why and keeps the old one. */
  const switchTo = (layout: string) => {
    if (switching) return;
    setSwitching(true);
    setFailure(null);
    setLayout(layout, onLayoutChange)
      .catch((e) => {
        playSandbox("error");
        setFailure(`The office could not be switched: ${message(e)}`);
      })
      .finally(() => setSwitching(false));
  };

  const openFolder = () => {
    setFailure(null);
    openLayoutsFolder().then(
      () => {
        playSandbox("open");
        setVersion((v) => v + 1);
      },
      (e) => {
        playSandbox("error");
        setFailure(`The layouts folder could not be opened: ${message(e)}`);
      },
    );
  };

  // A local folder list takes a moment; showing nothing avoids a flash of the wrong screen.
  if (names === null) return null;

  const folderButton = (
    <Button variant="outline" size="sm" type="button" sound={false} onClick={openFolder}>
      Open layouts folder
    </Button>
  );

  const dialogs = (
    <>
      <NewOfficeDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        edit={editing ? { ...editing, live: files.isLive(editing.name) } : undefined}
        onSubmit={(office) => (editing ? files.updateSaved(editing.name, office).then(() => setVersion((v) => v + 1)) : Promise.resolve())}
      />
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && !removing && setDeleting(null)}>
        <AlertDialogContent>
          <div className="grid gap-1">
            <AlertDialogTitle>Delete “{deleting}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The office file is removed from this computer. This cannot be undone.
              {deleting !== null && files.isLive(deleting) && " Agents work in this office now; they move back to the Default office."}
            </AlertDialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <AlertDialogClose render={<Button variant="outline" disabled={removing}>Cancel</Button>} />
            <Button variant="destructive" sound={false} onClick={confirmDelete} disabled={removing}>
              Delete office
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-5">
      <PageHeader title="My Office" description="Pick the office your agents work in, or build your own. Right-click a saved office to edit or delete it.">
        {layouts !== null && layouts.length === 0 && folderButton}
      </PageHeader>
      {layoutError && (
        <Alert className="mb-4 border-attention bg-attention-panel wrap-anywhere text-attention">
          {layoutError}. The Default office is shown.
        </Alert>
      )}
      {failure && (
        <Alert variant="destructive" className="mb-4 text-sm wrap-anywhere whitespace-pre-line">
          {failure}
        </Alert>
      )}

      <section>
        <h3 className="mb-3 text-sm font-semibold text-foreground">Built-in offices</h3>
        <div role="group" aria-label="Built-in offices" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
          <BuiltinTile name="Default office" map={DEFAULT_MAP} live={liveLayout === "default"} disabled={switching} onUse={() => switchTo("default")} />
          <BuiltinTile name="Built-in office" map={BUILTIN_MAP} live={liveLayout === "@builtin"} disabled={switching} onUse={() => switchTo("@builtin")} />
        </div>
      </section>

      <section className="mt-8">
        <h3 className="mb-3 text-sm font-semibold text-foreground">My offices</h3>
        {error && (
          <Alert variant="destructive" className="mb-4 text-sm wrap-anywhere">
            The saved offices could not be read: {error}
          </Alert>
        )}
        <div role="group" aria-label="My offices" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
          <NewOfficeTile onClick={files.newOffice} disabled={files.busy} />
          {names.map((name) => (
            <OfficeTile
              // The version in the key re-reads a card's picture after its office was edited.
              key={`${name}#${version}`}
              name={name}
              live={liveLayout === OFFICE_LAYOUT_PREFIX + name}
              onOpen={() => files.open(name)}
              onEdit={() => edit(name)}
              onDelete={() => {
                setFailure(null);
                setDeleting(name);
              }}
              disabled={files.busy}
            />
          ))}
        </div>
        {names.length === 0 && !error && <p className="mt-3 text-sm text-muted-foreground">No offices saved yet. Build one and it shows up here.</p>}
      </section>

      {layouts !== null && (layouts.length > 0 || layoutsError !== null) && (
        <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 className="mb-3 text-sm font-semibold text-foreground">From the layouts folder</h3>
            {layoutsError === null && <div className="mb-3">{folderButton}</div>}
          </div>
          {layoutsError && (
            <Alert variant="destructive" className="mb-4 text-sm wrap-anywhere">
              The layouts could not be read: {layoutsError}
            </Alert>
          )}
          {layouts.length > 0 && (
            <div role="group" aria-label="Layouts folder offices" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
              {layouts.map((name) => (
                <LayoutTile key={`${name}#${version}`} name={name} live={liveLayout === name} disabled={switching} onUse={() => switchTo(name)} />
              ))}
            </div>
          )}
        </section>
      )}

      {dialogs}
    </div>
  );
}
