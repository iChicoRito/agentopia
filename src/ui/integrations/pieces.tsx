import { cn } from "cn";
import type { ReactNode } from "react";
import type { HookRow, IntegrationRow } from "../integrationRows";

/** A coding app's letter avatar: filled when installed, plain when missing. */
export function HarnessAvatar({ name, muted = false }: { name: string; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg border text-xs font-semibold",
        muted ? "text-muted-foreground" : "bg-muted text-foreground",
      )}
    >
      {name.charAt(0)}
    </span>
  );
}

/** One compact number of a provider: label, value, and an optional meta line. */
export function Stat({ label, meta, title, children }: {
  label: string;
  meta?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 px-2 py-2" title={title}>
      <div className="truncate text-[11px] leading-4 text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-semibold text-foreground tabular-nums">{children}</div>
      {meta && <div className="truncate text-[10px] leading-4 text-muted-foreground tabular-nums">{meta}</div>}
    </div>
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

/** The one-word status of a provider, with its colour. */
export function providerStatus(r: IntegrationRow): { label: string; dot: string; text: string } {
  if (!r.installed) return { label: "Not installed", dot: "bg-muted-foreground/50", text: "text-muted-foreground" };
  if (!r.enabled) return { label: "Paused", dot: "bg-muted-foreground", text: "text-muted-foreground" };
  return { label: "Following", dot: "bg-positive", text: "text-positive" };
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
