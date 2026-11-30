import { Alert } from "../components/ui/alert";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { cn } from "cn";
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  installHarness,
  setGenericSignatures,
  setIntegrationEnabled,
  type HookAction,
  type MonitorStatus,
} from "../ipc/backend";
import { playUi } from "../sound/ui";
import { useAgents } from "../store/agents";
import type { Harness } from "../types/agent";
import { HookSetup } from "./HookSetup";
import { AgentsIcon, ClockIcon, LiveIcon, ProcessIcon } from "./icons";
import { hookRow, integrationRows, type HookRow, type IntegrationRow } from "./integrationRows";
import { formatAgo, formatTime } from "./labels";
import { PageHeader, StatusDot } from "./Page";

/** "N s ago" texts refresh this often. */
const CLOCK_MS = 5_000;

const ACTION_LABEL = {
  install: "Set up live updates…",
  repair: "Repair…",
  remove: "Remove live updates…",
} as const;

/** The one-word status of a provider, with its colour. */
function providerStatus(r: IntegrationRow): { label: string; dot: string; text: string } {
  if (!r.installed) return { label: "Not installed", dot: "bg-muted-foreground/50", text: "text-muted-foreground" };
  if (!r.enabled) return { label: "Paused", dot: "bg-muted-foreground", text: "text-muted-foreground" };
  return { label: "Following", dot: "bg-positive", text: "text-positive" };
}

/** Callout colours for the live-updates line, by how healthy the hooks are. */
function hookTone(h: HookRow, receiving: boolean): string {
  switch (h.state) {
    case "installed":
      return receiving ? "border-positive/30 bg-positive/8" : "border-info/30 bg-info/8";
    case "partial":
      return "border-attention bg-attention-panel";
    case "unreadable":
      return "border-negative/40 bg-negative/8";
    case "not_installed":
      return "border-border bg-muted/60";
  }
}

