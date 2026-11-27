import { useEffect, useState } from "react";
import { cn } from "cn";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { listLayouts, listOffices, loadSettings, OFFICE_LAYOUT_PREFIX, openLayoutsFolder, saveSettings, type AppSettings } from "../ipc/backend";
import { BellIcon, DatabaseIcon, FolderOpenIcon, InfoIcon, MapIcon, PaletteIcon, PowerIcon, SettingsIcon } from "./icons";
import { PageHeader, SectionCard, SettingRow } from "./Page";

/** The color theme choice; "system" follows Windows' app mode. Kept in localStorage `appearance.theme`. */
export type Theme = "light" | "dark" | "system";

const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

/** The backend accepts these (settings.rs RETENTION_CHOICES). */
const RETENTION_DAYS = [7, 30, 90];

/** Application preferences. Each change is saved at once; the backend returns what is in effect. */
export function SettingsView({ theme, onThemeChange, layoutError, onLayoutChange }: {
  theme: Theme;
  onThemeChange(theme: Theme): void;
  layoutError: string | null;
  onLayoutChange(): void;
}) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<string[]>([]);
  /** Offices saved from My Office (ADR-0017): a layout too, once their five rooms are marked. */
  const [offices, setOffices] = useState<string[]>([]);
  const refreshLayouts = () =>
    Promise.all([listLayouts().then(setLayouts), listOffices().then(setOffices)]).catch((e) => setError(String(e)));
  useEffect(() => {
    loadSettings().then(setSettings, (e) => setError(String(e)));
    refreshLayouts();
  }, []);
  const save = (next: AppSettings) => {
    setError(null);
    return saveSettings(next).then(setSettings, (e) => setError(String(e)));
  };

  return (
    <main className="min-h-0 min-w-0 overflow-y-auto px-6 py-5" aria-label="Settings">
      <div className="grid gap-4">
        <PageHeader icon={SettingsIcon} title="Settings" description="Each change is saved at once." />
        <SectionCard icon={PaletteIcon} title="Appearance" description="How Agentopia looks on this computer.">
          <fieldset className="px-4 py-4">
            <legend className="sr-only">Color theme</legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
              {THEMES.map((t) => (
                <ThemeCard key={t.id} theme={t.id} label={t.label} checked={theme === t.id} onSelect={() => onThemeChange(t.id)} />
              ))}
            </div>
          </fieldset>
        </SectionCard>
        {error && (
          <Alert variant="destructive" className="wrap-anywhere">
            {error}
          </Alert>
        )}
        {!settings ? (
          !error && <Alert role="status" className="text-muted-foreground">Loading settings…</Alert>
        ) : (
          <>
            <SectionCard icon={PowerIcon} title="General">
              <SwitchRow
                checked={settings.autostart}
                onChange={(autostart) => save({ ...settings, autostart })}
                label="Start Agentopia with Windows"
                hint="It starts in the tray and follows your agents from the moment you sign in."
              />
            </SectionCard>
            <SectionCard
              icon={BellIcon}
              title="Notifications"
              description="Shown only while Agentopia is in the background. Every 10 seconds at most: one approval notice per agent, one failure and one finished notice in all."
            >
              <SwitchRow checked={settings.notifyPermission} onChange={(notifyPermission) => save({ ...settings, notifyPermission })} label="An agent needs your approval" />
              <SwitchRow checked={settings.notifyError} onChange={(notifyError) => save({ ...settings, notifyError })} label="An action fails" />
              <SwitchRow checked={settings.notifyCompleted} onChange={(notifyCompleted) => save({ ...settings, notifyCompleted })} label="A lead agent finishes its reply" />
            </SectionCard>
            <SectionCard icon={MapIcon} title="Office layout" description="The map the office is drawn from.">
              <SettingRow label="Layout" htmlFor="office-layout">
                <Select
                  value={settings.layout}
                  items={[
                    { value: "default", label: "Default" },
                    { value: "@builtin", label: "Built-in office" },
                    ...layouts.map((name) => ({ value: name, label: name })),
                    ...offices.map((name) => ({ value: OFFICE_LAYOUT_PREFIX + name, label: name })),
                  ]}
                  onOpenChange={(open) => open && void refreshLayouts()}
                  onValueChange={(layout) => layout && void save({ ...settings, layout }).then(onLayoutChange)}
                >
                  <SelectTrigger id="office-layout" className="w-52 max-w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="default">Default</SelectItem>
                      <SelectItem value="@builtin">Built-in office</SelectItem>
                    </SelectGroup>
                    {layouts.length > 0 && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectGroupLabel>Layouts folder</SelectGroupLabel>
                          {layouts.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </>
                    )}
                    {offices.length > 0 && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectGroupLabel>My offices</SelectGroupLabel>
                          {offices.map((name) => (
                            <SelectItem key={name} value={OFFICE_LAYOUT_PREFIX + name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </>
                    )}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" type="button" onClick={() => void openLayoutsFolder().then(refreshLayouts, (e) => setError(String(e)))}>
                  <FolderOpenIcon aria-hidden />
                  Open layouts folder
                </Button>
              </SettingRow>
              <div className="px-4 py-3">
                <div className="flex gap-2.5 rounded-lg bg-muted/70 px-3 py-2.5 text-sm text-muted-foreground">
                  <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <p>
                    A layout is a map file made in the Tiled editor, kept in that folder. Start from <code className="rounded bg-background px-1 font-mono text-xs text-foreground">default-office.tmj</code> or <code className="rounded bg-background px-1 font-mono text-xs text-foreground">built-in-office.tmj</code> (they use the office's own tiles), keep the five required areas (Reception, Engineering, Meeting room, Library, Lounge) and their seats and spots, and save it under a new name. The other rooms are optional, and a missing one falls back to a room the map has.
                  </p>
                </div>
                <div className="mt-2 flex gap-2.5 rounded-lg bg-muted/70 px-3 py-2.5 text-sm text-muted-foreground">
                  <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <p>Offices you build in My Office are listed under My offices. Mark their five rooms there first, then pick one here or use its "Use as live office" button.</p>
                </div>
                {layoutError && (
                  <Alert className="mt-3 border-attention bg-attention-panel wrap-anywhere text-attention">
                    {layoutError}. The Default office is shown.
                  </Alert>
                )}
              </div>
            </SectionCard>
            <SectionCard icon={DatabaseIcon} title="History">
              <SettingRow label="Keep activity for" htmlFor="retention-days" hint={<span id="retention-help">Older events, and the sessions and agents left without them, are removed every hour.</span>}>
                <Select
                  value={settings.retentionDays}
                  items={RETENTION_DAYS.map((d) => ({ value: d, label: `${d} days` }))}
                  onValueChange={(retentionDays) => retentionDays !== null && void save({ ...settings, retentionDays })}
                >
                  <SelectTrigger id="retention-days" aria-describedby="retention-help" className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RETENTION_DAYS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d} days
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingRow>
            </SectionCard>
          </>
        )}
      </div>
    </main>
  );
}

/** A small drawing of a window in one theme: three text lines and an accent button. Fixed colours, so each card shows its own theme in either mode. */
function ThemePreview({ dark, className }: { dark: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 p-3", dark ? "bg-[#1c1c1e]" : "bg-white", className)}>
      <span className={cn("h-2 w-1/2 rounded-full", dark ? "bg-[#4a4a50]" : "bg-[#d4d4d8]")} />
      <span className={cn("h-2 w-4/5 rounded-full", dark ? "bg-[#3f3f46]" : "bg-[#e4e4e7]")} />
      <span className={cn("h-2 w-2/3 rounded-full", dark ? "bg-[#3f3f46]" : "bg-[#e4e4e7]")} />
      <span className={cn("mt-1 h-3 w-10 rounded-full", dark ? "bg-[#e5e5e5]" : "bg-[#262626]")} />
    </div>
  );
}

/** One theme as a radio card: its preview on top, a radio dot and the name below. */
function ThemeCard({ theme, label, checked, onSelect }: { theme: Theme; label: string; checked: boolean; onSelect(): void }) {
  return (
    <label
      className={cn(
        "group cursor-pointer rounded-xl border p-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        checked ? "border-brand bg-brand/8" : "border-border hover:bg-muted/50",
      )}
    >
      <input type="radio" name="color-theme" value={theme} checked={checked} onChange={onSelect} className="sr-only" />
      <div aria-hidden className="grid overflow-hidden rounded-lg border border-border">
        {theme === "system" ? (
          <div className="grid grid-cols-2">
            <ThemePreview dark={false} />
            <ThemePreview dark />
          </div>
        ) : (
          <ThemePreview dark={theme === "dark"} />
        )}
      </div>
      <span className="mt-2.5 flex items-center gap-2.5 px-1">
        <span
          aria-hidden
          className={cn("grid size-4.5 shrink-0 place-items-center rounded-full border", checked ? "border-brand bg-brand" : "border-muted-foreground/50 bg-muted")}
        >
          {checked && <span className="size-1.5 rounded-full bg-brand-foreground" />}
        </span>
        <span className="text-sm font-semibold text-foreground">{label}</span>
      </span>
    </label>
  );
}

/** An on/off setting: the whole row is the label, the switch sits on the right. */
function SwitchRow({ checked, onChange, label, hint }: { checked: boolean; onChange(v: boolean): void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 px-4 py-3 transition-colors hover:bg-muted/40">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
