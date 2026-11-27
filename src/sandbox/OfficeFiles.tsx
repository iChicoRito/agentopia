import { useCallback, useEffect, useState, type ReactNode } from "react";
import { create } from "zustand";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import {
  AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { listOffices, readOffice, saveOffice } from "../ipc/backend";
import { fromTmj, toTmj } from "./format";
import { existingName, nameProblem } from "./presets";
import { docToOffice, officeToDoc } from "./resolve";
import { useSandbox } from "./store";
import type { SandboxOffice } from "./types";

/**
 * One save or load at a time, and its error. Module scope, not view state: the view unmounts on every nav switch,
 * and a failed save that finished meanwhile must still show when the user comes back.
 */
const useFiles = create<{ busy: boolean; error: string | null }>()(() => ({ busy: false, error: null }));

/** The Replace question's answer, held here so leaving the view can answer it (see the unmount effect). */
let answerReplace: ((answer: boolean) => void) | null = null;

/** A question before a file is replaced or work is thrown away. Cancel needs no handler unless the caller awaits it. */
interface Confirm {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  /** Dismissed without confirming (Cancel, Esc, outside click). */
  onCancel?(): void;
}

/** New, Save, Save as and Open for the office being edited, plus the dialogs they need. One instance per view. */
export interface OfficeFiles {
  busy: boolean;
  newOpen: boolean;
  setNewOpen(open: boolean): void;
  newOffice(): void;
  save(): void;
  saveAs(): void;
  load(): void;
  dialogs: ReactNode;
}

export function useOfficeFiles(): OfficeFiles {
  const office = useSandbox((s) => s.office);
  const savedName = useSandbox((s) => s.savedName);
  const dirty = useSandbox((s) => s.dirty);
  const busy = useFiles((s) => s.busy);
  const error = useFiles((s) => s.error);
  const [newOpen, setNewOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState("");
  const [loadOpen, setLoadOpen] = useState(false);
  const [names, setNames] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const setError = (error: string | null) => useFiles.setState({ error });

  /**
   * Leaving the view while a save waits on the Replace question: answer it (nothing is written) so the module-scope
   * busy flag is freed. Otherwise it would stay set for the rest of the session and block every later save.
   */
  useEffect(() => () => answerReplace?.(false), []);

  /** One flag for a whole save or load, from the first IPC call to the last: the toolbar waits on it. */
  const run = useCallback((task: () => Promise<void>) => {
    useFiles.setState({ busy: true, error: null });
    task()
      .catch((e) => setError(String(e)))
      .finally(() => useFiles.setState({ busy: false }));
  }, []);

  /**
   * A saved office is the .tmj text that saveOffice writes. `snapshot` is the office the text was made from: if it is
   * no longer the current one, the user edited or opened another office during the write, so the file holds the older
   * state and the office stays dirty. Assumes `busy` is already set by `run`.
   */
  const persist = async (snapshot: SandboxOffice, name: string, done?: () => void) => {
    // Built inside the task: toTmj throws on a bad doc, so a failure reaches the Alert and saved() never runs.
    const text = toTmj(officeToDoc(snapshot));
    await saveOffice(name, text);
    const store = useSandbox.getState();
    if (store.office === snapshot) store.saved(name);
    else useSandbox.setState({ dirty: true });
    done?.();
  };

  /**
   * The Replace question, inside the busy flag so the toolbar waits for the whole save. Windows file names ignore case,
   * so `loft` replaces `Loft`: ask about, and save under, the existing spelling, or the toolbar and the Load list
   * disagree. Resolves with the user's answer; `saveFlow` does the write.
   */
  const askReplace = (hit: string) =>
    new Promise<boolean>((resolve) => {
      // Whatever answers first wins: the buttons below, or the unmount effect when the user navigates away.
      const answer = (answer: boolean) => {
        answerReplace = null;
        setConfirm(null);
        resolve(answer);
      };
      answerReplace = answer;
      setConfirm({
        title: `Replace “${hit}”?`,
        body: "A saved office with this name already exists. Saving replaces it.",
        confirmLabel: "Replace",
        onConfirm: () => answer(true),
        // Cancel and Esc: nothing is written.
        onCancel: () => answer(false),
      });
    });

  /**
   * Saves `snapshot` under `name`, asking first when a file of that name already exists (in any case: `lab 1` would
   * replace `Lab 1`). One busy flag spans the list call, the question and the write.
   */
  const saveFlow = (snapshot: SandboxOffice, name: string, done?: () => void) =>
    run(async () => {
      const hit = existingName(await listOffices(), name);
      if (hit && !(await askReplace(hit))) return;
      await persist(snapshot, hit ?? name, done);
    });

  /** The discard question, asked only when there is unsaved work. */
  const guardDirty = (then: () => void) => {
    if (!dirty) return then();
    setConfirm({
      title: `Discard unsaved changes to “${office?.name ?? ""}”?`,
      body: "Your current office has changes that are not saved.",
      confirmLabel: "Discard",
      onConfirm: then,
    });
  };

  /** Saves the name the office has: a loaded `lab ` saves back to `lab `, because that is its file name. */
  const save = () => {
    if (busy || !office) return;
    const snapshot = office;
    const name = savedName;
    // Already saved under this name (any case): no question, the file is this office's own.
    if (name !== null && name.toLowerCase() === snapshot.name.toLowerCase()) run(async () => persist(snapshot, name));
    else saveFlow(snapshot, snapshot.name);
  };

  const saveAs = () => {
    if (busy || !office) return;
    setError(null);
    setSaveAsName(office.name);
    setSaveAsOpen(true);
  };

  const confirmSaveAs = () => {
    // Trimmed here, where the name is typed: Save itself never trims.
    const name = saveAsName.trim();
    if (busy || !office || nameProblem(name) !== null) return;
    const snapshot = office;
    const done = () => setSaveAsOpen(false);
    // Always asks when the name exists, even this office's own: the user typed the name, so replacing is a choice.
    saveFlow(snapshot, name, done);
  };

  /** A fresh list each time, so a file saved a moment ago is there. A failure shows the error alone, not "none yet". */
  const refresh = () =>
    listOffices().then(
      (list) => setNames([...list].sort()),
      (e) => setError(String(e)),
    );

  const openSaved = (name: string) =>
    run(async () => {
      const parsed = fromTmj(await readOffice(name));
      if ("errors" in parsed) return setError(parsed.errors.join("\n"));
      const made = docToOffice(parsed.doc, name);
      if ("errors" in made) return setError(made.errors.join("\n"));
      useSandbox.getState().open(made.office, true);
      setLoadOpen(false);
    });

  const load = () => {
    if (busy) return;
    guardDirty(() => {
      useFiles.setState({ error: null });
      setNames(null);
      setPicked(null);
      setLoadOpen(true);
      void refresh();
    });
  };

  const newOffice = () => {
    if (busy) return;
    guardDirty(() => setNewOpen(true));
  };

  const anyDialog = newOpen || saveAsOpen || loadOpen || confirm !== null;
  const errorLine = error && (
    <Alert variant="destructive" className="text-sm wrap-anywhere whitespace-pre-line">{error}</Alert>
  );
  const nameIssue = nameProblem(saveAsName);
  const nameOk = nameIssue === null;

  const dialogs = (
    <>
      {!anyDialog && errorLine}
      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) { setConfirm(null); confirm?.onCancel?.(); } }}>
        <AlertDialogContent>
          <div className="grid gap-1">
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.body}</AlertDialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <AlertDialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button
              variant="destructive"
              onClick={() => {
                // Confirm wins: answer first, then close, so the dismiss handler cannot report a cancel.
                confirm?.onConfirm();
                setConfirm(null);
              }}
            >
              {confirm?.confirmLabel}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={saveAsOpen} onOpenChange={(open) => { setSaveAsOpen(open); if (!open) setError(null); }}>
        <DialogContent aria-label="Save office as">
          <div className="grid gap-1">
            <DialogTitle>Save as</DialogTitle>
            <DialogDescription>A new file name in the offices folder.</DialogDescription>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="save-as-name" className="text-sm font-medium text-foreground">Name</label>
            <Input
              id="save-as-name"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              aria-invalid={!nameOk}
              aria-describedby="save-as-name-hint"
            />
            <p id="save-as-name-hint" className="text-xs text-muted-foreground">{nameIssue ?? "This is also the file name."}</p>
          </div>
          {errorLine}
          <div className="flex justify-end gap-2">
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button onClick={confirmSaveAs} disabled={busy || !nameOk || confirm !== null}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={loadOpen} onOpenChange={(open) => { setLoadOpen(open); if (!open) setError(null); }}>
        <DialogContent aria-label="Open a saved office">
          <div className="grid gap-1">
            <DialogTitle>Open office</DialogTitle>
            <DialogDescription>One of the offices saved on this computer.</DialogDescription>
          </div>
          <div className="grid max-h-64 gap-1 overflow-y-auto">
            {names === null ? (
              // A failed list stays here and shows only its error below: "No saved offices yet" would say they are gone.
              <p className="text-sm text-muted-foreground">{error ? "The saved offices could not be read." : "Loading…"}</p>
            ) : names.length === 0 ? (
              <p className="text-sm text-muted-foreground">No saved offices yet</p>
            ) : (
              names.map((name) => (
                <Button key={name} variant="ghost" aria-pressed={picked === name} onClick={() => setPicked(name)} className="justify-start">
                  {name}
                </Button>
              ))
            )}
          </div>
          {errorLine}
          <div className="flex justify-end gap-2">
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button onClick={() => picked && openSaved(picked)} disabled={busy || !picked}>Open</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );

  return { busy, newOpen, setNewOpen, newOffice, save, saveAs, load, dialogs };
}
