import { useEffect, useState } from "react";
import { cn } from "cn";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { loadSettings, saveSettings, setAppIcon, type AppSettings } from "../ipc/backend";
import { useUiSound } from "../sound/scope";
import { playUi } from "../sound/ui";
import { useLogoTheme } from "../store/logoTheme";
import { useTitleScreen, windLabel } from "../store/titleScreen";
import { BellIcon, CheckIcon, DatabaseIcon, FailedIcon, PaletteIcon, PowerIcon } from "./icons";
import { AgentopiaLogo, LOGO_THEMES } from "./logo/AgentopiaLogo";
import { EFFECT_LABELS, themeEffects } from "./logo/logoCore";
import { renderAppIconPNG } from "./logo/appIcon";
import { AppIconPreview } from "./logo/AppIconPreview";
import { ThemeBackdrop } from "./logo/ThemeBackdrop";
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

/** Where the title screen's particles draw against the letters. */
const TITLE_LAYERS = [
  { id: "back", label: "Behind" },
  { id: "both", label: "Both" },
  { id: "front", label: "In front" },
] as const;

/** The applied icon choice on this device: a logo theme id, or "default". The icon itself is the PNG the backend saved. */
const APP_ICON_KEY = "appearance.appIcon";

/** The applied icon theme saved on this device, or null when the default icon is in use. */
function storedAppIcon(): string | null {
  try {
    const id = localStorage.getItem(APP_ICON_KEY);
    return id && LOGO_THEMES.some((t) => t.id === id) ? id : null;
  } catch {
    return null;
  }
}

function rememberAppIcon(theme: string): void {
  try {
    localStorage.setItem(APP_ICON_KEY, theme);
  } catch {
    // storage can be unavailable; the icon itself is already applied
  }
}

