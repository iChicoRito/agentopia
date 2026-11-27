import { cn } from "cn";
import type { ComponentType, ReactNode } from "react";
import { Card } from "../components/ui/card";
import type { AgentView } from "../types/agent";
import { agentIcon } from "./agentIcon";
import { ModelIcon } from "./icons";
import { agentColor } from "./palette";

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/** The top of a full page (History, Integrations, Settings): icon, title, one line of context, actions on the right. */
export function PageHeader({ icon: Icon, title, description, children }: { icon: IconType; title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-card text-brand">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl leading-tight font-semibold text-foreground">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** A titled group of settings or facts. Rows inside are split by dividers. */
export function SectionCard({ icon: Icon, title, description, action, children, className }: {
  icon?: IconType;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <div className="flex items-start gap-3 px-4 py-3.5">
        {Icon && (
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
            <Icon aria-hidden className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm leading-7 font-semibold text-foreground">{title}</h3>
          {description && <div className="text-sm text-muted-foreground">{description}</div>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2 self-center">{action}</div>}
      </div>
      {children && <div className="divide-y border-t">{children}</div>}
    </Card>
  );
}

/** One row of a SectionCard: what it is on the left, its control on the right. */
export function SettingRow({ label, hint, htmlFor, children }: { label: ReactNode; hint?: ReactNode; htmlFor?: string; children?: ReactNode }) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <Label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}</Label>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** The model logo, with the agent's assigned colour around it. */
export function AgentAvatar({ model, harness, color, size = "sm", dim = false, className }: Pick<AgentView, "model" | "harness" | "color"> & { size?: "sm" | "md"; dim?: boolean; className?: string }) {
  const src = agentIcon(model, harness);
  const iconSize = size === "md" ? "size-5" : "size-3.5";
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-md border bg-white text-black/75",
        size === "md" ? "size-9" : "size-6",
        dim && "opacity-45 grayscale",
        className,
      )}
      style={{ borderColor: agentColor(color) }}
    >
      {src ? <img src={src} alt="" className={iconSize} /> : <ModelIcon className={iconSize} />}
    </span>
  );
}

/** A small round status light. `pulse` animates it (stopped under reduced motion by index.css). */
export function StatusDot({ className, pulse = false }: { className: string; pulse?: boolean }) {
  return (
    <span aria-hidden className="relative inline-flex size-2 shrink-0">
      {pulse && <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", className)} />}
      <span className={cn("relative size-2 rounded-full", className)} />
    </span>
  );
}
