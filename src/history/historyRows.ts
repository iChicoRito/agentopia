import type { SessionSummary } from "../ipc/backend";
import { folderName } from "../ui/labels";
import { HARNESS_LABELS } from "../ui/palette";

export interface HistoryRow {
  key: string;
  /** The lead agent's codename (else the title, folder or id, for sessions from before codenames). */
  title: string;
  /** The harness's own name, shown muted next to the codename. */
  task: string | null;
  harness: string;
  /** The workspace's last folder name. */
  workspace: string;
  /** Start day, then start time, shown on two lines. */
  startedDate: string;
  startedTime: string;
  duration: string;
  status: "live" | "ended" | "end time unknown";
  events: number;
  agents: number;
}

export function formatDuration(ms: number): string {
  if (ms < 60_000) return "under 1 min";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** One row per session: its lead agent's codename (else title, folder or id), how long it ran (to its end, now if live, else its last event) and whether it ended. */
export function historyRows(sessions: SessionSummary[], nowMs: number): HistoryRow[] {
  return sessions.map((s) => {
    const end = s.endedAtMs ?? (s.live ? nowMs : s.lastEventAtMs);
    return {
      key: s.key,
      title: s.name ?? s.title ?? (folderName(s.workspace) || s.sessionId),
      task: s.name ? s.title : null,
      harness: HARNESS_LABELS[s.harness] ?? s.harness,
      workspace: folderName(s.workspace),
      startedDate: new Date(s.startedAtMs).toLocaleDateString([], { dateStyle: "medium" }),
      startedTime: new Date(s.startedAtMs).toLocaleTimeString([], { timeStyle: "short" }),
      duration: formatDuration(end - s.startedAtMs),
      status: s.live ? "live" : s.endedAtMs !== null ? "ended" : "end time unknown",
      events: s.events,
      agents: s.agents,
    };
  });
}

/** The workspaces the sessions ran in, for the filter. */
export function workspaceOptions(sessions: SessionSummary[]): string[] {
  return [...new Set(sessions.flatMap((s) => (s.workspace ? [s.workspace] : [])))].sort();
}

/** Rows per History page. */
export const PAGE_SIZE = 30;

/** One page of rows (0-based page, clamped into range) and the page count (at least 1). */
export function pageOf<T>(rows: T[], page: number, size = PAGE_SIZE): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(0, page), pages - 1);
  return { rows: rows.slice(p * size, p * size + size), page: p, pages };
}