/** Application preferences. Each change is saved at once; the backend returns what is in effect. */
export function SettingsView({ theme, onThemeChange }: {
  theme: Theme;
  onThemeChange(theme: Theme): void;
}) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sound = useUiSound();
  const logoTheme = useLogoTheme((s) => s.theme);
  const setLogoTheme = useLogoTheme((s) => s.setTheme);
  const logoThemeApp = useLogoTheme((s) => s.applyToApp);
  const setLogoThemeApp = useLogoTheme((s) => s.setApplyToApp);
  // The picker starts on the applied theme, or on the default icon's theme (the bundled golden "A").
  const [iconTheme, setIconTheme] = useState(() => storedAppIcon() ?? "golden");
  const [defaultInUse, setDefaultInUse] = useState(() => storedAppIcon() === null);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconStatus, setIconStatus] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(() => {
    loadSettings().then(setSettings, (e) => setError(String(e)));
  }, []);
  const save = (next: AppSettings) => {
    setError(null);
    return saveSettings(next).then(setSettings, (e) => {
      setError(String(e));
      playUi("error");
    });
  };
  const applyIcon = () => {
    setIconBusy(true);
    setIconStatus(null);
    renderAppIconPNG(iconTheme)
      .then((png) => setAppIcon(png))
      .then(
        () => {
          rememberAppIcon(iconTheme);
          setDefaultInUse(false);
          setIconStatus({ text: "Icon applied", error: false });
          playUi("success");
        },
        (e) => {
          setIconStatus({ text: String(e), error: true });
          playUi("error");
        },
      )
      .finally(() => setIconBusy(false));
  };
  const useDefaultIcon = () => {
    setIconBusy(true);
    setIconStatus(null);
    setAppIcon(null)
      .then(
        () => {
          rememberAppIcon("default");
          setDefaultInUse(true);
          setIconStatus({ text: "Default icon in use", error: false });
          playUi("success");
        },
        (e) => {
          setIconStatus({ text: String(e), error: true });
          playUi("error");
        },
      )
      .finally(() => setIconBusy(false));
  };

  return (
    <main className="min-h-0 min-w-0 overflow-y-auto px-6 py-5" aria-label="Settings">
      <PageHeader title="Settings" description="Each change is saved at once." />
      <Tabs defaultValue="general">
        <TabsList activateOnFocus>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="data">Data &amp; History</TabsTrigger>
          <TabsTrigger value="title">Title Screen</TabsTrigger>
        </TabsList>
        {error && (
          <Alert variant="destructive" className="wrap-anywhere">
            {error}
          </Alert>
        )}
        <TabsContent value="general">
          {settings ? (
            <SectionCard icon={PowerIcon} title="General">
              <SwitchRow
                checked={settings.autostart}
                onChange={(autostart) => save({ ...settings, autostart })}
                label="Start Agentopia with Windows"
                hint="It starts in the tray and follows your agents from the moment you sign in."
              />
            </SectionCard>
          ) : (
            !error && <Alert role="status" className="text-muted-foreground">Loading settings…</Alert>
          )}
        </TabsContent>
        <TabsContent value="appearance">
          <SectionCard icon={PaletteIcon} title="Appearance" description="How Agentopia looks on this computer.">
            <fieldset className="px-4 py-4">
              <legend className="sr-only">Color theme</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {THEMES.map((t) => (
                  <ThemeCard
                    key={t.id}
                    theme={t.id}
                    label={t.label}
                    checked={theme === t.id}
                    onSelect={() => {
                      onThemeChange(t.id);
                      sound("click");
                    }}
                  />
                ))}
              </div>
            </fieldset>
            <div className="border-t border-border px-4 py-4 md:grid md:grid-cols-2 md:items-start md:gap-6">
              <div className="min-w-0">
                <label htmlFor="logo-theme" className="text-sm font-medium text-foreground">Logo theme</label>
                <p className="mt-0.5 text-sm text-muted-foreground">The Agentopia logo, shown live below. It can also color the whole app.</p>
                <div className="relative mt-3 grid h-52 place-items-center overflow-hidden rounded-xl border border-border" aria-hidden>
                  <ThemeBackdrop theme={logoTheme} />
                  <AgentopiaLogo theme={logoTheme} size="preview" className="relative z-10" />
                </div>
                <div className="mt-2">
                  <Select
                    value={logoTheme}
                    items={LOGO_THEMES.map((t) => ({ value: t.id, label: t.label }))}
                    onValueChange={(id) => id !== null && setLogoTheme(id)}
                  >
                    <SelectTrigger id="logo-theme" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LOGO_THEMES.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="mt-4 flex items-start justify-between gap-6">
                  <div className="min-w-0">
                    <label htmlFor="logo-theme-app" className="text-sm font-medium text-foreground">Use logo theme for app colors</label>
                    <p id="logo-theme-app-help" className="mt-0.5 text-sm text-muted-foreground">Colors the whole app to match the logo theme. Off keeps the default Light and Dark colors.</p>
                  </div>
                  <Switch id="logo-theme-app" checked={logoThemeApp} onCheckedChange={setLogoThemeApp} aria-describedby="logo-theme-app-help" />
                </div>
              </div>
              <div className="mt-6 min-w-0 md:mt-0">
                <label htmlFor="app-icon" className="text-sm font-medium text-foreground">App icon</label>
                <p className="mt-0.5 text-sm text-muted-foreground">The Agentopia icon on the taskbar, title bar and tray.</p>
                <div className="mt-3 grid h-52 place-items-center overflow-hidden rounded-xl border border-border">
                  <AppIconPreview theme={iconTheme} />
                </div>
                <div className="mt-2">
                  <Select
                    value={iconTheme}
                    items={LOGO_THEMES.map((t) => ({ value: t.id, label: t.label }))}
                    onValueChange={(id) => id !== null && setIconTheme(id)}
                  >
                    <SelectTrigger id="app-icon" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LOGO_THEMES.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button type="button" onClick={applyIcon} disabled={iconBusy || (defaultInUse && iconTheme === "golden")}>
                    Apply icon
                  </Button>
                  <Button type="button" variant="secondary" onClick={useDefaultIcon} disabled={iconBusy}>
                    Use default (Golden)
                  </Button>
                  {iconStatus && (
                    <span role="status" className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground wrap-anywhere">
                      {iconStatus.error ? (
                        <FailedIcon aria-hidden className="size-3.5 shrink-0" />
                      ) : (
                        <CheckIcon aria-hidden className="size-3.5 shrink-0" />
                      )}
                      {iconStatus.text}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>
        </TabsContent>
        <TabsContent value="notifications">
          {settings ? (
            <SectionCard
              icon={BellIcon}
              title="Notifications"
              description="Shown only while Agentopia is in the background. Every 10 seconds at most: one approval notice per agent, one failure and one finished notice in all."
            >
              <SwitchRow checked={settings.notifyPermission} onChange={(notifyPermission) => save({ ...settings, notifyPermission })} label="An agent needs your approval" />
              <SwitchRow checked={settings.notifyError} onChange={(notifyError) => save({ ...settings, notifyError })} label="An action fails" />
              <SwitchRow checked={settings.notifyCompleted} onChange={(notifyCompleted) => save({ ...settings, notifyCompleted })} label="A lead agent finishes its reply" />
            </SectionCard>
          ) : (
            !error && <Alert role="status" className="text-muted-foreground">Loading settings…</Alert>
          )}
        </TabsContent>
        <TabsContent value="data">
          {settings ? (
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
          ) : (
            !error && <Alert role="status" className="text-muted-foreground">Loading settings…</Alert>
          )}
        </TabsContent>
        <TabsContent value="title">
          <TitleScreenSettings />
        </TabsContent>
      </Tabs>
    </main>
  );
}

/** The Title Screen tab: motion, the theme's effects and the particle controls the screen reads live. */
function TitleScreenSettings() {
  const prefs = useTitleScreen((s) => s.prefs);
  const setPrefs = useTitleScreen((s) => s.setPrefs);
  const resetParticles = useTitleScreen((s) => s.resetParticles);
  const setOpen = useTitleScreen((s) => s.setOpen);
  const logoTheme = useLogoTheme((s) => s.theme);
  const effects = themeEffects(logoTheme);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toggleEffect = (type: string, on: boolean) => {
    setPrefs({ off: on ? prefs.off.filter((t) => t !== type) : [...prefs.off, type] });
  };

  return (
    <div className="grid gap-4">
      {reducedMotion && (
        <p className="text-sm text-muted-foreground">Your computer asks for reduced motion: the title screen keeps its motion and particles off.</p>
      )}
      <SectionCard title="Motion">
        <SwitchRow checked={prefs.bounce} onChange={(bounce) => setPrefs({ bounce })} label="Letter bounce" hint="Letters hop in a wave." />
        <SwitchRow checked={prefs.shine} onChange={(shine) => setPrefs({ shine })} label="Shine sweep" hint="A light pass every few seconds." />
      </SectionCard>
      <SectionCard title="Particles and effects">
        <div className="px-4 py-3">
          <span id="title-effects-label" className="text-sm font-medium text-foreground">Effects in this theme</span>
          <p className="mt-0.5 text-sm text-muted-foreground">The effects the current logo theme uses on the title screen.</p>
        </div>
        {effects.length > 0 ? (
          effects.map((type) => (
            <label key={type} htmlFor={`title-effect-${type}`} className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
              <Checkbox id={`title-effect-${type}`} checked={!prefs.off.includes(type)} onCheckedChange={(on) => toggleEffect(type, on)} aria-describedby="title-effects-label" />
              <span className="text-sm font-medium text-foreground">{EFFECT_LABELS[type] ?? type}</span>
            </label>
          ))
        ) : (
          <p className="px-4 py-3 text-sm text-muted-foreground">This logo theme has no particles.</p>
        )}
        <RangeRow id="title-amount" label="Amount" value={prefs.amount} min={0} max={300} step={10} display={`${prefs.amount}%`} onChange={(amount) => setPrefs({ amount })} />
        <RangeRow id="title-speed" label="Speed" value={prefs.speed} min={25} max={300} step={5} display={`${prefs.speed}%`} onChange={(speed) => setPrefs({ speed })} />
        <RangeRow id="title-wind" label="Wind" value={prefs.wind} min={-40} max={40} step={2} display={windLabel(prefs.wind)} onChange={(wind) => setPrefs({ wind })} />
        <RangeRow id="title-burst" label="Click burst size" value={prefs.burstSize} min={0} max={150} step={2} display={String(prefs.burstSize)} onChange={(burstSize) => setPrefs({ burstSize })} />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-64">
            <span id="title-layer-label" className="text-sm font-medium text-foreground">Layer</span>
            <p className="mt-0.5 text-sm text-muted-foreground">Where particles draw against the letters.</p>
          </div>
          <div role="group" aria-labelledby="title-layer-label" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {TITLE_LAYERS.map((layer) => {
              const on = prefs.layer === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPrefs({ layer: layer.id })}
                  className={cn(
                    "h-7 rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {layer.label}
                </button>
              );
            })}
          </div>
        </div>
        <SwitchRow checked={prefs.clickBurst} onChange={(clickBurst) => setPrefs({ clickBurst })} label="Click bursts" hint="Sparkles where you click the title screen." />
        <div className="px-4 py-3">
          <Button type="button" variant="outline" onClick={resetParticles}>Reset particles</Button>
        </div>
      </SectionCard>
      <SectionCard title="Preview">
        <div className="px-4 py-3">
          <Button type="button" onClick={() => setOpen(true)}>Preview title screen</Button>
        </div>
      </SectionCard>
    </div>
  );
}

/** One range slider row: its name and value on top, the native range below. */
function RangeRow({ id, label, value, min, max, step, display, onChange }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange(value: number): void;
}) {
  return (
    <label htmlFor={id} className="grid gap-1 px-4 py-3">
      <span className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{display}</span>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary"
      />
    </label>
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
