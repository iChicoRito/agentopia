import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { loadSettings, saveSettings, setAppIcon, type AppSettings } from "../ipc/backend";
import { useUiSound } from "../sound/scope";
import { playUi } from "../sound/ui";
import { useLogoTheme } from "../store/logoTheme";
import { useTitleScreen, windLabel } from "../store/titleScreen";
import { BellIcon, DatabaseIcon, PowerIcon } from "./icons";
import { AgentopiaLogo, LOGO_THEMES } from "./logo/AgentopiaLogo";
import { EFFECT_LABELS, THEME_GROUPS, themeEffects } from "./logo/logoCore";
import { renderAppIconPNG } from "./logo/appIcon";
import { AppIconPreview } from "./logo/AppIconPreview";
import { createThemeSync, iconNeedsApply } from "./logo/iconSync";
import { playThemeStinger } from "./logo/stingers";
import { ThemeBackdrop } from "./logo/ThemeBackdrop";
import { PageHeader, SectionCard, SettingRow } from "./Page";
import { About } from "./settings/About";
import { AudioSettings } from "./settings/MusicPlayer";
import { RangeRow, SwitchRow } from "./settings/rows";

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

/** What the title screen paints behind the logo. */
const TITLE_BACKDROPS = [
  { id: "moving-matched", label: "Moving Matched Scene" },
  { id: "matched", label: "Matched" },
  { id: "gradient", label: "Gradient" },
] as const;

/** How fast the moving scene scrolls. */
const SCENE_SPEED_OPTIONS = [
  { id: 0.5, label: "Slow" },
  { id: 1, label: "Normal" },
  { id: 2.5, label: "Fast" },
] as const;

/** The theme ids of one Select group, with their on-screen names. */
const themeItems = (ids: readonly string[]) => ids.map((id) => ({ id, label: LOGO_THEMES.find((t) => t.id === id)?.label ?? id }));

/** The logo theme whose icon is applied on this device. The icon itself is the PNG the backend saved. */
const APP_ICON_KEY = "appearance.appIcon";

/** The applied icon theme saved on this device, or null when none has been recorded yet. */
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

/** Reports an apply failure to the Settings view that is mounted right now. */
let reportIconError: ((failed: boolean) => void) | null = null;

/**
 * One icon sync for the whole app, not one per Settings mount. The debounce and the apply queue
 * outlive the Settings view, so leaving the tab cannot drop the last theme or start a second
 * queue. The queue re-checks the saved icon when an apply actually runs; the view only asks.
 */
const iconSync = createThemeSync(async (theme) => {
  if (!iconNeedsApply(storedAppIcon(), theme)) {
    reportIconError?.(false);
    return;
  }
  reportIconError?.(false);
  try {
    const png = await renderAppIconPNG(theme);
    await setAppIcon(png);
    rememberAppIcon(theme);
  } catch (error) {
    console.error("Couldn't update the app icon", error);
    reportIconError?.(true);
  }
});

/**
 * Boot reconcile: apply the saved logo theme's icon once at app start when it differs from the
 * stored icon. It shares the module queue with Settings, so a Settings mount just afterwards
 * queues the same theme and the queue's stored check skips the duplicate write.
 */
