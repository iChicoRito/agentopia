import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { ReplayFrame } from "../history/player";
import { FEED_LIMIT, useAgents, type AgentsChanged } from "../store/agents";
import { playUi } from "../sound/ui";
import type { AgentEvent, AgentView, Harness } from "../types/agent";

/** One notification sound per kind per 10 s: a busy stream must not become noise. */
const NOTIFY_GAP_MS = 10_000;

/** How sure the installation evidence is. Mirror of install.rs InstallStatus. */
export type InstallStatus = "detected" | "files_found_only" | "not_detected";

/** What one piece of detection evidence is. Mirror of install.rs EvidenceKind. */
export type EvidenceKind = "program" | "config" | "data" | "package" | "appx";

/** One path or package registration that detection found. */
export interface Evidence {
  path: string;
  kind: EvidenceKind;
}

/** The operating system a command or download is for. macOS entries are reference only. */
export type InstallOs = "windows" | "macos";

/** The shell a command is written for, so the screen can say where to paste it. */
export type InstallShell = "powershell" | "cmd" | "terminal";

/** One vendor command, shown to copy. Agentopia never runs it. */
export interface InstallCommand {
  os: InstallOs;
  shell: InstallShell;
  /** The literal vendor text, kept character for character. */
  command: string;
  /** What to install first, when the vendor states it (e.g. "Node.js 22+"). */
  needs: string | null;
  /** The vendor page the text was verified against; shown as text, never opened. */
  sourceUrl: string;
}

/** Mirror of src-tauri/src/integrations.rs Integration. */
export interface Integration {
  harness: Harness;
  /** The row's product kind: every named harness is a CLI. Null for Other tools. */
  kind: ProductKind | null;
  /** Installation evidence: detected, files found only, or not detected. Null for Other tools. */
  status: InstallStatus | null;
  evidence: Evidence[];
  /** Every location the program lookup checked. Empty for Other tools. */
  lookedIn: string[];
  /** The executable and alias names the harness is invoked as. Empty for Other tools. */
  programs: string[];
  /** Vendor commands shown to copy. Empty for Other tools. */
  commands: InstallCommand[];
  /** The vendor page for installing or finding the harness. */
  guideUrl: string | null;
  /** A short verified explanation, when the entry needs one. */
  note: string | null;
  /** Program and config folders found; empty when the harness is not installed. */
  found: string[];
  /** The CLI's program path when it was found; null when it is not installed. */
  program: string | null;
  monitoring: "passive" | "not_supported";
  /** Harness processes running now. */
  running: number;
  /** Newest stored event from this harness. */
  lastEventMs: number | null;
  /** Our hook entries; only for a harness that gets hooks (Codex) and is installed. */
  hooks: HookInfo | null;
  /** False when the user turned this harness off. */
  enabled: boolean;
}

export type HookState = "not_installed" | "installed" | "partial" | "unreadable";

/** Mirror of src-tauri/src/integrations/installer.rs HookInfo. */
export interface HookInfo {
  file: string;
  state: HookState;
  /** Events that have no entry of ours. */
  missing: string[];
  relayPresent: boolean;
  /** Newest hook message since the app started. */
  lastHookMs: number | null;
}

export type HookAction = "install" | "remove";

/** Mirror of installer.rs HookPreview: the exact change, before anything is written. */
export interface HookPreview {
  file: string;
  /** Unified diff, 3 lines of context. */
  diff: string;
  /** Passed back to applyHooks; the backend refuses if the file changed since. */
  token: string;
  changes: boolean;
}

export type ProductKind = "cli" | "desktop" | "tui";

/** One official desktop download, or a macOS reference destination. */
export interface DownloadEntry {
  os: InstallOs;
  url: string;
  /** A visible platform requirement, e.g. "Windows 11 22H2+" or "Apple Silicon". */
  requirements: string | null;
}

/** Mirror of src-tauri/src/integrations/catalog.rs ProductStatus. The screen reads `status`, not the legacy `installed` boolean the Rust row still serializes. */
export interface ProductStatus {
  /** One of the stable catalog IDs. */
  id: string;
  name: string;
  kind: ProductKind;
  status: InstallStatus;
  evidence: Evidence[];
  /** Every location and package registration the lookup checked. */
  lookedIn: string[];
  /** The executable and alias names the product is invoked as. */
  programs: string[];
  commands: InstallCommand[];
  /** Official downloads for the platforms whose requirements this computer meets. */
  downloads: DownloadEntry[];
  guideUrl: string | null;
  note: string | null;
  found: string[];
  program: string | null;
  /** Top-level processes now. Presence only, never an agent count. */
  running: number;
  /** The existing card that owns agent evidence for this product, when there is one. */
  harness: Harness | null;
}

