import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { create } from "zustand";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import {
  AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import {
  deleteOffice, listOffices, loadSettings, OFFICE_LAYOUT_PREFIX, onWindowVisible, readOffice, renameOffice, saveOffice, saveSettings,
} from "../ipc/backend";
import { playSandbox } from "../sound/sandbox";
import { SoundScope } from "../sound/scope";
import { playUi } from "../sound/ui";
import { asLayout, fromTmj, toTmj } from "./format";
import { OfficePicker } from "./OfficePicker";
import { existingName, nameProblem } from "./presets";
import { docToOffice, officeToDoc } from "./resolve";
import { friendlyError, roomStatus, spotsFor } from "./rooms";
import { useSandbox } from "./store";
import type { SandboxOffice } from "./types";

/**
 * One explicit file action at a time (open, save a copy) and its error, plus the autosave's state for the toolbar.
 * Module scope, not view state: the view unmounts on every nav switch, and a write that finished meanwhile must
 * still show when the user comes back.
 */
export const useFiles = create<{ busy: boolean; error: string | null; saving: boolean; saveError: string | null }>()(() => ({
  busy: false,
  error: null,
  saving: false,
  saveError: null,
}));

/** Autosave (prompt-10): a change is written this long after the last one, so a brush stroke is one write. */
export const AUTOSAVE_MS = 600;

/**
 * Every write goes through `writes`, one at a time, so an autosave never races another write. `liveName`: the saved
 * office agents work in (the hook keeps it current). `liveStale`: its file changed since the live office loaded it;
 * the live office reloads when the user leaves the builder, not on every autosave.
 */
const autosave = {
  timer: undefined as ReturnType<typeof setTimeout> | undefined,
  writes: Promise.resolve(),
  liveName: null as string | null,
  liveStale: false,
};

/** Runs `task` after every write already queued. The chain itself never rejects, so one failure cannot block the next. */
function queue<T>(task: () => Promise<T>): Promise<T> {
  const next = autosave.writes.then(task);
  autosave.writes = next.then(
    () => {},
    () => {},
  );
  return next;
}

/** An error as one line for the user: Tauri commands reject with a string, our own checks with an Error. */
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Writes `snapshot` as the saved office `name`. The office stays dirty if it changed during the write (the next
 * autosave writes the newer state); otherwise it takes the name and is clean.
 */
async function writeOffice(snapshot: SandboxOffice, name: string): Promise<void> {
  // Built inside the task: toTmj throws on a bad doc, so a failure is reported and saved() never runs.
  const text = toTmj(officeToDoc(snapshot));
  await saveOffice(name, text);
  const store = useSandbox.getState();
  if (store.office === snapshot) store.saved(name);
  if (name === autosave.liveName) autosave.liveStale = true;
}

/** Writes the open office now if it has unwritten changes. Resolves once written, or failed (`saveError` says why). */
export function flushSave(): Promise<void> {
  clearTimeout(autosave.timer);
  autosave.timer = undefined;
  return queue(async () => {
    const { office, dirty, savedName } = useSandbox.getState();
    if (!office || !dirty || savedName === null) return;
    useFiles.setState({ saving: true });
    try {
      await writeOffice(office, savedName);
      useFiles.setState({ saveError: null });
    } catch (e) {
      useFiles.setState({ saveError: message(e) });
    } finally {
      useFiles.setState({ saving: false });
    }
  });
}

/** Writes the open office AUTOSAVE_MS after the last change. */
export function scheduleSave(): void {
  clearTimeout(autosave.timer);
  autosave.timer = setTimeout(() => void flushSave(), AUTOSAVE_MS);
}

/** The Replace question's answer, held here so leaving the view can answer it (see the unmount effect). */
let answerReplace: ((answer: boolean) => void) | null = null;

/** A question before a file is replaced or changes are left unsaved. Cancel needs no handler unless the caller awaits it. */
interface Confirm {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  /** Dismissed without confirming (Cancel, Esc, outside click). */
  onCancel?(): void;
}

/** The office files: the open office (saved by itself), New, Open, Save a copy, and the start page's Edit and Delete. One instance per view. */
export interface OfficeFiles {
  busy: boolean;
  /** A change is being written. */
  saving: boolean;
  /** Why the last automatic save failed; null once a save works. */
  saveError: string | null;
  newOpen: boolean;
  setNewOpen(open: boolean): void;
  newOffice(): void;
  /** Write waiting changes now (Ctrl+S, Retry). Changes also save by themselves. */
  save(): void;
  saveAs(): void;
  load(): void;
  /** Open a saved office by name (the start page's cards; the picker uses it too). */
  open(name: string): void;
  /** Back to My Office's start screen, once the changes are written. */
  back(): void;
  /** Agents work in this office. */
  live: boolean;
  /** Whether agents work in the saved office of this name. */
  isLive(name: string): boolean;
  /** Make agents work in this office: needs its five rooms, writes waiting changes, then sets the layout. */
  useAsLive(): void;
  /** New office: written at once under its name, which must be free, then opened. Rejects with the reason. */
  create(office: SandboxOffice): Promise<void>;
  /** A saved office as the store holds it (the Edit dialog's start). Rejects with why it cannot be read. */
  readSaved(name: string): Promise<SandboxOffice>;
  /** Edit office: renames the file when the name changed, writes the edited office; the layout setting follows it. */
  updateSaved(oldName: string, office: SandboxOffice): Promise<void>;
  /** Delete office: a layout setting that names it goes back to the Default office first. */
  deleteSaved(name: string): Promise<void>;
  dialogs: ReactNode;
}

/** `a`, `a and b`, `a, b and c`. */
const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** A saved office as the store holds it, or why it cannot be read. */
async function readSaved(name: string): Promise<SandboxOffice> {
  const parsed = fromTmj(await readOffice(name));
  if ("errors" in parsed) throw new Error(parsed.errors.join("\n"));
  const made = docToOffice(parsed.doc, name);
  if ("errors" in made) throw new Error(made.errors.join("\n"));
  return made.office;
}

/** Points Settings at a layout, then redraws the live office from it. */
export async function setLayout(layout: string, reload: () => void): Promise<void> {
  const settings = await loadSettings();
  await saveSettings({ ...settings, layout });
  reload();
}

/**
 * Whether the layout setting names this saved office (case ignored, as Windows file names are). Settings is asked, not
 * the office agents draw: when the office fails its check, the live office falls back to Default while the setting
 * still names it.
 */
async function settingNames(name: string): Promise<boolean> {
  return (await loadSettings()).layout.toLowerCase() === (OFFICE_LAYOUT_PREFIX + name).toLowerCase();
}

/**
 * Edit office (start page): renames the file when the name changed, then writes the edited office. A setting that
 * names the office follows the new name, and the live office redraws from the new file.
 */
export function updateSavedOffice(oldName: string, edited: SandboxOffice, reload: () => void): Promise<void> {
  return queue(async () => {
    const name = edited.name;
    // Before the rename: a doc that cannot be written must not leave a renamed file behind.
    const text = toTmj(officeToDoc(edited));
    if (name !== oldName) {
      const hit = existingName(await listOffices(), name);
      if (hit && hit.toLowerCase() !== oldName.toLowerCase()) throw new Error(`An office called “${hit}” already exists`);
      await renameOffice(oldName, name);
    }
    await saveOffice(name, text);
    if (!(await settingNames(oldName))) return;
    if (name !== oldName) await setLayout(OFFICE_LAYOUT_PREFIX + name, reload);
    else reload();
  });
}

/** Delete office (start page). A setting that names it goes back to the Default office first, so it never names a missing file. */
export function deleteSavedOffice(name: string, reload: () => void): Promise<void> {
  return queue(async () => {
    if (await settingNames(name)) await setLayout("default", reload);
    await deleteOffice(name);
  });
}

/**
 * liveLayout: the layout the live office draws now (App's useOfficeLayout); onLayoutChange reloads it after the live
 * office's file changed or a new choice.
 */
export function useOfficeFiles({ liveLayout, onLayoutChange }: { liveLayout: string; onLayoutChange(): void }): OfficeFiles {
  const office = useSandbox((s) => s.office);
  const savedName = useSandbox((s) => s.savedName);
  const busy = useFiles((s) => s.busy);
  const error = useFiles((s) => s.error);
  const saving = useFiles((s) => s.saving);
  const saveError = useFiles((s) => s.saveError);
  const [newOpen, setNewOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState("");
  const [loadOpen, setLoadOpen] = useState(false);

  const setError = (error: string | null) => useFiles.setState({ error });
  const isLive = (name: string | null) => name !== null && liveLayout === OFFICE_LAYOUT_PREFIX + name;

  useEffect(() => {
    autosave.liveName = liveLayout.startsWith(OFFICE_LAYOUT_PREFIX) ? liveLayout.slice(OFFICE_LAYOUT_PREFIX.length) : null;
  }, [liveLayout]);

  /** App passes a new function each render; the mount-only effect below must still call the latest one. */
  const reloadLive = useRef(onLayoutChange);
  reloadLive.current = onLayoutChange;

  /** The live office draws its file as it was when it loaded: reload it if an autosave wrote that file since. */
  const refreshLive = useCallback(() => {
    if (!autosave.liveStale) return;
    autosave.liveStale = false;
    reloadLive.current();
  }, []);

  /**
   * Autosave: every change to the open office is written AUTOSAVE_MS later. Hiding the window and leaving the view
   * write at once (the store keeps the office while the view is closed). Leaving also answers a waiting Replace
   * question (nothing is written), so the module-scope busy flag is freed.
   */
  useEffect(() => {
    const off = useSandbox.subscribe((s, prev) => {
      if (s.office !== prev.office && s.dirty) scheduleSave();
    });
    const onHide = () => document.hidden && void flushSave();
    document.addEventListener("visibilitychange", onHide);
    const offVisible = onWindowVisible((visible) => !visible && void flushSave());
    return () => {
      off();
      document.removeEventListener("visibilitychange", onHide);
      void offVisible.then((f) => f(), () => {});
      answerReplace?.(false);
      void flushSave().then(refreshLive);
    };
  }, [refreshLive]);

  /** One flag for a whole open or copy, from the first IPC call to the last: the toolbar waits on it. */
  const run = useCallback((task: () => Promise<void>) => {
    useFiles.setState({ busy: true, error: null });
    task()
      .catch((e) => {
        setError(message(e));
        playUi("error");
      })
      .finally(() => useFiles.setState({ busy: false }));
  }, []);

  /**
   * The Replace question, inside the busy flag so the toolbar waits for the whole copy. Windows file names ignore case,
   * so `loft` replaces `Loft`: ask about, and save under, the existing spelling, or the toolbar and the Load list
   * disagree. Resolves with the user's answer.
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

  /** Before the open office goes away: write what is left. Only a failed write asks, because leaving would lose it. */
  const leave = (then: () => void) =>
    void flushSave().then(() => {
      const s = useSandbox.getState();
      if (!s.dirty) return then();
      setConfirm({
        title: `Leave without saving “${s.office?.name ?? ""}”?`,
        body: `The last changes could not be saved: ${useFiles.getState().saveError ?? "the file could not be written"}`,
        confirmLabel: "Leave without saving",
        onConfirm: then,
      });
    });

  const save = () => {
    if (!office) return;
    void flushSave().then(() => {
      if (useSandbox.getState().dirty) return playSandbox("error");
      useSandbox.getState().say("Saved");
      playSandbox("office-save");
    });
  };

  const saveAs = () => {
    if (busy || !office) return;
    setError(null);
    setSaveAsName(office.name);
    setSaveAsOpen(true);
  };

  /**
   * Save a copy: the original keeps its last autosave, the copy gets the office as it is now and becomes the one being
   * edited. Always asks when the name exists, even this office's own: the user typed it, so replacing is a choice.
   */
  const confirmSaveAs = () => {
    // Trimmed here, where the name is typed.
    const name = saveAsName.trim();
    if (busy || !office || nameProblem(name) !== null) return;
    run(async () => {
      await flushSave();
      const hit = existingName(await listOffices(), name);
      if (hit && !(await askReplace(hit))) return;
      const snapshot = useSandbox.getState().office;
      if (!snapshot) return;
      await queue(() => writeOffice(snapshot, hit ?? name));
      setSaveAsOpen(false);
      playUi("success");
    });
  };

  const openSaved = (name: string) =>
    run(async () => {
      useSandbox.getState().open(await readSaved(name), true);
      setLoadOpen(false);
    });

  const load = () => {
    if (busy) return;
    leave(() => {
      useFiles.setState({ error: null });
      setLoadOpen(true);
    });
  };

  const newOffice = () => {
    if (busy) return;
    leave(() => setNewOpen(true));
  };

  const back = () => {
    if (busy) return;
    leave(() => {
      useSandbox.getState().close();
      refreshLive();
    });
  };

  const goLive = async (name: string) => {
    try {
      await setLayout(OFFICE_LAYOUT_PREFIX + name, onLayoutChange);
      autosave.liveStale = false;
      useSandbox.getState().say(`Agents now work in ${name}`);
      playSandbox("success");
    } catch (e) {
      setError(message(e));
      playSandbox("error");
    }
  };

  const useAsLive = () => {
    if (busy || !office) return;
    const doc = officeToDoc(office);
    const check = asLayout(doc);
    if ("errors" in check) {
      // The checklist shows what is missing; the status line names it at once.
      playSandbox("error");
      const st = useSandbox.getState();
      st.setTab("rooms");
      const missing = roomStatus(office.rooms, spotsFor(doc))
        .filter((l) => l.kind.required && !(l.room && l.spots > 0))
        .map((l) => l.kind.label);
      st.say(missing.length ? `Mark ${listed(missing)} first, each with a seat` : friendlyError(check.errors[0]));
      return;
    }
    void flushSave().then(() => {
      const s = useSandbox.getState();
      if (s.dirty || s.savedName === null) {
        setError(useFiles.getState().saveError ?? "The office could not be saved");
        return playSandbox("error");
      }
      void goLive(s.savedName);
    });
  };

  const createOffice = async (made: SandboxOffice) => {
    await flushSave();
    await queue(async () => {
      const hit = existingName(await listOffices(), made.name);
      if (hit) throw new Error(`An office called “${hit}” already exists`);
      await saveOffice(made.name, toTmj(officeToDoc(made)));
      useSandbox.getState().open(made, true);
    });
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
            <AlertDialogDescription className="wrap-anywhere">{confirm?.body}</AlertDialogDescription>
          </div>
          <div className="flex justify-end gap-2">
            <AlertDialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button
              variant="destructive"
              sound={false}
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

      <SoundScope.Provider value="ui">
      <Dialog open={saveAsOpen} onOpenChange={(open) => { setSaveAsOpen(open); if (!open) setError(null); }}>
        <DialogContent aria-label="Save a copy">
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              confirmSaveAs();
            }}
          >
            <div className="grid gap-1">
              <DialogTitle>Save a copy</DialogTitle>
              <DialogDescription>The copy gets a new name and you keep building in it. The original stays as it is now.</DialogDescription>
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
              <Button type="submit" sound={false} disabled={busy || !nameOk || confirm !== null}>Save copy</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      </SoundScope.Provider>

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

  return {
    busy,
    saving,
    saveError,
    newOpen,
    setNewOpen,
    newOffice,
    save,
    saveAs,
    load,
    open: openSaved,
    back,
    live: isLive(savedName),
    isLive,
    useAsLive,
    create: createOffice,
    readSaved,
    updateSaved: (oldName, edited) => updateSavedOffice(oldName, edited, onLayoutChange),
    deleteSaved: (name) => deleteSavedOffice(name, onLayoutChange),
    dialogs,
  };
}