export function reconcileIconAtBoot(): void {
  try {
    const theme = useLogoTheme.getState().theme;
    if (!iconNeedsApply(storedAppIcon(), theme)) return;
    iconSync.request(theme);
    iconSync.flush();
  } catch (error) {
    console.error("Couldn't reconcile the app icon", error);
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
  const titleBackdrop = useTitleScreen((s) => s.prefs.backdrop);
  const sceneMotion = useTitleScreen((s) => s.prefs.sceneMotion);
  const sceneSpeed = useTitleScreen((s) => s.prefs.sceneSpeed);
  const [iconError, setIconError] = useState(false);
  useEffect(() => {
    loadSettings().then(setSettings, (e) => setError(String(e)));
  }, []);
  useEffect(() => {
    const report = (failed: boolean) => setIconError(failed);
    reportIconError = report;
    return () => {
      if (reportIconError === report) reportIconError = null;
      // Leaving Settings must not drop a theme change still inside the debounce window.
      iconSync.flush();
    };
  }, []);
  // Reconcile the saved icon once when Settings opens, then debounce real logo-theme changes.
  const firstIconSync = useRef(true);
  useEffect(() => {
    iconSync.request(logoTheme);
    if (firstIconSync.current) {
      firstIconSync.current = false;
      iconSync.flush();
    }
    // Clearing is separate from the request: the queue re-checks the saved icon when it runs.
    if (!iconNeedsApply(storedAppIcon(), logoTheme)) setIconError(false);
  }, [logoTheme]);
  const save = (next: AppSettings) => {
    setError(null);
    return saveSettings(next).then(setSettings, (e) => {
      setError(String(e));
      playUi("error");
    });
  };
  return (
    <main className="min-h-0 min-w-0 overflow-y-auto px-6 py-5" aria-label="Settings">
      <PageHeader title="Settings" description="Each change is saved at once." />
      <Tabs defaultValue="general">
        <TabsList activateOnFocus className="max-w-full flex-wrap">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="data">Data &amp; History</TabsTrigger>
          <TabsTrigger value="audio">Audio</TabsTrigger>
          <TabsTrigger value="about">About</TabsTrigger>
        </TabsList>
        {error && (
          <Alert variant="destructive" className="wrap-anywhere">
            {error}
          </Alert>
        )}
        <TabsContent value="general">
          {settings ? (
            <div className="grid gap-4">
              <SectionCard icon={PowerIcon} title="General">
                <SwitchRow
                  checked={settings.autostart}
                  onChange={(autostart) => save({ ...settings, autostart })}
                  label="Start Agentopia with Windows"
                  hint="It starts in the tray and follows your agents from the moment you sign in."
                />
              </SectionCard>
            </div>
          ) : (
            !error && <Alert role="status" className="text-muted-foreground">Loading settings…</Alert>
          )}
        </TabsContent>
        <TabsContent value="appearance" className="@container max-w-5xl">
          <div className="grid gap-4 @min-[54rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <SectionCard title="System Theme" className="[&>div:last-child]:grid [&>div:last-child]:grow [&>div:last-child]:grid-rows-[1fr_auto]">
              <fieldset className="min-w-0 px-4 py-4">
                <legend className="sr-only">Color theme</legend>
                <div className="grid gap-3 @min-[25rem]:grid-cols-3">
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
              <SwitchRow
                checked={logoThemeApp}
                onChange={setLogoThemeApp}
                label="Use logo theme for app colors"
                hint="Match the app colors to the selected logo theme."
              />
            </SectionCard>
            <SectionCard title="Logo and app icon">
              <SettingRow label="Logo theme" htmlFor="logo-theme">
                <Select
                  value={logoTheme}
                  items={LOGO_THEMES.map((t) => ({ value: t.id, label: t.label }))}
                  onValueChange={(id) => {
                    // The stinger previews the pick and applies it at the cut, so the preview and icon follow then.
                    if (id === null || id === logoTheme) return;
                    void playThemeStinger("screen", id, () => setLogoTheme(id));
                  }}
                >
                  <SelectTrigger id="logo-theme" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectGroupLabel>Classic</SelectGroupLabel>
                      {themeItems(THEME_GROUPS.classic).map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectGroupLabel>Agentopia Office</SelectGroupLabel>
                      {themeItems(THEME_GROUPS.office).map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </SettingRow>
              <div className="grid gap-4 px-4 py-4 @min-[32rem]:grid-cols-[minmax(0,1fr)_9rem]">
                <figure className="min-w-0">
                  <figcaption className="mb-2 text-sm font-medium">Logo preview</figcaption>
                  <div className="relative grid h-36 place-items-center overflow-hidden rounded-[26px]" aria-hidden>
                    <ThemeBackdrop theme={logoTheme} variant={titleBackdrop} moving={titleBackdrop === "moving-matched" || sceneMotion} speed={sceneSpeed} />
                    <AgentopiaLogo theme={logoTheme} size="preview" className="relative" />
                  </div>
                </figure>
                <figure className="min-w-0">
                  <figcaption className="mb-2 text-sm font-medium">App icon preview</figcaption>
                  <div className="grid h-36 place-items-center">
                    <AppIconPreview theme={logoTheme} size={144} />
                  </div>
                  {iconError && (
                    <p role="status" className="mt-1 text-xs text-muted-foreground">Couldn't update the app icon</p>
                  )}
                </figure>
              </div>
            </SectionCard>
            <TitleScreenSettings />
          </div>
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
        <TabsContent value="audio">
          <AudioSettings />
        </TabsContent>
        <TabsContent value="about">
          <About />
        </TabsContent>
      </Tabs>
    </main>
  );
}

/** The launch screen controls in Appearance. */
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
    <SectionCard
      title="Title screen"
      className="col-span-full"
      action={<Button type="button" size="sm" onClick={() => setOpen(true)}>Preview title screen</Button>}
    >
      {reducedMotion && (
        <p className="px-4 py-3 text-sm text-muted-foreground">Windows has reduced motion enabled. Title screen animations and particles are off.</p>
      )}
      <div className="grid divide-y @min-[46rem]:grid-cols-2 @min-[46rem]:divide-x @min-[46rem]:divide-y-0">
        <div className="min-w-0 divide-y">
          <section aria-labelledby="title-motion-heading">
            <h4 id="title-motion-heading" className="px-4 pt-4 text-sm font-semibold">Backdrop and motion</h4>
            <div className="grid gap-2 px-4 py-3">
              <span id="title-backdrop-label" className="text-sm font-medium">Backdrop</span>
              <div role="group" aria-labelledby="title-backdrop-label" className="grid w-fit grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {TITLE_BACKDROPS.map((backdrop) => {
                  const on = prefs.backdrop === backdrop.id;
                  return (
                    <button
                      key={backdrop.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPrefs({ backdrop: backdrop.id })}
                      className={cn(
                        "h-7 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {backdrop.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {prefs.backdrop === "matched" && (
              <SwitchRow checked={prefs.sceneMotion} onChange={(sceneMotion) => setPrefs({ sceneMotion })} label="Moving background" hint="The scene scrolls sideways in parallax layers." />
            )}
            {(prefs.backdrop === "moving-matched" || (prefs.backdrop === "matched" && prefs.sceneMotion)) && (
              <div className="grid gap-2 px-4 py-3">
                <span id="title-scene-speed-label" className="text-sm font-medium">Moving speed</span>
                <div role="group" aria-labelledby="title-scene-speed-label" className="grid w-fit grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                  {SCENE_SPEED_OPTIONS.map((speed) => {
                    const on = prefs.sceneSpeed === speed.id;
                    return (
                      <button
                        key={speed.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPrefs({ sceneSpeed: speed.id })}
                        className={cn(
                          "h-7 rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          on ? "bg-background text-foreground shadow-sm shadow-black/10" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {speed.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <SwitchRow checked={prefs.bounce} onChange={(bounce) => setPrefs({ bounce })} label="Letter bounce" hint="Letters hop in a wave." />
            <SwitchRow checked={prefs.shine} onChange={(shine) => setPrefs({ shine })} label="Shine sweep" hint="A light pass every few seconds." />
          </section>
          <section aria-labelledby="title-effects-heading" className="px-4 py-4">
            <h4 id="title-effects-heading" className="text-sm font-semibold">Theme effects</h4>
            {effects.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-x-5">
                {effects.map((type) => (
                  <label key={type} htmlFor={`title-effect-${type}`} className="flex min-h-9 cursor-pointer items-center gap-2">
                    <Checkbox id={`title-effect-${type}`} checked={!prefs.off.includes(type)} onCheckedChange={(on) => toggleEffect(type, on)} />
                    <span className="text-sm font-medium text-foreground">{EFFECT_LABELS[type] ?? type}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">This logo theme has no particles.</p>
            )}
          </section>
        </div>
        <section aria-labelledby="title-particles-heading" className="min-w-0">
          <h4 id="title-particles-heading" className="px-4 pt-4 text-sm font-semibold">Particle controls</h4>
          <div className="grid @min-[30rem]:grid-cols-2">
            <RangeRow id="title-amount" label="Amount" value={prefs.amount} min={0} max={300} step={10} display={`${prefs.amount}%`} onChange={(amount) => setPrefs({ amount })} />
            <RangeRow id="title-speed" label="Speed" value={prefs.speed} min={25} max={300} step={5} display={`${prefs.speed}%`} onChange={(speed) => setPrefs({ speed })} />
            <RangeRow id="title-wind" label="Wind" value={prefs.wind} min={-40} max={40} step={2} display={windLabel(prefs.wind)} onChange={(wind) => setPrefs({ wind })} />
            <RangeRow id="title-burst" label="Click burst size" value={prefs.burstSize} min={0} max={150} step={2} display={String(prefs.burstSize)} onChange={(burstSize) => setPrefs({ burstSize })} />
          </div>
          <div className="grid gap-2 px-4 py-3">
            <span id="title-layer-label" className="text-sm font-medium">Particle layer</span>
            <div role="group" aria-labelledby="title-layer-label" className="grid w-fit grid-cols-3 gap-1 rounded-lg bg-muted p-1">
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
        </section>
      </div>
      <div className="flex justify-end px-4 py-3">
        <Button type="button" size="sm" variant="outline" onClick={resetParticles}>Reset particles</Button>
      </div>
    </SectionCard>
  );
}

/** A small drawing of a window in one theme: three text lines and an accent button. Fixed colours, so each card shows its own theme in either mode. */
function ThemePreview({ dark, className }: { dark: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5 p-2.5", dark ? "bg-[#1c1c1e]" : "bg-white", className)}>
      <span className={cn("h-2 w-1/2 rounded-full", dark ? "bg-[#4a4a50]" : "bg-[#d4d4d8]")} />
      <span className={cn("h-2 w-4/5 rounded-full", dark ? "bg-[#3f3f46]" : "bg-[#e4e4e7]")} />
      <span className={cn("h-2 w-2/3 rounded-full", dark ? "bg-[#3f3f46]" : "bg-[#e4e4e7]")} />
      <span className={cn("mt-1 h-3 w-2/5 max-w-10 rounded-full", dark ? "bg-[#e5e5e5]" : "bg-[#262626]")} />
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