/** Mirror of src-tauri/src/monitor/runtime.rs MonitorStatus. */
export interface MonitorStatus {
  configDirs: string[];
  watchedRoots: string[];
  liveProcesses: number;
  integrations: Integration[];
  /** Desktop apps and extra CLIs: installation and process presence only. */
  products: ProductStatus[];
  errors: string[];
  startedAtMs: number;
}

export const loadSnapshot = () => invoke<{ seq: number; agents: AgentView[]; identities: { key: string; name: string; color: number }[] }>("get_snapshot");
export const loadRecentEvents = (limit: number) => invoke<AgentEvent[]>("get_recent_events", { limit });
export const loadMonitorStatus = () => invoke<MonitorStatus>("get_monitor_status");
export const previewHooks = (harness: Harness, action: HookAction) => invoke<HookPreview>("preview_hooks", { harness, action });
export const applyHooks = (harness: Harness, action: HookAction, token: string) =>
  invoke<void>("apply_hooks", { harness, action, token });

/** Subscribes first, then loads the snapshot; changes that arrive in between are applied after it. */
/** Saves the program names watched for presence-only agents; returns the names kept. */
export const setGenericSignatures = (text: string) => invoke<string[]>("set_generic_signatures", { text });

/** Turns following one harness on or off (saved; off ends its live agents). */
export const setIntegrationEnabled = (harness: Harness, enabled: boolean) => invoke<void>("set_integration_enabled", { harness, enabled });

/** Opens one catalog product's official download page in the system browser. Windows when no platform is given. */
export const openProductDownload = (product: string, platform: InstallOs | null = null) =>
  invoke<void>("open_product_download", { product, platform });

/** Mirror of src-tauri/src/commands.rs SessionSummary: one session for the History screen. */
export interface SessionSummary {
  key: string;
  harness: Harness;
  sessionId: string;
  /** The lead agent's codename, if it is still stored. */
  name: string | null;
  /** The harness's own name for the session (chat title). */
  title: string | null;
  workspace: string | null;
  model: string | null;
  startedAtMs: number;
  lastEventAtMs: number;
  endedAtMs: number | null;
  /** An agent of the session is live now. */
  live: boolean;
  events: number;
  agents: number;
}

/** Mirror of commands.rs ReplayData: the first 10,000 events of a session, replayed. */
export interface ReplayData {
  frames: ReplayFrame[];
  /** The session has more events than the replay covers. */
  truncated: boolean;
}

/** Sessions newest first (at most 300), optionally of one workspace. */
export const listSessions = (workspace: string | null) => invoke<SessionSummary[]>("list_sessions", { workspace });
export const getReplay = (sessionKey: string) => invoke<ReplayData>("get_replay", { sessionKey });

/** Mirror of src-tauri/src/settings.rs AppSettings. */
export interface AppSettings {
  /** Start with Windows, in the tray (Windows' own registration; off by default). */
  autostart: boolean;
  /** Events older than this many days are removed: 7, 30 or 90 (default 30). */
  retentionDays: number;
  /** Desktop notifications while the window is in the background (all on by default). */
  notifyPermission: boolean;
  notifyError: boolean;
  notifyCompleted: boolean;
  /**
   * "default" (the Default office), the name of a layout in the layouts folder, or `@office:<name>` for an office
   * saved from My Office (ADR-0017).
   */
  layout: string;
}

/** The layout setting of an office saved from My Office: this prefix, then its name (settings.rs `OFFICE_PREFIX`). */
export const OFFICE_LAYOUT_PREFIX = "@office:";

/** Custom office layouts: names of the `.tmj` files in the layouts folder. */
export const listLayouts = () => invoke<string[]>("list_layouts");
export const readLayout = (name: string) => invoke<string>("read_layout", { name });
/** Creates the folder with a starter copy of the Default map and its tileset, then opens it in Explorer. */
export const openLayoutsFolder = () => invoke<void>("open_layouts_folder");

