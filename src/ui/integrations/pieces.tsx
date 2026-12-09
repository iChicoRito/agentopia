import { cn } from "cn";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/button";
import type { Evidence, InstallStatus, ProductKind } from "../../ipc/backend";
import type { Harness } from "../../types/agent";
import { ChevronDownIcon, TerminalIcon } from "../icons";
import type { HookRow } from "../integrationRows";
import { formatAgo, formatTime } from "../labels";
import { StatusDot } from "../Page";
import { harnessLogo, productLogo } from "./logos";

/** A coding app's logo in the theme's contrast colour, or a terminal when the icon pack has no mark. */
export function HarnessAvatar({ harness, productId, muted = false }: { harness?: Harness; productId?: string; muted?: boolean }) {
  const src = harness ? harnessLogo(harness) : productId ? productLogo(productId) : undefined;
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg border bg-muted ring-1 ring-foreground/5">
      {src ? (
        <img src={src} alt="" className={cn("size-5 object-contain dark:invert", muted && "opacity-45 grayscale")} />
      ) : (
        <TerminalIcon aria-hidden className={cn("size-4 text-muted-foreground", muted && "opacity-45")} />
      )}
    </span>
  );
}

/** The product type shown beside a name: CLI, TUI or Desktop. */
export const KIND_LABEL: Record<ProductKind, string> = { cli: "CLI", tui: "TUI", desktop: "Desktop" };

/** The kind tag beside a name. One short token, so it never pushes the name around. */
export function KindTag({ kind }: { kind: ProductKind }) {
  return <span className="shrink-0 rounded border px-1.5 text-[10px] leading-4 text-muted-foreground">{KIND_LABEL[kind]}</span>;
}

/** The installation verdict, kept apart from Follow. Null only for Other tools, which has no verdict. */
export function installationStatus(status: InstallStatus | null): { label: string; dot: string; text: string } | null {
  switch (status) {
    case "detected":
      return { label: "Detected", dot: "bg-positive", text: "text-positive" };
    case "files_found_only":
      return { label: "Files found only", dot: "bg-attention", text: "text-attention" };
    case "not_detected":
      return { label: "Not detected", dot: "bg-muted-foreground/50", text: "text-muted-foreground" };
    case null:
      return null;
  }
}

/** The status pill. One line, and it never wraps around the name. */
export function StatusPill({ status }: { status: InstallStatus | null }) {
  const st = installationStatus(status);
  if (!st) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[11px] leading-5 font-medium", st.text)}>
      <StatusDot className={st.dot} />
      {st.label}
    </span>
  );
}

/** The chevron that opens a row's details; the accessible name keeps the old "Details for X". */
export function DetailsToggle({ name, expanded, controls, onToggle }: { name: string; expanded: boolean; controls: string; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={`Details for ${name}`}
      className="shrink-0 text-muted-foreground"
    >
      <ChevronDownIcon aria-hidden className={cn("size-4 transition-transform", expanded && "rotate-180")} />
    </Button>
  );
}

/** Running, live agents and the last event as one muted line, with the exact values in the title. */
export function StatsLine({ running, liveAgents, lastSeenMs, now, className }: {
  running: number;
  liveAgents: number;
  lastSeenMs: number | null;
  now: number;
  className?: string;
}) {
  const last = lastSeenMs === null ? "none yet" : formatAgo(lastSeenMs, now);
  const detail =
    lastSeenMs === null
      ? `${running} ${running === 1 ? "process" : "processes"} · ${liveAgents} live ${liveAgents === 1 ? "agent" : "agents"} · no event yet`
      : `${running} ${running === 1 ? "process" : "processes"} · ${liveAgents} live ${liveAgents === 1 ? "agent" : "agents"} · last event ${formatAgo(lastSeenMs, now)} at ${formatTime(lastSeenMs)}`;
  return (
    <p title={detail} className={cn("truncate text-xs text-muted-foreground tabular-nums", className)}>
      {running} running · {liveAgents} {liveAgents === 1 ? "agent" : "agents"} · {last}
    </p>
  );
}

/** A titled group inside a card. */
export function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

/** Paths and lookup commands, one line each: they scroll sideways instead of breaking mid-token, and the title holds the full value. */
export function PathList({ items, label }: { items: string[]; label: string }) {
  return (
    <ul aria-label={label} className="grid gap-0.5 rounded-md bg-muted/70 px-2.5 py-1.5">
      {items.map((item) => (
        <li key={item} title={item} className="overflow-x-auto whitespace-nowrap font-mono text-xs leading-5 text-foreground">
          {item}
        </li>
      ))}
    </ul>
  );
}

