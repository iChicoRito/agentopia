import { useEffect, useMemo, useState } from "react";
import { Alert } from "../components/ui/alert";
import type { HookAction, InstallStatus, MonitorStatus } from "../ipc/backend";
import { useAgents } from "../store/agents";
import type { Harness } from "../types/agent";
import { foundCount, integrationRows, integrationSections, type IntegrationsSections } from "./integrationRows";
import { IntegrationCard } from "./integrations/IntegrationCard";
import { MissingCard } from "./integrations/MissingCard";
import { ProductCatalog } from "./integrations/ProductCatalog";
import { PageHeader } from "./Page";

/** "N s ago" texts refresh this often. */
const CLOCK_MS = 5_000;

function SectionHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="mb-2.5">
      <h3 id={id} className="text-sm leading-5 font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

/** Scan order inside every list: what was found first, then files-only, then missing. Stable within a rank. */
const STATUS_RANK = (status: InstallStatus | null) => (status === "detected" ? 0 : status === "files_found_only" ? 1 : status === "not_detected" ? 2 : 3);

/** The two sections without the store or the clock, so markup tests can render them directly. */
export function IntegrationsView({
  sections,
  now,
  expanded,
  setup,
  onToggle,
  onSetup,
  onSetupDone,
  onChanged,
}: {
  sections: IntegrationsSections;
  now: number;
  expanded: ReadonlySet<Harness>;
  setup: { harness: Harness; action: HookAction } | null;
  onToggle: (harness: Harness) => void;
  onSetup: (harness: Harness, action: HookAction) => void;
  onSetupDone: (applied: boolean) => void;
  onChanged: () => void;
}) {
  const otherTools = sections.otherTools;
  const namedHarnesses = [...sections.namedHarnesses].sort((a, b) => STATUS_RANK(a.status) - STATUS_RANK(b.status));
  const cliProducts = [...sections.cliProducts].sort((a, b) => STATUS_RANK(a.status) - STATUS_RANK(b.status));
  const desktopProducts = [...sections.desktopProducts].sort((a, b) => STATUS_RANK(a.status) - STATUS_RANK(b.status));
  return (
    <>
      <section aria-labelledby="cli-harnesses-title">
        <SectionHeading
          id="cli-harnesses-title"
          title="CLI-Based Harnesses"
          description="Terminal tools. Copy a command and run it in your own terminal."
        />
        {namedHarnesses.length > 0 && (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {namedHarnesses.map((row) => (
              <li key={row.harness} className="min-w-0">
                {row.status === "not_detected" ? (
                  <MissingCard row={row} now={now} expanded={expanded.has(row.harness)} onToggle={onToggle} onChanged={onChanged} />
                ) : (
                  <IntegrationCard
                    row={row}
                    now={now}
                    expanded={expanded.has(row.harness)}
                    anySetup={setup !== null}
                    setupAction={setup?.harness === row.harness ? setup.action : null}
                    onToggle={onToggle}
                    onSetup={onSetup}
                    onSetupDone={onSetupDone}
                    onChanged={onChanged}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {cliProducts.length > 0 && (
          <div className="mt-4">
            <ProductCatalog products={cliProducts} />
          </div>
        )}
        {otherTools && (
          <ul className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <li key={otherTools.harness} className="min-w-0">
              <IntegrationCard
                row={otherTools}
                now={now}
                expanded={expanded.has(otherTools.harness)}
                anySetup={setup !== null}
                setupAction={setup?.harness === otherTools.harness ? setup.action : null}
                onToggle={onToggle}
                onSetup={onSetup}
                onSetupDone={onSetupDone}
                onChanged={onChanged}
              />
            </li>
          </ul>
        )}
      </section>
      <section aria-labelledby="desktop-apps-title" className="mt-6">
        <SectionHeading
          id="desktop-apps-title"
          title="Desktop Applications"
          description="Desktop apps. Download opens the vendor's official page."
        />
        <ProductCatalog products={desktopProducts} />
      </section>
    </>
  );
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
  const products = status?.products;
  const rows = useMemo(
    () => (status ? integrationRows(status.integrations, Object.values(agents), events) : []),
    [status, agents, events],
  );
  const sections = useMemo(() => integrationSections(rows, products ?? []), [rows, products]);
  const foundApps = foundCount(rows, products ?? []);
  const namedTotal = sections.namedHarnesses.length + sections.cliProducts.length + sections.desktopProducts.length;
  const followed = rows.filter((r) => r.enabled && r.status !== "not_detected").length;
  const liveAgents = rows.reduce((n, r) => n + r.liveAgents, 0);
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
          description={status ? `${foundApps} of ${namedTotal} integrations found on this computer · ${followed} ${followed === 1 ? "app" : "apps"} followed · ${liveAgents} live ${liveAgents === 1 ? "agent" : "agents"}` : "The coding apps Agentopia follows."}
        />
        {!status && (
          <Alert role="status" className="text-sm text-muted-foreground wrap-anywhere">Starting to watch…</Alert>
        )}
        <IntegrationsView
          sections={sections}
          now={now}
          expanded={expanded}
          setup={setup}
          onToggle={toggle}
          onSetup={(harness, action) => setSetup({ harness, action })}
          onSetupDone={(applied) => {
            setSetup(null);
            if (applied) onHooksChanged();
          }}
          onChanged={onHooksChanged}
        />
      </div>
    </main>
  );
}
