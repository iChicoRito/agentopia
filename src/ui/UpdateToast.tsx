import type { ReactNode } from "react";
import { Button } from "../components/ui/button";
import { useUpdates } from "../store/updates";
import { IconButton } from "./IconButton";
import { CloseIcon } from "./icons";

/** Bytes as decimal megabytes with one decimal, the unit the release feed uses. */
const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

/** How much of the installer is downloaded, 0 when neither the event nor the check gave a size. */
function downloadPercent(downloaded: number, size: number | null): number {
  if (size === null || size <= 0) return 0;
  return Math.min(100, Math.round((downloaded / size) * 100));
}

/** The in-app update notice: one card that follows the store's phase and can be put away. */
export function UpdateToast() {
  const phase = useUpdates((s) => s.phase);
  const currentVersion = useUpdates((s) => s.currentVersion);
  const latestVersion = useUpdates((s) => s.latestVersion);
  const installerSize = useUpdates((s) => s.installerSize);
  const downloaded = useUpdates((s) => s.downloaded);
  const total = useUpdates((s) => s.total);
  const error = useUpdates((s) => s.error);
  const retry = useUpdates((s) => s.retry);
  const toastOpen = useUpdates((s) => s.toastOpen);
  const check = useUpdates((s) => s.check);
  const download = useUpdates((s) => s.download);
  const apply = useUpdates((s) => s.apply);
  const dismiss = useUpdates((s) => s.dismiss);
  if (!toastOpen) return null;

  const size = total ?? installerSize;
  const percent = downloadPercent(downloaded, size);
  let title: string;
  let text: string;
  switch (phase) {
    case "available":
      title = "Update available";
      text =
        currentVersion === null
          ? `Agentopia ${latestVersion} is ready to download.`
          : `Agentopia ${latestVersion} is ready to download. You're on ${currentVersion}.`;
      break;
    case "downloading":
      title = "Downloading update";
      // The byte count changes several times a second, so it stays out of the live region below.
      text = "Downloading the update…";
      break;
    case "ready":
      title = "Update ready";
      text = `Restart Agentopia to install ${latestVersion}.`;
      break;
    case "applying":
      title = "Installing update";
      text = "Agentopia will restart in a moment.";
      break;
    case "error":
      title = "Update didn't finish";
      text = error ?? "";
      break;
    default:
      // "checking", "current" and "idle" never open the notice.
      return null;
  }

  let actions: ReactNode = null;
  if (phase === "available") {
    actions = (
      <>
        <Button type="button" size="sm" onClick={() => void download()}>Update now</Button>
        <Button type="button" size="sm" variant="ghost" onClick={dismiss}>Later</Button>
      </>
    );
  } else if (phase === "ready") {
    actions = (
      <>
        <Button type="button" size="sm" onClick={() => void apply()}>Restart and install</Button>
        <Button type="button" size="sm" variant="ghost" onClick={dismiss}>Later</Button>
      </>
    );
  } else if (phase === "applying") {
    actions = (
      <>
        <Button type="button" size="sm" disabled>Restart and install</Button>
        <Button type="button" size="sm" variant="ghost" disabled>Later</Button>
      </>
    );
  } else if (phase === "error") {
    // Repeat the step that failed: a failed install must not download 124 MB again.
    const again = retry === "apply" ? apply : retry === "download" ? download : check;
    actions = (
      <>
        <Button type="button" size="sm" onClick={() => void again()}>Try again</Button>
        <Button type="button" size="sm" variant="ghost" onClick={dismiss}>Close</Button>
      </>
    );
  }

  return (
    <section
      aria-label="Update"
      className="absolute right-4 bottom-16 z-30 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl bg-card p-4 text-sm shadow-lg shadow-black/20 ring-1 ring-foreground/10"
    >
      <div className="flex items-start justify-between gap-3">
        {/* The live region holds only the words: a status region must not contain the buttons. */}
        <div role="status" aria-live="polite">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="mt-1 text-muted-foreground">{text}</p>
        </div>
        <IconButton type="button" aria-label="Dismiss update notice" onClick={dismiss}>
          <CloseIcon className="size-3.5" />
        </IconButton>
      </div>
      {phase === "downloading" && (
        <>
          <p className="mt-2 text-muted-foreground">{size === null ? `${megabytes(downloaded)} MB downloaded` : `${megabytes(downloaded)} MB of ${megabytes(size)} MB`}</p>
          <div
            role="progressbar"
            aria-label="Downloading the update"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-foreground transition-[width]" style={{ width: `${percent}%` }} />
          </div>
        </>
      )}
      {actions && <div className="mt-3 flex justify-end gap-2">{actions}</div>}
    </section>
  );
}
