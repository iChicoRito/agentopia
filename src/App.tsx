import { TooltipProvider } from "./components/ui/tooltip";
import { IconButton } from "./ui/IconButton";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HistoryView } from "./history/HistoryView";
import { ReplayBar } from "./history/ReplayBar";
import { connectBackend, getReplay, loadMonitorStatus, loadSettings, OFFICE_LAYOUT_PREFIX, onCompact, onWindowVisible, readLayout, readOffice, setCompact, type MonitorStatus, type ReplayData, type SessionSummary } from "./ipc/backend";
import { useMusic } from "./music/player";
import { DEFAULT_MAP, DEFAULT_TSJ, parseLayout } from "./office/layout";
import type { OfficeMap } from "./office/tiled";
import { OfficeView } from "./office/OfficeView";
import { replayFrame, type ReplayKind } from "./replay";
import { setAudioActive } from "./sound/activity";
import { playUi } from "./sound/ui";
import { useAgents, useReplayAgents, type AgentsStore } from "./store/agents";
import { ShownStore } from "./store/shown";
import { useTitleScreen } from "./store/titleScreen";
import { useUpdates } from "./store/updates";

/** Dev-only synthetic replay (see replay.ts); unset in every normal build. */
const REPLAY = import.meta.env.VITE_OFFICE_REPLAY as ReplayKind | undefined;
import { ActivityFeed } from "./ui/ActivityFeed";
import { AgentDetails } from "./ui/AgentDetails";
import { CompactIcon, ExpandIcon } from "./ui/icons";
import { Integrations } from "./ui/Integrations";
import { NavRail, type View } from "./ui/NavRail";
import { SettingsView, reconcileIconAtBoot, type Theme } from "./ui/SettingsView";
import { loadRoomPlates } from "./ui/logo/roomPlates";
import { cancelThemeStinger, playThemeStinger, stingerDuration } from "./ui/logo/stingers";
import { REDUCED_MOTION_QUERY } from "./ui/logo/startTransition";
import { TitleScreen } from "./ui/TitleScreen";
import { UpdateToast } from "./ui/UpdateToast";
import { useAppTheme } from "./ui/theme/useAppTheme";
import { MyOfficeView } from "./sandbox/MyOfficeView";

/** The backend refreshes its status every 10 s. */
const STATUS_REFRESH_MS = 10_000;

/** The monitor status, refreshed every 10 s, and a function that reloads it now. */
function useMonitorStatus(): [MonitorStatus | null, () => void] {
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [reloads, setReloads] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      loadMonitorStatus()
        .then((s) => alive && setStatus(s))
        .catch(() => alive && setStatus(null));
    load();
    const timer = setInterval(load, STATUS_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [reloads]);
  return [status, () => setReloads((n) => n + 1)];
}

/**
 * The office map chosen on the My Office page: the Default office, a checked custom layout, or an office saved from
 * My Office (`@office:<name>`, ADR-0017), with the reason when one failed. `key` changes with
 * every load, so a re-saved office of the same name is drawn again (the office scene reads its map once).
 */