export function Integrations({
  status,
  onHooksChanged,
}: {
  status: MonitorStatus | null;
  onHooksChanged: () => void;
}) {
  const agents = useAgents((s) => s.agents);
  const events = useAgents((s) => s.events);
  const [setup, setSetup] = useState<{
    harness: Harness;
    action: HookAction;
  } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  const rows = useMemo(
    () =>
      status
        ? integrationRows(status.integrations, Object.values(agents), events)
        : [],
    [status, agents, events],
  );
  const followed = rows.filter((r) => r.installed && r.enabled).length;
  const liveAgents = rows.reduce((n, r) => n + r.liveAgents, 0);
  const foundApps = rows.filter((r) => r.harness !== "generic" && r.installed).length;
  const onThisComputer = rows.filter((r) => r.installed);
  const notInstalled = rows.filter((r) => !r.installed);

  return (
    <main className="min-h-0 min-w-0 overflow-y-auto px-6 py-5" aria-label="Integrations">
      <div>
        <PageHeader
          title="Integrations"
          description={status ? `${foundApps} of 4 coding apps found on this computer · ${followed} ${followed === 1 ? "app" : "apps"} followed · ${liveAgents} live ${liveAgents === 1 ? "agent" : "agents"}` : "The coding apps Agentopia follows."}
        />
        {!status && (
          <Alert role="status" className="text-sm text-muted-foreground wrap-anywhere">Starting to watch…</Alert>
        )}
        {onThisComputer.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">On this computer</h3>
            <ul className="grid gap-3">
              {onThisComputer.map((r) => {
                const st = providerStatus(r);
                const hooks = hookRow(r.hooks, now, r.harness);
                const paths = [...new Set(r.program ? [r.program, ...r.found] : r.found)];
                return (
                  <li key={r.harness} className="min-w-0">
                    <Card className="gap-0 py-0">
                      <div className="flex items-center gap-3 px-4 py-3">
                        <span
                          aria-hidden
                          className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted text-sm font-semibold text-foreground"
                        >
                          {r.name.charAt(0)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h3 className="text-base font-semibold text-foreground">{r.name}</h3>
                            <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 text-[11px] leading-5 font-medium", st.text)}>
                              <StatusDot className={st.dot} />
                              {st.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm text-muted-foreground">{r.monitoring}</p>
                        </div>
                        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-foreground">
                          Follow
                          <Switch
                            checked={r.enabled}
                            onCheckedChange={(checked) => {
                              setIntegrationEnabled(r.harness, checked).then(
                                onHooksChanged,
                                onHooksChanged,
                              );
                            }}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 border-t sm:grid-cols-3 sm:divide-x">
                        <Stat icon={ProcessIcon} label="Running">
                          {r.running === 1 ? "1 process" : `${r.running} processes`}
                        </Stat>
                        <Stat icon={AgentsIcon} label="Live agents">{r.liveAgents}</Stat>
                        <Stat
                          icon={ClockIcon}
                          label="Last event"
                          meta={r.lastSeenMs === null ? undefined : formatTime(r.lastSeenMs)}
                        >
                          {r.lastSeenMs === null ? "none yet" : formatAgo(r.lastSeenMs, now)}
                        </Stat>
                      </div>
                      <div className="grid gap-3 border-t px-4 py-3">
                        {r.harness === "generic" ? (
                          <Block label="Programs">
                            <SignatureEditor names={r.found} onSaved={onHooksChanged} />
                          </Block>
                        ) : (
                          <Block label="Found on this computer">
                            <ul className="rounded-md bg-muted/70 px-2.5 py-1.5">
                              {paths.map((path) => (
                                <li key={path} className="font-mono text-xs leading-5 break-all text-foreground">
                                  {path}
                                </li>
                              ))}
                            </ul>
                          </Block>
                        )}
                        {r.install && (
                          <Block label="Install">
                            <p className="mb-2 text-sm text-muted-foreground">The {r.name} command was not found on this computer.</p>
                            <InstallBlock row={r} onChanged={onHooksChanged} />
                          </Block>
                        )}
                        {hooks && (
                          <Block label={r.harness === "open_code" ? "Plugin" : "Live updates"}>
                            <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-3 py-2", hookTone(hooks, r.hooks?.lastHookMs != null))}>
                              <LiveIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1 basis-48 text-sm text-foreground">{hooks.text}</span>
                              {hooks.action && !setup && (
                                <Button variant="outline" size="sm"
                                  type="button"
                                  onClick={() =>
                                    setSetup({
                                      harness: r.harness,
                                      action:
                                        hooks.action === "remove" ? "remove" : "install",
                                    })
                                  }
                                >
                                  {r.harness === "open_code"
                                    ? ACTION_LABEL[hooks.action].replace("live updates", "the plugin")
                                    : ACTION_LABEL[hooks.action]}
                                </Button>
                              )}
                            </div>
                          </Block>
                        )}
                      </div>
                      {setup?.harness === r.harness && (
                        <HookSetup
                          harness={r.harness}
                          name={r.name}
                          action={setup.action}
                          onDone={(applied) => {
                            setSetup(null);
                            if (applied) onHooksChanged();
                          }}
                        />
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {notInstalled.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">Not installed</h3>
            <ul className="grid gap-3">
              {notInstalled.map((r) => (
                <li key={r.harness} className="min-w-0">
                  <MissingHarnessCard row={r} onChanged={onHooksChanged} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

/** A coding app that is not on this computer, with its official install command. */
function MissingHarnessCard({ row, onChanged }: { row: IntegrationRow; onChanged: () => void }) {
  return (
    <Card className="gap-0 bg-card/60 py-0">
      <div className="flex items-center gap-3 px-4 py-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg border text-sm font-semibold text-muted-foreground"
        >
          {row.name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-muted-foreground">{row.name}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Not on this computer.</p>
        </div>
      </div>
      {row.install && (
        <div className="border-t px-4 py-3">
          <InstallBlock row={row} onChanged={onChanged} />
        </div>
      )}
    </Card>
  );
}

/** The official install command and its Install button, for a harness whose CLI is missing. */
function InstallBlock({ row, onChanged }: { row: IntegrationRow; onChanged: () => void }) {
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

/** One number of a provider, with its icon. */
function Stat({ icon: Icon, label, meta, children }: { icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; label: string; meta?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold text-foreground tabular-nums">
          {children}
          {meta && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{meta}</span>}
        </div>
      </div>
    </div>
  );
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

/** The program names whose running processes show as presence-only agents (Other tools). */
function SignatureEditor({
  names,
  onSaved,
}: {
  names: string[];
  onSaved: () => void;
}) {
  const [text, setText] = useState(names.join(", "));
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    setError(null);
    setGenericSignatures(text)
      .then((kept) => {
        setText(kept.join(", "));
        onSaved();
        playUi("success");
      })
      .catch((e) => {
        setError(String(e));
        playUi("error");
      });
  };
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="program names, e.g. aider, goose"
        aria-label="Program names to watch, separated by commas"
        className="min-w-0 flex-1 font-mono text-xs"
      />
      <Button variant="outline" size="sm"
        type="submit"
      >
        Save
      </Button>
      <span className="w-full text-xs text-muted-foreground">
        A running program with one of these names shows as an agent (presence
        only, inferred).
      </span>
      {error && (
        <Alert variant="destructive" className="w-full text-sm wrap-anywhere">
          {error}
        </Alert>
      )}
    </form>
  );
}
