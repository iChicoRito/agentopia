import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { useEffect, useRef, useState } from "react";
import { applyHooks, previewHooks, type HookAction, type HookPreview } from "../ipc/backend";
import { playUi } from "../sound/ui";
import type { Harness } from "../types/agent";
import { diffLines, type DiffLine } from "./integrationRows";

const LINE_CLASS: Record<DiffLine["kind"], string> = {
  hunk: "text-info",
  context: "text-muted-foreground",
  add: "text-positive",
  remove: "text-negative",
};

/**
 * Shows the exact change to a harness's hooks file and applies it only on an explicit click.
 * The backend refuses the apply if the file changed after this preview was made.
 */
export function HookSetup({
  harness,
  name,
  action,
  onDone,
}: {
  harness: Harness;
  name: string;
  action: HookAction;
  /** `applied` is true when the file was changed. */
  onDone: (applied: boolean) => void;
}) {
  const [preview, setPreview] = useState<HookPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const verb = action === "install" ? "Install" : "Remove";
  // OpenCode gets a whole plugin file of our own instead of entries in its hooks file
  const plugin = harness === "open_code";

  useEffect(() => {
    let alive = true;
    heading.current?.focus();
    previewHooks(harness, action)
      .then((p) => alive && setPreview(p))
      .catch((e) => {
        if (alive) setError(String(e));
        playUi("error");
      });
    return () => {
      alive = false;
    };
  }, [harness, action]);

  // the panel opens below its row: bring the whole change into view once it is there
  useEffect(() => {
    if (preview) panel.current?.scrollIntoView({ block: "nearest" });
  }, [preview]);

  const apply = () => {
    if (!preview) return;
    playUi("busy");
    setBusy(true);
    setError(null);
    applyHooks(harness, action, preview.token)
      .then(() => {
        playUi("success");
        onDone(true);
      })
      .catch((e) => {
        setError(String(e));
        setBusy(false);
        playUi("error");
      });
  };

  return (
    <section ref={panel} aria-labelledby={`hook-setup-${harness}`} className="mx-4 mb-4 rounded-lg border bg-background p-4">
      <h4 id={`hook-setup-${harness}`} ref={heading} tabIndex={-1} className="text-base font-semibold text-foreground">
        {plugin ? `${verb} ${name} plugin` : `${verb} live updates for ${name}`}: review the change
      </h4>
      {preview && <p className="mt-1 font-mono text-xs break-all text-muted-foreground">{preview.file}</p>}
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {plugin ? (
          action === "install" ? (
            <>
              <li>The whole file is Agentopia's own plugin. No other OpenCode file changes.</li>
              <li>It sends only ids and names (permission prompts, questions, busy and idle), never prompts, code or output.</li>
              <li>OpenCode loads it the next time it starts.</li>
            </>
          ) : (
            <li>Only this file, written by Agentopia, is deleted.</li>
          )
        ) : action === "install" ? (
          <>
            <li>Only the lines marked + are added: one Agentopia entry at the end of each event's list. Every other entry stays byte for byte.</li>
            <li>{name} asks you to trust the new entries (it calls them hooks) the next time it starts. Choose Trust to let them run.</li>
          </>
        ) : (
          <li>Only Agentopia's entries are removed; everything else stays as it is.</li>
        )}
        <li>A backup of the file is kept before it changes.</li>
      </ul>
      {!preview && !error && <p role="status" className="mt-2 text-sm text-muted-foreground">Reading the file…</p>}
      {preview && !preview.changes && <p className="mt-2 text-sm text-foreground">Nothing to change.</p>}
      {preview?.changes && (
        <pre aria-label="Change to the file" tabIndex={0} className="mt-2 max-h-80 overflow-auto border border-border bg-card p-2 font-mono text-xs leading-5">
          {diffLines(preview.diff).map((line, i) => (
            <div key={i} className={LINE_CLASS[line.kind]}>
              {line.text}
            </div>
          ))}
        </pre>
      )}
      {error && (
        <Alert variant="destructive" className="mt-2 text-sm wrap-anywhere">
          {error}
        </Alert>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="default" size="sm"
          type="button"
          onClick={apply}
          disabled={!preview?.changes || busy}
        >
          {busy ? (action === "install" ? "Installing…" : "Removing…") : verb}
        </Button>
        <Button variant="outline" size="sm"
          type="button"
          onClick={() => onDone(false)}
        >
          Cancel
        </Button>
      </div>
    </section>
  );
}
