import { Button } from "../../components/ui/button";
import { useLogoTheme } from "../../store/logoTheme";
import { useUpdates } from "../../store/updates";
import { ActivityIcon, InfoIcon } from "../icons";
import { AppIconPreview } from "../logo/AppIconPreview";
import { SectionCard } from "../Page";
import { APP_VERSION } from "../version";

/** How much of the installer is downloaded, 0 when neither the event nor the check gave a size. */
function downloadPercent(downloaded: number, size: number | null): number {
  if (size === null || size <= 0) return 0;
  return Math.min(100, Math.round((downloaded / size) * 100));
}

/** Who made the app and which version runs, with the update controls beside it. */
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
  const logoTheme = useLogoTheme((s) => s.theme);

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
    <div className="mx-auto grid w-full max-w-4xl gap-4">
      <section aria-labelledby="about-title" className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-6">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <AppIconPreview theme={logoTheme} size={112} />
          <div className="grid min-w-0 gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h2 id="about-title" className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Agentopia</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">{APP_VERSION}</span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">Every coding agent on this computer, live in one pixel-art office.</p>
            <p className="text-sm text-muted-foreground">Reads agent files; writes only its own data folder.</p>
          </div>
        </div>
      </section>

      <div className="@container">
        <div className="grid gap-4 @min-[40rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <SectionCard icon={InfoIcon} title="Details">
            <dl className="grid gap-3 px-4 py-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <dt className="text-muted-foreground">Developer</dt>
                <dd className="text-foreground">Mark Adrianne Salunga</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <dt className="text-muted-foreground">Version</dt>
                <dd className="text-foreground tabular-nums">{APP_VERSION}</dd>
              </div>
            </dl>
          </SectionCard>

          <SectionCard icon={ActivityIcon} title="Updates">
            <div className="grid gap-3 px-4 py-4">
              <span role="status" className="block text-sm text-foreground">{status}</span>
              {phase === "downloading" && (
                <div className="flex items-center gap-3">
                  <div
                    role="progressbar"
                    aria-label="Update download progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                  </div>
                  <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{percent}%</span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant={action.variant} disabled={action.disabled} onClick={action.run}>
                  {action.label}
                </Button>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      <footer className="text-xs text-muted-foreground">AI app logos by Lobe Icons (MIT). Agentopia is a local-first Windows app.</footer>
    </div>
  );
}
