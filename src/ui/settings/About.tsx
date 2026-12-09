import { Button } from "../../components/ui/button";
import { useUpdates } from "../../store/updates";
import { InfoIcon } from "../icons";
import { SectionCard, SettingRow } from "../Page";
import { APP_VERSION } from "../version";

/** How much of the installer is downloaded, 0 when neither the event nor the check gave a size. */
function downloadPercent(downloaded: number, size: number | null): number {
  if (size === null || size <= 0) return 0;
  return Math.min(100, Math.round((downloaded / size) * 100));
}

/** Who made the app and which version runs, with the update controls in the same card. */
export function About() {
  const phase = useUpdates((s) => s.phase);
  const latestVersion = useUpdates((s) => s.latestVersion);
  const installerSize = useUpdates((s) => s.installerSize);
  const downloaded = useUpdates((s) => s.downloaded);
  const total = useUpdates((s) => s.total);
  const error = useUpdates((s) => s.error);
  const retry = useUpdates((s) => s.retry);
  const check = useUpdates((s) => s.check);
  const download = useUpdates((s) => s.download);
  const apply = useUpdates((s) => s.apply);

  const percent = downloadPercent(downloaded, total ?? installerSize);
  let status: string;
  switch (phase) {
    case "checking":
      status = "Checking for updates…";
      break;
    case "current":
      status = "You're up to date.";
      break;
    case "available":
      status = `Version ${latestVersion} is available.`;
      break;
    case "downloading":
      // The percentage changes several times a second; it is shown beside the live status, not in it.
      status = "Downloading update…";
      break;
    case "ready":
      status = `Version ${latestVersion} is ready to install.`;
      break;
    case "applying":
      status = "Installing…";
      break;
    case "error":
      status = error ?? "The update failed.";
      break;
    default:
      status = "Agentopia checks for updates when it starts.";
  }

  let action: { label: string; variant?: "outline"; disabled?: boolean; run?: () => void };
  switch (phase) {
    case "checking":
      action = { label: "Check for updates", variant: "outline", disabled: true };
      break;
    case "available":
      action = { label: "Download update", run: () => void download() };
      break;
    case "downloading":
      action = { label: "Downloading…", disabled: true };
      break;
    case "ready":
      action = { label: "Restart and install", run: () => void apply() };
      break;
    case "applying":
      action = { label: "Installing…", disabled: true };
      break;
    case "error":
      // Repeat the step that failed; a failed check is not a failed download.
      action =
        retry === "apply"
          ? { label: "Try again", run: () => void apply() }
          : retry === "download"
            ? { label: "Try again", run: () => void download() }
            : { label: "Check for updates", variant: "outline", run: () => void check() };
      break;
    default:
      action = { label: "Check for updates", variant: "outline", run: () => void check() };
  }

  return (
    <SectionCard icon={InfoIcon} title="About">
      <SettingRow label="Developer">
        <span className="text-sm text-muted-foreground">Mark Adrianne Salunga</span>
      </SettingRow>
      <SettingRow label="Version">
        <span className="text-sm text-muted-foreground">{APP_VERSION}</span>
      </SettingRow>
      <SettingRow
        label="Updates"
        hint={
          <span className="grid gap-0.5">
            <span role="status">{status}</span>
            {phase === "downloading" && <span className="text-xs">{percent}%</span>}
          </span>
        }
      >
        <Button type="button" size="sm" variant={action.variant} disabled={action.disabled} onClick={action.run}>
          {action.label}
        </Button>
      </SettingRow>
    </SectionCard>
  );
}
