import { useState } from "react";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { installHarness } from "../../ipc/backend";
import { playUi } from "../../sound/ui";
import type { IntegrationRow } from "../integrationRows";
import { Block } from "./pieces";

/** The official install command and its Install button, for a harness whose CLI is missing. */
export function InstallBlock({ row, onChanged }: { row: IntegrationRow; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [launched, setLaunched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const install = row.install;
  if (!install) return null;
  const needsFirst = install.needs;
  const run = () => {
    playUi("busy");
    setBusy(true);
    setError(null);
    installHarness(row.harness)
      .then(() => {
        setLaunched(true);
        onChanged();
        playUi("success");
      })
      .catch((e) => {
        setError(String(e));
        playUi("error");
      })
      .finally(() => setBusy(false));
  };
  return (
    <div className="grid gap-3">
      <Block label="Install command">
        <ul className="rounded-md bg-muted/70 px-2.5 py-1.5">
          <li className="font-mono text-xs leading-5 break-all whitespace-pre-wrap text-foreground">
            {install.command}
          </li>
        </ul>
      </Block>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="sm" disabled={busy || needsFirst !== null} onClick={run}>
          {busy ? "Installing…" : launched ? "Install again" : "Install"}
        </Button>
        {needsFirst !== null && (
          <span className="text-sm text-muted-foreground">Needs Node.js first: https://nodejs.org</span>
        )}
        {launched && (
          <span role="status" className="text-sm text-foreground">Installing in a separate window. This page updates when it finishes.</span>
        )}
      </div>
      {error && (
        <Alert variant="destructive" className="text-sm wrap-anywhere">
          {error}
        </Alert>
      )}
    </div>
  );
}
