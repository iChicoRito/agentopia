import { useId, type ComponentType } from "react";
import { cn } from "cn";
import { Switch } from "../../components/ui/switch";

type RowIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/**
 * One range slider row: its name and value on top, the native range below. The value is shown
 * visually but is hidden from the accessible name; the slider announces it with `aria-valuetext`.
 * An optional icon sits before the name and leaves the default layout of other tabs unchanged.
 */
export function RangeRow({ id, label, value, min, max, step, display, onChange, icon: Icon, valueClassName }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange(value: number): void;
  icon?: RowIcon;
  /** Extra classes for the value text, e.g. the Audio tab's 500 weight; the default stays unchanged. */
  valueClassName?: string;
}) {
  const labelId = useId();
  return (
    <label htmlFor={id} className="grid gap-1 px-4 py-3">
      <span className="flex items-center justify-between gap-4">
        {Icon ? (
          <span className="flex min-w-0 items-center gap-2">
            <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            <span id={labelId} className="text-sm font-medium text-foreground">{label}</span>
          </span>
        ) : (
          <span id={labelId} className="text-sm font-medium text-foreground">{label}</span>
        )}
        <span aria-hidden="true" className={cn("text-sm text-muted-foreground tabular-nums", valueClassName)}>{display}</span>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-labelledby={labelId}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary"
      />
    </label>
  );
}

/**
 * An on/off setting: the whole row is the label, the switch sits on the right. The hint is a
 * description for the switch, not part of its name, and the layout stays as before.
 */
export function SwitchRow({ checked, onChange, label, hint, switchClassName, className, hintClassName, centered }: {
  checked: boolean;
  onChange(v: boolean): void;
  label: string;
  hint?: string;
  /** Extra classes for the switch, e.g. the Audio tab's stronger focus ring; resting visuals stay the same. */
  switchClassName?: string;
  /** Extra classes for the row, e.g. the Audio column's spacing; the default rows are unchanged. */
  className?: string;
  /** Extra classes for the hint, e.g. the Audio tab's 12 px line; the default hint is unchanged. */
  hintClassName?: string;
  /** Centred variant: label and switch on one line, hint below; the default row is unchanged. */
  centered?: boolean;
}) {
  const labelId = useId();
  const hintId = useId();
  return centered ? (
    <label className={cn("flex cursor-pointer flex-col items-center gap-1 px-0 py-3 text-center transition-colors hover:bg-muted/40", className)}>
      <span className="flex items-center gap-2">
        <span id={labelId} className="text-sm font-medium text-foreground">{label}</span>
        <Switch checked={checked} onCheckedChange={onChange} aria-labelledby={labelId} aria-describedby={hint ? hintId : undefined} className={switchClassName} />
      </span>
      {hint && <span id={hintId} className={cn("block max-w-64 text-xs text-muted-foreground", hintClassName)}>{hint}</span>}
    </label>
  ) : (
    <label className={cn("flex cursor-pointer items-center justify-between gap-6 px-4 py-3 transition-colors hover:bg-muted/40", className)}>
      <span className="min-w-0">
        <span id={labelId} className="block text-sm font-medium text-foreground">{label}</span>
        {hint && <span id={hintId} className={cn("mt-0.5 block text-sm text-muted-foreground", hintClassName)}>{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-labelledby={labelId} aria-describedby={hint ? hintId : undefined} className={switchClassName} />
    </label>
  );
}