function useOfficeLayout(): { map: OfficeMap; name: string; key: string; error: string | null; reload(): void } {
  const [state, setState] = useState<{ map: OfficeMap; name: string; error: string | null; load: number }>({ map: DEFAULT_MAP, name: "default", error: null, load: 0 });
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let alive = true;
    const use = (next: { map: OfficeMap; name: string; error: string | null }) => alive && setState({ ...next, load: loads });
    loadSettings()
      .then(async ({ layout }) => {
        if (layout === "default") return use({ map: DEFAULT_MAP, name: "default", error: null });
        const office = layout.startsWith(OFFICE_LAYOUT_PREFIX) ? layout.slice(OFFICE_LAYOUT_PREFIX.length) : null;
        const fallback = (why: string) => {
          playUi("error");
          use({ map: DEFAULT_MAP, name: "default", error: `${office !== null ? `My office "${office}"` : `Layout "${layout}"`} is not used: ${why}` });
        };
        try {
          // A saved office passes the same check as a layout: its rooms and spots must make a walkable office.
          const r = parseLayout(await (office !== null ? readOffice(office) : readLayout(layout)), DEFAULT_TSJ);
          if ("map" in r) use({ map: r.map, name: layout, error: null });
          else fallback(r.errors.join("; "));
        } catch (e) {
          fallback(String(e));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [loads]);
  return { map: state.map, name: state.name, error: state.error, key: `${state.name}#${state.load}`, reload: () => setLoads((n) => n + 1) };
}

/** A boolean UI preference kept across restarts (panel open or closed). */
function usePanel(key: string, initial: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(() => (localStorage.getItem(key) ?? String(initial)) === "true");
  const toggle = () =>
    setOpen((v) => {
      localStorage.setItem(key, String(!v));
      return !v;
    });
  return [open, toggle];
}

function Office({ active, store, map }: { active: boolean; store: AgentsStore; map: OfficeMap }) {
  const agentsByKey = store((s) => s.agents);
  const selected = store((s) => s.selected);
  const focusSeq = store((s) => s.focusSeq);
  const select = store((s) => s.select);
  const agents = useMemo(() => Object.values(agentsByKey), [agentsByKey]);
  const [fps, setFps] = useState(0);
  return (
    <div className="relative h-full">
      <OfficeView map={map} agents={agents} selectedKey={selected} focusSeq={focusSeq} onSelect={select} onFps={REPLAY ? setFps : undefined} active={active} />
      {REPLAY && (
        <p role="status" className="pointer-events-none absolute top-3 right-12 left-3 w-fit rounded-lg border border-attention bg-attention-panel px-2 py-1 font-medium text-sm text-attention">
          REPLAY · synthetic {REPLAY} script, not live agents · {agents.length} agents · {Math.round(fps)} fps
        </p>
      )}
    </div>
  );
}

function App() {
  const [connectError, setConnectError] = useState<string | null>(null);
  const booted = useRef(false);
  const [view, setView] = useState<View>("office");
  const [agentsOpen, toggleAgents] = usePanel("panel.agents", true);
  const [feedOpen, toggleFeed] = usePanel("panel.feed", true);
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("appearance.theme");
    return saved === "light" || saved === "system" ? saved : "dark";
  });
  // "system" follows Windows' app mode, live
  const [systemLight, setSystemLight] = useState(() => matchMedia("(prefers-color-scheme: light)").matches);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: light)");
    const onChange = () => setSystemLight(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const light = theme === "light" || (theme === "system" && systemLight);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);
  // The picked logo theme paints the whole app's colours (one palette per light/dark mode).
  useAppTheme(light);
  const changeTheme = (next: Theme) => {
    localStorage.setItem("appearance.theme", next);
    setTheme(next);
  };
  const [status, reloadStatus] = useMonitorStatus();
  const layout = useOfficeLayout();
  // hidden to the tray: the office stops drawing (monitoring goes on in the backend)
  // false until known: a window started hidden (autostart's --hidden) must not draw the office unseen
  const [visible, setVisible] = useState(false);
  // false until the first visibility answer, so a hidden start is told apart from "not known yet"
  const [visibilityKnown, setVisibilityKnown] = useState(false);
  const [compact, setCompactState] = useState(false);
  useEffect(() => {
    let heard = false;
    let disposed = false;
    const off = onWindowVisible((v) => {
      if (disposed) return;
      heard = true;
      setVisible(v);
      setVisibilityKnown(true);
    });
    void off.then(async () => {
      if (disposed || heard) return;
      const window = getCurrentWindow();
      const [shown, minimized] = await Promise.all([window.isVisible(), window.isMinimized()]).catch(() => [true, false]);
      if (!disposed && !heard) {
        setVisible(shown && !minimized);
        setVisibilityKnown(true);
      }
    }, () => {
      if (!disposed) {
        setVisible(true);
        setVisibilityKnown(true);
      }
    });
    return () => {
      disposed = true;
      void off.then((f) => f(), () => {});
    };
  }, []);
  // Audio plays only while the window is shown, the page is visible and the app is focused.
  // The DOM focus signal is the reliable one on Windows: the Tauri window reads unfocused while
  // WebView2's own child has focus. A brief pause while dragging the title bar is accepted.
  useEffect(() => {
    let focused = document.hasFocus();
    let open = false;
    const apply = (nextFocused = focused) => {
      focused = nextFocused;
      open = visible && !document.hidden && focused;
      setAudioActive(open);
      useMusic.getState().setSuspended(!open);
    };
    const onFocus = () => apply(true);
    const onBlur = () => apply(false);
    const onVisibility = () => apply(document.hasFocus());
    // A launch whose page reports no focus yet still opens on the first gesture, so the title
    // track starts normally; the title screen keeps its own autoplay retry.
    const onGesture = () => {
      if (!open && document.hasFocus()) apply(true);
    };
    apply();
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
    };
  }, [visible]);
  const titleOpen = useTitleScreen((s) => s.open);
  const setTitleOpen = useTitleScreen((s) => s.setOpen);
  // The START pixel shutter: its theme, and the guards that make one START enough.
  const [startFx, setStartFx] = useState<{ theme: string; id: number } | null>(null);
  const startGuard = useRef(false);
  const startSeq = useRef(0);
  const titleWasOpen = useRef(false);
  const officeMain = useRef<HTMLElement>(null);
  const focusAfterStart = useRef(false);
  // The title screen opens once, when the launch is first known to be visible. A --hidden start is known
  // as hidden first (so it never opens), and a later tray restore must not open it either.
  const launchChecked = useRef(false);
  // Layout effect: the screen is in place before the first paint, so Home never flashes behind it.
  useLayoutEffect(() => {
    if (launchChecked.current || !visibilityKnown) return;
    launchChecked.current = true;
    if (visible && !compact) setTitleOpen(true);
  }, [visibilityKnown, visible, compact, setTitleOpen]);
  // History replay: a second office fed by its own store; the live office stays mounted and paused under it
  const [replay, setReplay] = useState<{ session: SessionSummary; data: ReplayData; id: number } | null>(null);
  const [replayLoading, setReplayLoading] = useState<string | null>(null);
  const [replayError, setReplayError] = useState<string | null>(null);
  const startReplay = (session: SessionSummary) => {
    setReplayError(null);
    setReplayLoading(session.key);
    playUi("loading");
    getReplay(session.key)
      .then((data) => {
        useReplayAgents.setState({ seq: 0, agents: {}, colors: {}, events: [], selected: null });
        // a new id remounts the replay office and its player, so a second replay starts from its own beginning
        setReplay({ session, data, id: Date.now() });
        setView("office");
        playUi("open");
      })
      .catch((err) => {
        setReplayError(String(err));
        playUi("error");
      })
      .finally(() => setReplayLoading(null));
  };
  useEffect(() => {
    const off = onCompact(setCompactState);
    return () => void off.then((f) => f());
  }, []);

  // Apply the saved logo theme's app icon once at boot; Settings also reconciles on its own mount.
  useEffect(() => {
    reconcileIconAtBoot();
  }, []);

  // Decode the room plates once, before the title's START can play.
  useEffect(() => {
    void loadRoomPlates();
  }, []);

  // The player is app-wide: it keeps playing while MyOfficeView mounts and unmounts.
  useEffect(() => {
    useMusic.getState().setRoute(compact ? "office" : view);
  }, [view, compact]);

  // Compact while the title is open: it unmounts without START, so close it and fade its music out.
  // Declared after the route effect: setRoute calls syncVolume, which cancels any fade already running.
  useEffect(() => {
    if (!compact || !titleOpen) return;
    setTitleOpen(false);
    useMusic.getState().stop(200);
  }, [compact, titleOpen, setTitleOpen]);

  useEffect(() => {
    if (!REPLAY) return;
    const start = Date.now();
    let seq = 0;
    const timer = setInterval(() => useAgents.getState().applySnapshot(++seq, replayFrame(REPLAY, Date.now() - start)), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (REPLAY || !visible) return;
    const connection = new AbortController();
    let disconnect: (() => void) | undefined;
    connectBackend(connection.signal)
      .then((off) => {
        if (connection.signal.aborted) off();
        else {
          disconnect = off;
          setConnectError(null);
          if (!booted.current) {
            booted.current = true;
            playUi("boot");
          }
        }
      })
      .catch((err) => {
        if (connection.signal.aborted) return;
        setConnectError(String(err));
        playUi("error");
      });
    return () => {
      connection.abort();
      disconnect?.();
    };
  }, [visible]);

  // Ask about a new version once, when the window is first shown in this run. A --hidden start asks on
  // its first restore; the synthetic replay build never reaches the backend.
  const updateChecked = useRef(false);
  useEffect(() => {
    if (REPLAY || !visible || updateChecked.current) return;
    updateChecked.current = true;
    void useUpdates.getState().check({ silent: true });
  }, [visible]);

  // Compact (set by the backend, also from the tray menu): only the office, in a small always-on-top window.
  const officeShown = compact || view === "office";
  // The title screen is a launch screen, not a compact one: compact turns it off.
  const titleShown = titleOpen && !compact;
  // The app stays inert while the title is up and until the shutter has fully revealed it, so
  // Tab cannot reach controls under the overlay during the reveal.
  const appInert = titleShown || startFx !== null;

  // A fresh title-screen session may START once; the guard stays set through the shutter.
  useLayoutEffect(() => {
    if (titleOpen && !titleWasOpen.current) startGuard.current = false;
    titleWasOpen.current = titleOpen;
  }, [titleOpen]);

  // The app is inert until the shutter finishes; then focus the office that is actually usable.
  // During a replay the live office is inert, so pick the replay office's own group instead.
  useEffect(() => {
    if (titleShown || startFx !== null || !focusAfterStart.current) return;
    focusAfterStart.current = false;
    const groups = officeMain.current?.querySelectorAll<HTMLElement>('[aria-label^="Office (keys"]');
    const target = groups ? [...groups].find((el) => !el.closest("[inert]")) : undefined;
    target?.focus({ preventScroll: true });
  }, [titleShown, startFx]);

  const startTitle = (logoTheme: string) => {
    if (startGuard.current) return;
    startGuard.current = true;
    focusAfterStart.current = true;
    const music = useMusic.getState();
    setView("office");
    music.setRoute("office");          // synchronous, before any sound: the route effect runs after the next render
    if (music.autoplay) music.playRandom();
    else music.stop(200);
    if (matchMedia(REDUCED_MOTION_QUERY).matches) {
      setTitleOpen(false);             // reduced motion: no shutter, exactly the old instant close
      return;
    }
    startSeq.current += 1;
    setStartFx({ theme: logoTheme, id: startSeq.current });
  };

  // The START stinger: its cut unmounts the title and its end clears startFx. A safety timeout, a hide
  // or reduced motion finishes it, so a throttled RAF can never leave a covered screen.
  useEffect(() => {
    if (!startFx) return;
    let live = true;
    let finished = false;
    const finish = () => {
      if (!live || finished) return;
      finished = true;
      setTitleOpen(false);
      setStartFx(null);
    };
    const reduced = matchMedia(REDUCED_MOTION_QUERY);
    if (reduced.matches || document.hidden) {
      finish();
      return;
    }
    const theme = startFx.theme;
    const timer = window.setTimeout(() => {
      cancelThemeStinger("screen");
      finish();
    }, stingerDuration(theme) + 90 + 1500); // duration + hold + 1500 ms, so a cold 16 MB sprite decode is not cut short
    const onHide = () => {
      cancelThemeStinger("screen");
      finish();
    };
    const onVisibility = () => {
      if (document.hidden) onHide();
    };
    const onReduced = () => {
      if (reduced.matches) onHide();
    };
    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", onReduced);
    const offVisible = onWindowVisible((visible) => {
      if (!visible) onHide();
    }).catch(() => () => {});
    void playThemeStinger("screen", theme, () => setTitleOpen(false)).then(finish, finish);
    return () => {
      live = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", onReduced);
      void offVisible.then((off) => off(), () => {});
      cancelThemeStinger("screen");
    };
  }, [startFx, setTitleOpen]);

  return (
    <ShownStore.Provider value={replay ? useReplayAgents : useAgents}>
      <TooltipProvider delay={300}>
        <div
          className={`grid h-screen ${compact ? "grid-cols-1" : "grid-cols-[auto_minmax(0,1fr)]"} bg-background text-foreground`}
          inert={appInert}
          aria-hidden={appInert ? true : undefined}
        >
          {!compact && <NavRail connectError={connectError} status={status} view={view} onView={setView} agentsOpen={agentsOpen} onToggleAgents={toggleAgents} />}
          <div className={`grid min-h-0 min-w-0 ${compact ? "" : "grid-rows-[1fr_auto]"}`}>
            <div className="relative grid min-h-0 min-w-0">
              {/* The office stays mounted behind Integrations and in compact mode: switching back must not reload textures or replay every entrance. */}
              <div className={officeShown ? "flex min-h-0 min-w-0" : "hidden"}>
                <main ref={officeMain} className="relative min-h-0 min-w-0 flex-1" aria-label="Office">
                  <div className="h-full" inert={replay !== null} aria-hidden={replay ? true : undefined}>
                    <Office key={layout.key} map={layout.map} active={officeShown && visible && !replay} store={useAgents} />
                  </div>
                  {replay && (
                    <div key={replay.id} className="absolute inset-0">
                      <Office key={layout.key} map={layout.map} active={officeShown && visible} store={useReplayAgents} />
                      <ReplayBar title={replay.session.title ?? replay.session.sessionId} frames={replay.data.frames} truncated={replay.data.truncated} onStop={() => setReplay(null)} />
                    </div>
                  )}
                  <IconButton
                    type="button"
                    onClick={() => void setCompact(!compact)}
                    tooltip={compact ? "Exit compact window" : "Compact window (always on top)"}
                    side="bottom"
                    aria-label={compact ? "Exit compact window" : "Compact window"}
                    className="absolute top-3 right-3 size-8 bg-surface-raised shadow-md shadow-black/20 dark:bg-surface-raised"
                  >
                    {compact ? <ExpandIcon className="size-4" /> : <CompactIcon className="size-4" />}
                  </IconButton>
                </main>
                {!compact && <AgentDetails />}
              </div>
              {!compact && view === "integrations" && <Integrations status={status} onHooksChanged={reloadStatus} />}
              {!compact && view === "settings" && <SettingsView theme={theme} onThemeChange={changeTheme} />}
              {!compact && view === "history" && <HistoryView onReplay={startReplay} busyKey={replayLoading} replayError={replayError} />}
              {!compact && view === "myoffice" && <MyOfficeView liveLayout={layout.name} layoutError={layout.error} onLayoutChange={layout.reload} />}
              {!compact && <UpdateToast />}
            </div>
            {!compact && <ActivityFeed open={feedOpen} onToggle={toggleFeed} />}
          </div>
        </div>
        {titleShown && (
          <div inert={startFx !== null}>
            <TitleScreen onStart={startTitle} />
          </div>
        )}
      </TooltipProvider>
    </ShownStore.Provider>
  );
}

export default App;
