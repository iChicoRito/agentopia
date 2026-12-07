import { cn } from "cn";
import { useState } from "react";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import type { InstallCommand, InstallOs, InstallShell } from "../../ipc/backend";
import { ChevronDownIcon } from "../icons";

/** What InstallBlock needs from a terminal row. IntegrationRow and ProductStatus both satisfy it. */
export interface InstallBlockRow {
  name: string;
  commands: InstallCommand[];
  guideUrl: string | null;
  note: string | null;
}

const OS_LABEL: Record<InstallOs, string> = { windows: "Windows", macos: "macOS" };
const SHELL_LABEL: Record<InstallShell, string> = { powershell: "PowerShell", cmd: "Command Prompt", terminal: "Terminal" };

/** One vendor command, kept character for character, with Copy at the end of its single code line. Agentopia never runs it. */
function CommandLine({ command, name, onError }: { command: InstallCommand; name: string; onError: (message: string | null) => void }) {
  const [copied, setCopied] = useState(false);
  const os = OS_LABEL[command.os];
  const shell = SHELL_LABEL[command.shell];
  const copy = () => {
    onError(null);
    navigator.clipboard.writeText(command.command).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1_500);
      },
      () => onError("Could not copy the command."),
    );
  };
  return (
    <li className="grid gap-1">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{os} · {shell}</span>
        {command.needs && (
          <span className="truncate text-[11px] leading-4 text-muted-foreground" title={command.needs}>
            Needs {command.needs} first.
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-1.5">
        <code
          title={`${command.command}\nSource: ${command.sourceUrl}`}
          className="min-w-0 max-w-fit flex-1 overflow-x-auto rounded bg-muted/70 px-2 py-1 font-mono text-[11px] whitespace-nowrap text-foreground"
        >
          {command.command}
        </code>
        <Button
          variant="ghost"
          size="xs"
          type="button"
          aria-label={`Copy ${os} ${shell} command (${name})`}
          onClick={copy}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
        <span role="status" className="sr-only">{copied ? `Copied the ${os} ${shell} command` : ""}</span>
      </div>
      <span className="sr-only">Source: {command.sourceUrl}</span>
    </li>
  );
}

/**
 * The vendor commands a terminal row may show: Windows on the face of the row, verified macOS
 * options in a collapsed "On a Mac" text button. Copy is the only action; Agentopia never installs.
 */
export function InstallBlock({ row, id }: { row: InstallBlockRow; id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [macOpen, setMacOpen] = useState(false);
  const windows = row.commands.filter((command) => command.os === "windows");
  const mac = row.commands.filter((command) => command.os === "macos");
  const macId = `install-mac-${id}`;
  if (windows.length === 0 && mac.length === 0 && !row.guideUrl && !row.note) return null;
  return (
    <div className="grid gap-2">
      {windows.length > 0 && (
        <ul aria-label={`${row.name} install commands for Windows`} className="grid gap-1.5">
          {windows.map((command) => (
            <CommandLine key={`${command.os}-${command.shell}-${command.command}`} command={command} name={row.name} onError={setError} />
          ))}
        </ul>
      )}
      {row.guideUrl && (
        <p className="truncate text-[11px] leading-4 text-muted-foreground" title={row.guideUrl}>
          Setup guide: {row.guideUrl}
        </p>
      )}
      {row.note && <p className="line-clamp-2 text-[11px] leading-4 text-muted-foreground" title={row.note}>{row.note}</p>}
      {mac.length > 0 && (
        <div className="min-w-0">
          <button
            type="button"
            aria-expanded={macOpen}
            aria-controls={macId}
            onClick={() => setMacOpen((open) => !open)}
            className="inline-flex items-center gap-1 rounded-sm text-[11px] font-medium text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            On a Mac
            <ChevronDownIcon aria-hidden className={cn("size-3 transition-transform", macOpen && "rotate-180")} />
          </button>
          <div id={macId} className={cn("mt-1 grid gap-1.5 border-t pt-2", !macOpen && "hidden")}>
            <p className="text-[11px] leading-4 text-muted-foreground">
              Agentopia runs on Windows and cannot detect macOS installs. These are reference instructions for your Mac.
            </p>
            <ul aria-label={`${row.name} install commands for macOS`} className="grid gap-1.5">
              {mac.map((command) => (
                <CommandLine key={`${command.os}-${command.shell}-${command.command}`} command={command} name={row.name} onError={setError} />
              ))}
            </ul>
          </div>
        </div>
      )}
      {error && (
        <Alert variant="destructive" className="text-sm wrap-anywhere">
          {error}
        </Alert>
      )}
    </div>
  );
}
