import { cn } from "cn";
import type { AgentState, Evidence } from "../types/agent";
import { InferredIcon, ObservedIcon, STATE_ICONS } from "./icons";
import { EVIDENCE_LABELS, TONE_TEXT, stateLabel, stateTone } from "./labels";

/** Tinted surface per tone; the label keeps the tone's text colour on top of it. */
const TONE_SURFACE = {
  working: "bg-info/10 border-info/25",
  thinking: "bg-working/10 border-working/25",
  waiting: "bg-muted border-border",
  attention: "bg-attention-panel border-attention",
  error: "bg-negative/10 border-negative/40",
  done: "bg-positive/10 border-positive/25",
  gone: "bg-transparent border-border",
} as const;

/** The state with its icon and colour, then how sure it is. */
export function StateBadge({ state, evidence, className }: { state: AgentState; evidence: Evidence; className?: string }) {
  const tone = stateTone(state);
  const Icon = STATE_ICONS[state];
  return (
    <span
      className={cn("inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs", className)}
      data-evidence={evidence}
      data-attention={tone === "attention" || tone === "error"}
    >
      {/* same box as EvidenceMark, so both chips are one small size */}
      <span className={cn("inline-flex min-w-0 items-center gap-1 rounded-md border px-1 py-px text-[11px] font-medium wrap-anywhere", TONE_SURFACE[tone], TONE_TEXT[tone])}>
        <Icon aria-hidden className="size-3 shrink-0" />
        {stateLabel(state)}
      </span>
      <EvidenceMark evidence={evidence} />
    </span>
  );
}

/** Observed or Inferred, told apart by word, icon and border (solid or dashed), never by colour alone. */
export function EvidenceMark({ evidence }: { evidence: Evidence }) {
  const Icon = evidence === "observed" ? ObservedIcon : InferredIcon;
  return (
    <span
      title={EVIDENCE_LABELS[evidence]}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1 py-px text-[11px] text-muted-foreground",
        evidence === "inferred" ? "border-dashed border-muted-foreground/60" : "border-border",
      )}
    >
      <Icon aria-hidden className="size-3 shrink-0" />
      {/* a narrow panel keeps the icon and border; the word stays for screen readers and the tooltip */}
      <span className="@max-[15rem]:sr-only">{EVIDENCE_LABELS[evidence]}</span>
    </span>
  );
}
