import { useEffect, useState } from "react";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "../components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../components/ui/empty";
import { listOffices, OFFICE_LAYOUT_PREFIX } from "../ipc/backend";
import { MyOfficeIcon, PlusIcon } from "../ui/icons";
import { PageHeader } from "../ui/Page";
import { NewOfficeDialog, type EditTarget } from "./NewOfficeDialog";
import type { OfficeFiles } from "./OfficeFiles";
import { forgetSavedOffices, NewOfficeTile, OfficeTile } from "./OfficePicker";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * My Office with no office open. With saved offices, the page itself lists them: a "New office" card, then a card per
 * office with its picture, name, size and type, and the Live or Ready badge; one click opens it, a right-click edits or
 * deletes it. With none saved yet: an empty state in a dashed box that fills the page, with the My Office icon, what to do, and New office.
 */
export function StartScreen({ files, liveLayout }: { files: OfficeFiles; liveLayout: string }) {
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Bumped after an edit or a delete: the list and every card's picture are read again. */
  const [version, setVersion] = useState(0);
  /** The office in the Edit dialog. Kept after the dialog closes, so its closing frames still show that office. */
  const [editing, setEditing] = useState<Omit<EditTarget, "live"> | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  /** Why the last edit or delete could not be done. */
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
  }, [version]);

  const edit = (name: string) => {
    setFailure(null);
    files.readSaved(name).then(
      (office) => {
        setEditing({ name, office });
        setEditOpen(true);
      },
      (e) => setFailure(`“${name}” cannot be edited: ${message(e)}`),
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
        () => setVersion((v) => v + 1),
        (e) => setFailure(`“${name}” could not be deleted: ${message(e)}`),
      )
      .finally(() => {
        setRemoving(false);
        setDeleting(null);
      });
  };

  // A local folder list takes a moment; showing nothing avoids a flash of the wrong screen.
  if (names === null) return null;

  const dialogs = (
    <>
      <NewOfficeDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        edit={editing ? { ...editing, live: files.isLive(editing.name) } : undefined}
        onSubmit={(office) => (editing ? files.updateSaved(editing.name, office).then(() => setVersion((v) => v + 1)) : Promise.resolve())}
      />
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && !removing && setDeleting(null)}>
        <AlertDialogContent className="sandbox-cursors">
          <div className="grid gap-1">
            <AlertDialogTitle>Delete “{deleting}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The office file is removed from this computer. This cannot be undone.
              {deleting !== null && files.isLive(deleting) && " Agents work in this office now; they move back to the Default office."}
            </AlertDialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <AlertDialogClose render={<Button variant="outline" disabled={removing}>Cancel</Button>} />
            <Button variant="destructive" onClick={confirmDelete} disabled={removing}>
              Delete office
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (names.length === 0) {
    return (
      <>
        <FirstOffice files={files} error={error} />
        {dialogs}
      </>
    );
  }

  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-5">
      <PageHeader
        title="My Office"
        description={`${names.length} ${names.length === 1 ? "office" : "offices"} saved on this computer. Open one to keep building, right-click one to edit or delete it, or start a new one.`}
      />
      {failure && (
        <Alert variant="destructive" className="mb-4 text-sm wrap-anywhere whitespace-pre-line">
          {failure}
        </Alert>
      )}
      <div role="group" aria-label="Saved offices" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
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
      {dialogs}
    </div>
  );
}

/** No office saved yet: an empty state in a dashed box, the page's own icon, one line on how, and New office. */
function FirstOffice({ files, error }: { files: OfficeFiles; error: string | null }) {
  return (
    <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain p-6">
      {/* Fills the page: the dashed box is the space the first office will take. */}
      <Empty className="w-full border border-foreground/20">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MyOfficeIcon aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Create your first office</EmptyTitle>
          <EmptyDescription>
            Start from an office type and size, then paint floors and walls, place furniture and mark the rooms. Your agents can work in it once its five rooms are marked.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" onClick={files.newOffice} disabled={files.busy}>
            <PlusIcon aria-hidden />
            New office
          </Button>
          {error && (
            <Alert variant="destructive" className="text-left text-sm wrap-anywhere">
              The saved offices could not be read: {error}
            </Alert>
          )}
        </EmptyContent>
      </Empty>
    </div>
  );
}