const EVIDENCE_LABEL: Record<Evidence["kind"], string> = {
  program: "Program",
  package: "Package",
  appx: "Package registration",
  config: "Config folders",
  data: "Store data",
};

const EVIDENCE_ORDER: Evidence["kind"][] = ["program", "package", "appx", "config", "data"];

/** npm's global install layout, not a folder the harness vendor chose. */
const NPM_GLOBAL = /[\\/]npm[\\/]node_modules[\\/]/i;

/** Pi's launcher lives in the folder its own installer creates, not in a Pi default folder. */
const PI_LAUNCHER = /[\\/]\.pi[\\/]agent[\\/]bin[\\/]pi-launcher\.js$/i;

/** A Store package family without the publisher hash; the raw AppX evidence string stays in the wire. */
function storePackageLabel(path: string): string {
  const family = path.startsWith("AppX:") ? path.slice("AppX:".length) : path;
  const base = family.includes("_") ? family.slice(0, family.lastIndexOf("_")) : family;
  return `Microsoft Store package (${base})`;
}

/** The heading a piece of evidence shows under: name the layout when it is npm's or Pi's, not the vendor's. */
function evidenceLabel(item: Evidence): string {
  if (item.kind === "package" && NPM_GLOBAL.test(item.path)) return "npm global folder";
  if (item.kind === "program" && PI_LAUNCHER.test(item.path)) return "Pi installer layout";
  return EVIDENCE_LABEL[item.kind];
}

/** A location for the locator list: Store packages read as a name, and Pi's installer path says what it is. */
function locatorText(path: string): string {
  if (path.startsWith("AppX:")) return storePackageLabel(path);
  if (PI_LAUNCHER.test(path)) return `${path} (Pi installer layout)`;
  return path;
}

/** Detection evidence grouped by what it proves, executable and package first, config and data last. */
export function evidenceGroups(evidence: Evidence[]): { label: string; paths: string[] }[] {
  const groups: { label: string; paths: string[] }[] = [];
  for (const kind of EVIDENCE_ORDER) {
    for (const item of evidence.filter((entry) => entry.kind === kind)) {
      const label = evidenceLabel(item);
      const path = item.kind === "appx" ? storePackageLabel(item.path) : item.path;
      const group = groups.find((entry) => entry.label === label);
      if (group) {
        if (!group.paths.includes(path)) group.paths.push(path);
      } else {
        groups.push({ label, paths: [path] });
      }
    }
  }
  return groups;
}

/** The Windows search order is not the macOS command name. Command Code is `cmdc` on Windows only; the vendor documents `command-code` for macOS. */
const MAC_ALIAS: Record<string, string> = { cmdc: "command-code" };

/** How to find an installation Agentopia could not confirm: the OS lookup, the checked locations, PATH help. */
export function LocatorHelp({ kind, names, lookedIn }: { kind: ProductKind | null; names: string[]; lookedIn: string[] }) {
  const desktop = kind === "desktop";
  return (
    <div className="grid gap-2 text-sm leading-5 text-muted-foreground">
      {!desktop && names.length > 0 && (
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Check whether the command is on your PATH in Windows PowerShell:</p>
          <div className="mt-1">
            <PathList label="Commands to check" items={names.map((name) => `Get-Command ${name} -ErrorAction SilentlyContinue`)} />
          </div>
        </div>
      )}
      {desktop && (
        <p>
          On Windows, look in Installed apps, the Start menu, or Task Manager for a running app. A Microsoft Store
          install is listed in Installed apps.
        </p>
      )}
      {lookedIn.length > 0 && (
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Places Agentopia checked on this computer (not vendor defaults):</p>
          <div className="mt-1">
            <PathList label="Places Agentopia checked" items={lookedIn.map(locatorText)} />
          </div>
        </div>
      )}
      {!desktop && <p>If the command is in another folder, add that folder to your user PATH and restart Agentopia.</p>}
      {!desktop && names.length > 0 && (
        <p>
          On a Mac, open Terminal and run <code className="font-mono text-foreground">which {MAC_ALIAS[names[0]] ?? names[0]}</code>. Agentopia
          runs on Windows and cannot detect macOS installs.
        </p>
      )}
      {desktop && <p>On a Mac, look in Finder → Applications. Agentopia runs on Windows and cannot detect macOS installs.</p>}
    </div>
  );
}

/** Callout colours for the live-updates line, by how healthy the hooks are. */
export function hookTone(h: HookRow, receiving: boolean): string {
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
