import { useCallback, useEffect, useState, type ReactNode } from "react";
import { create } from "zustand";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import {
  AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { listOffices, loadSettings, OFFICE_LAYOUT_PREFIX, readOffice, saveOffice, saveSettings } from "../ipc/backend";
import { asLayout, fromTmj, toTmj } from "./format";
import { OfficePicker } from "./OfficePicker";
import { existingName, nameProblem } from "./presets";
import { docToOffice, officeToDoc } from "./resolve";
import { friendlyError, roomStatus, spotsFor } from "./rooms";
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

/** New, Save, Save as, Open and Use as live office for the office being edited, plus the dialogs they need. One instance per view. */
export interface OfficeFiles {
  busy: boolean;
  newOpen: boolean;
  setNewOpen(open: boolean): void;
  newOffice(): void;
  /** Save; `done` runs with the name it was saved under once the file is written. */
  save(done?: (name: string) => void): void;
  saveAs(): void;
  load(): void;
  /** Open a saved office by name (the start page's cards; the picker uses it too). */
  open(name: string): void;
  /** Back to My Office's start screen; asks first when there are unsaved changes. */
  back(): void;
  /** This office, as saved, is the one the live office draws. */
  live: boolean;
  /** Make agents work in this office: needs its five rooms, saves it first if it has changes, then sets the layout. */
  useAsLive(): void;
  dialogs: ReactNode;
}

/** `a`, `a and b`, `a, b and c`. */
const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/**
 * liveLayout: the layout the live office draws now (App's useOfficeLayout); onLayoutChange reloads it after a save of the
 * live office or a new choice.
 */
export function useOfficeFiles({ liveLayout, onLayoutChange }: { liveLayout: string; onLayoutChange(): void }): OfficeFiles {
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

  const setError = (error: string | null) => useFiles.setState({ error });
  const isLive = (name: string | null) => name !== null && liveLayout === OFFICE_LAYOUT_PREFIX + name;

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
  const persist = async (snapshot: SandboxOffice, name: string, done?: (name: string) => void) => {
    // Built inside the task: toTmj throws on a bad doc, so a failure reaches the Alert and saved() never runs.
    const text = toTmj(officeToDoc(snapshot));
    await saveOffice(name, text);
    const store = useSandbox.getState();
    if (store.office === snapshot) store.saved(name);
    else useSandbox.setState({ dirty: true });
    // Agents work in this file: redraw the live office from what was just written.
    if (isLive(name)) onLayoutChange();
    done?.(name);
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
  const saveFlow = (snapshot: SandboxOffice, name: string, done?: (name: string) => void) =>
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
  const save = (done?: (name: string) => void) => {
    if (busy || !office) return;
    const snapshot = office;
    const name = savedName;
    // Already saved under this name (any case): no question, the file is this office's own.
    if (name !== null && name.toLowerCase() === snapshot.name.toLowerCase()) run(async () => persist(snapshot, name, done));
    else saveFlow(snapshot, snapshot.name, done);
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
      setLoadOpen(true);
    });
  };

  const newOffice = () => {
    if (busy) return;
    guardDirty(() => setNewOpen(true));
  };

  const back = () => {
    if (busy) return;
    guardDirty(() => useSandbox.getState().close());
  };

  /** Points Settings at a saved office and redraws the live office from it. */
  const goLive = async (name: string) => {
    try {
      const settings = await loadSettings();
      await saveSettings({ ...settings, layout: OFFICE_LAYOUT_PREFIX + name });
      onLayoutChange();
      useSandbox.getState().say(`Agents now work in ${name}`);
    } catch (e) {
      setError(String(e));
    }
  };

  const useAsLive = () => {
    if (busy || !office) return;
    const doc = officeToDoc(office);
    const check = asLayout(doc);
    if ("errors" in check) {
      // The checklist shows what is missing; the status line names it at once.
      const st = useSandbox.getState();
      st.setTab("rooms");
      const missing = roomStatus(office.rooms, spotsFor(doc))
        .filter((l) => l.kind.required && !(l.room && l.spots > 0))
        .map((l) => l.kind.label);
      st.say(missing.length ? `Mark ${listed(missing)} first, each with a seat` : friendlyError(check.errors[0]));
      return;
    }
    if (dirty || savedName === null) save((name) => void goLive(name));
    else void goLive(savedName);
  };

  const anyDialog = newOpen || saveAsOpen || loadOpen || confirm !== null;
  const errorLine = error && (
    <Alert variant="destructive" className="text-sm wrap-anywhere whitespace-pre-line">{error}</Alert>
  );
  const nameIssue = nameProblem(saveAsName);
  const nameOk = nameIssue === null;

  const dialogs = (
    <>
      {!anyDialog && errorLine && <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 mx-auto w-fit max-w-[min(36rem,calc(100%-2rem))] [&>*]:pointer-events-auto">{errorLine}</div>}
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
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              confirmSaveAs();
            }}
          >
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
              <DialogClose render={<Button type="button" variant="outline">Cancel</Button>} />
              <Button type="submit" disabled={busy || !nameOk || confirm !== null}>Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <OfficePicker
        open={loadOpen}
        onOpenChange={(open) => { setLoadOpen(open); if (!open) setError(null); }}
        onOpen={openSaved}
        onNew={() => {
          setLoadOpen(false);
          setNewOpen(true);
        }}
        liveLayout={liveLayout}
        busy={busy}
        error={errorLine || null}
      />
    </>
  );

  return { busy, newOpen, setNewOpen, newOffice, save, saveAs, load, open: openSaved, back, live: !dirty && isLive(savedName), useAsLive, dialogs };
}
