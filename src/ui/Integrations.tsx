import { useEffect, useMemo, useState } from "react";
import { Alert } from "../components/ui/alert";
import type { HookAction, MonitorStatus } from "../ipc/backend";
import { useAgents } from "../store/agents";
import type { Harness } from "../types/agent";
import { integrationRows } from "./integrationRows";
import { IntegrationCard } from "./integrations/IntegrationCard";
import { MissingCard } from "./integrations/MissingCard";
import { ProductCatalog } from "./integrations/ProductCatalog";
import { PageHeader } from "./Page";

/** "N s ago" texts refresh this often. */
const CLOCK_MS = 5_000;

export function Integrations({
  status,
  onHooksChanged,
}: {
  status: MonitorStatus | null;
  onHooksChanged: () => void;
}) {
  const agents = useAgents((s) => s.agents);
  const events = useAgents((s) => s.events);
  const [expanded, setExpanded] = useState<ReadonlySet<Harness>>(() => new Set());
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
  const toggle = (harness: Harness) => {
    const wasExpanded = expanded.has(harness);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (wasExpanded) next.delete(harness);
      else next.add(harness);
      return next;
    });
    // a hook preview lives inside its card, so closing the card closes it too
    if (wasExpanded && setup?.harness === harness) setSetup(null);
  };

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
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {onThisComputer.map((r) => (
                <li key={r.harness} className="min-w-0">
                  <IntegrationCard
                    row={r}
                    now={now}
                    expanded={expanded.has(r.harness)}
                    anySetup={setup !== null}
                    setupAction={setup?.harness === r.harness ? setup.action : null}
                    onToggle={toggle}
                    onSetup={(harness, action) => setSetup({ harness, action })}
                    onSetupDone={(applied) => {
                      setSetup(null);
                      if (applied) onHooksChanged();
                    }}
                    onChanged={onHooksChanged}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        {notInstalled.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">Not installed</h3>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {notInstalled.map((r) => (
                <li key={r.harness} className="min-w-0">
                  <MissingCard
                    row={r}
                    expanded={expanded.has(r.harness)}
                    onToggle={toggle}
                    onChanged={onHooksChanged}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        <ProductCatalog products={status?.products ?? []} onChanged={onHooksChanged} />
      </div>
    </main>
  );
}