/** The user's saved offices: names of the `.tmj` files in the offices folder. */
export const listOffices = () => invoke<string[]>("list_offices");
/** One saved office's text; the caller parses it with `fromTmj`. */
export const readOffice = (name: string) => invoke<string>("read_office", { name });
/** Saves one office under `name` (overwrites a file of that name) and returns the name. */
export const saveOffice = (name: string, text: string) => invoke<string>("save_office", { name, text });
/** Deletes one saved office's file. */
export const deleteOffice = (name: string) => invoke<void>("delete_office", { name });
/** Renames one saved office's file; fails when another office has the new name (case ignored, as Windows does). */
export const renameOffice = (from: string, to: string) => invoke<void>("rename_office", { from, to });

export const loadSettings = () => invoke<AppSettings>("get_settings");
/** Saves every setting at once; returns what is now in effect. */
export const saveSettings = (settings: AppSettings) => invoke<AppSettings>("save_settings", { settings });

/** Sets the running app's window and tray icon from PNG bytes; null restores the default. Kept for the next start. */
export const setAppIcon = (png: Uint8Array | null) => invoke<void>("set_app_icon", { png: png ? Array.from(png) : null });

/** The backend hid the window to the tray (false) or showed it again (true). */
export const onWindowVisible = (cb: (visible: boolean) => void) => listen<{ visible: boolean }>("app://visible", (e) => cb(e.payload.visible));

/** Compact: a small always-on-top window with only the office. The tray menu can switch it too. */
export const setCompact = (compact: boolean) => invoke<void>("set_compact", { compact });
export const onCompact = (cb: (compact: boolean) => void) => listen<{ compact: boolean }>("app://compact", (e) => cb(e.payload.compact));

/** Mirror of the backend's update check result. */
export interface UpdateCheck {
  currentVersion: string;
  /** The newest version in the release feed; null when the check found none. */
  latestVersion: string | null;
  available: boolean;
  /** The installer's size in bytes; null until the feed states it. */
  installerSize: number | null;
}

/** Payload of `update://progress` while the installer downloads. */
export interface UpdateProgress {
  downloaded: number;
  /** Bytes expected in all; null when the server sends no length. */
  total: number | null;
}

/** Asks the release feed for the newest version. Rejects with a message on network failure. */
export const checkForUpdate = () => invoke<UpdateCheck>("check_for_update");
/** Downloads the update installer; progress arrives on `update://progress`. */
export const downloadUpdate = () => invoke<void>("download_update");
/** Runs the downloaded installer; the app exits about a second later. */
export const applyUpdate = () => invoke<void>("apply_update");
export const onUpdateProgress = (handler: (progress: UpdateProgress) => void) =>
  listen<UpdateProgress>("update://progress", (event) => handler(event.payload));

export async function connectBackend(signal: AbortSignal): Promise<UnlistenFn> {
  let ready = false;
  const early: AgentsChanged[] = [];
  const offAgents = await listen<AgentsChanged>("agents://changed", (e) => {
    if (signal.aborted) return;
    if (ready) useAgents.getState().applyDelta(e.payload);
    else early.push(e.payload);
  });
  const offEvents = await listen<{ events: AgentEvent[] }>("events://appended", (e) => {
    if (signal.aborted) return;
    useAgents.getState().appendEvents(e.payload.events);
    for (const event of e.payload.events) {
      if (event.kind === "permission_requested") playUi("notify", NOTIFY_GAP_MS);
      else if (event.kind === "turn_completed" && event.parentAgentId === null) playUi("success", NOTIFY_GAP_MS);
    }
  }).catch((error) => {
    offAgents();
    throw error;
  });
  const disconnect = () => {
    offAgents();
    offEvents();
  };
  try {
    if (signal.aborted) return disconnect;
    const [snapshot, history] = await Promise.all([loadSnapshot(), loadRecentEvents(FEED_LIMIT)]);
    if (signal.aborted) return disconnect;
    const store = useAgents.getState();
    store.applySnapshot(snapshot.seq, snapshot.agents);
    store.remember(snapshot.identities ?? []);
    store.appendEvents(history);
    ready = true;
    early.forEach((delta) => store.applyDelta(delta));
  } catch (err) {
    disconnect();
    throw err;
  }
  return disconnect;
}
