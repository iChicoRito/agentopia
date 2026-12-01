import { Alert } from "../components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Button } from "../components/ui/button";
import { cn } from "cn";
import { useEffect, useMemo, useState } from "react";
import { listSessions, type SessionSummary } from "../ipc/backend";
import { playUi } from "../sound/ui";
import { ChevronLeftIcon, ChevronRightIcon, EmptyIcon, FolderIcon, PlayIcon } from "../ui/icons";
import { PageHeader, StatusDot } from "../ui/Page";
import { PAGE_SIZE, historyRows, pageOf, workspaceOptions, type HistoryRow } from "./historyRows";

const STATUS_LOOK: Record<HistoryRow["status"], { badge: string; dot: string }> = {
  live: { badge: "border-positive/30 bg-positive/10 text-positive", dot: "bg-positive" },
  ended: { badge: "border-border bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
  "end time unknown": { badge: "border-dashed border-border text-muted-foreground", dot: "bg-muted-foreground/50" },
};

const HEAD = "h-9 px-3 text-xs font-medium text-muted-foreground";

/** The filter's "All folders" choice; the select shows an empty-string item as blank, so it gets a value no path can have. */
const ALL = "\0all";

/** Past and live sessions, newest first, with a workspace filter and a replay per row. */
export function HistoryView({ onReplay, busyKey, replayError }: { onReplay(s: SessionSummary): void; busyKey: string | null; replayError: string | null }) {
  const [workspace, setWorkspace] = useState("");
  const [page, setPage] = useState(0);
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [all, setAll] = useState<SessionSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  // "All folders" is the same call as the empty filter, so one list fills both the table and the folder choices.
  useEffect(() => {
    let alive = true;
    setSessions(null);
    setPage(0);
    listSessions(workspace || null).then(
      (list) => {
        if (!alive) return;
        setSessions(list);
        if (!workspace) setAll(list);
      },
      (e) => {
        if (!alive) return;
        setError(String(e));
        playUi("error");
      },
    );
    return () => {
      alive = false;
    };
  }, [workspace]);
  const rows = useMemo(() => historyRows(sessions ?? [], Date.now()), [sessions]);
  const byKey = useMemo(() => new Map((sessions ?? []).map((s) => [s.key, s])), [sessions]);
  const live = rows.filter((r) => r.status === "live").length;
  const shown = pageOf(rows, page);
  const first = shown.page * PAGE_SIZE;

  return (
    <main className="min-h-0 min-w-0 overflow-y-auto px-6 py-5" aria-label="History">
      <div>
        <PageHeader
          title="History"
          description={sessions ? `${rows.length} ${rows.length === 1 ? "session" : "sessions"}${live ? ` · ${live} live` : ""}` : "Past and live sessions, newest first."}
        >
          <label htmlFor="history-workspace" className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <FolderIcon aria-hidden className="size-4" />
            Project folder
          </label>
          <Select
            value={workspace || ALL}
            items={[{ value: ALL, label: "All folders" }, ...workspaceOptions(all).map((w) => ({ value: w, label: w }))]}
            onValueChange={(w) => setWorkspace(!w || w === ALL ? "" : w)}
          >
            <SelectTrigger id="history-workspace" title={workspace || undefined} className="w-64 max-w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value={ALL}>All folders</SelectItem>
              {workspaceOptions(all).map((w) => (
                <SelectItem key={w} value={w}>
                  {w}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PageHeader>
        {(replayError || error) && (
          <Alert variant="destructive" className="mb-3 text-sm wrap-anywhere">
            {replayError ? `Could not start replay. ${replayError}` : error}
          </Alert>
        )}
        {!sessions ? (
          !error && <Alert role="status" className="text-sm text-muted-foreground wrap-anywhere">Loading sessions…</Alert>
        ) : rows.length === 0 ? (
          <div role="status" className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
            <EmptyIcon aria-hidden className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No sessions recorded yet</p>
            <p className="text-sm text-muted-foreground">Sessions show here once a followed app has run.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table className="w-full min-w-[46rem] text-left text-sm">
              <TableHeader className="bg-muted/50">
                <TableRow className="hover:bg-transparent">
                  <TableHead className={cn(HEAD, "w-[24%] pl-4")}>Session</TableHead>
                  <TableHead className={HEAD}>App</TableHead>
                  <TableHead className={cn(HEAD, "w-[24%]")}>Project folder</TableHead>
                  <TableHead className={HEAD}>Started</TableHead>
                  <TableHead className={HEAD}>Duration</TableHead>
                  <TableHead className={HEAD}>Status</TableHead>
                  <TableHead className={cn(HEAD, "text-right")}>Events</TableHead>
                  <TableHead className={cn(HEAD, "pr-4")}>
                    <span className="sr-only">Replay</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.rows.map((r) => {
                  const path = byKey.get(r.key)?.workspace ?? null;
                  const look = STATUS_LOOK[r.status];
                  return (
                    <TableRow key={r.key} className="focus-within:bg-muted/60">
                      <TableCell className="max-w-64 py-2.5 pl-4 whitespace-normal">
                        <span className="block font-medium wrap-anywhere text-foreground">{r.title}</span>
                        {r.task && <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground" title={r.task}>{r.task}</span>}
                      </TableCell>
                      <TableCell className="px-3">
                        <span className="inline-flex rounded-md border px-1.5 text-xs leading-5 text-foreground">{r.harness}</span>
                      </TableCell>
                      <TableCell className="max-w-56 px-3 whitespace-normal">
                        {path ? (
                          <span className="block min-w-0" title={path}>
                            <span className="block truncate text-foreground">{r.workspace || path}</span>
                            <span className="block truncate font-mono text-[11px] text-muted-foreground">{path}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unknown</span>
                        )}
                      </TableCell>
                      <TableCell className="px-3 tabular-nums">
                        <span className="block text-foreground">{r.startedDate}</span>
                        <span className="block text-xs text-muted-foreground">{r.startedTime}</span>
                      </TableCell>
                      <TableCell className="px-3 text-foreground tabular-nums">{r.duration}</TableCell>
                      <TableCell className="px-3">
                        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 text-xs leading-5 font-medium", look.badge)}>
                          <StatusDot className={look.dot} pulse={r.status === "live"} />
                          {r.status}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 text-right text-foreground tabular-nums">{r.events.toLocaleString()}</TableCell>
                      <TableCell className="pr-4 pl-3 text-right">
                        <Button variant="outline" size="sm"
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => {
                            const s = byKey.get(r.key);
                            if (s) onReplay(s);
                          }}
                          aria-label={`Replay ${r.title}`}
                        >
                          <PlayIcon aria-hidden />
                          {busyKey === r.key ? "Loading…" : "Replay"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/30 px-4 py-2.5 text-sm">
              <span className="text-muted-foreground tabular-nums">
                Showing {first + 1}–{first + shown.rows.length} of {rows.length}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" type="button" disabled={shown.page === 0} onClick={() => setPage(shown.page - 1)}>
                  <ChevronLeftIcon aria-hidden />
                  Previous
                </Button>
                <span className="px-1 text-muted-foreground tabular-nums" aria-live="polite">
                  Page {shown.page + 1} of {shown.pages}
                </span>
                <Button variant="outline" size="sm" type="button" disabled={shown.page >= shown.pages - 1} onClick={() => setPage(shown.page + 1)}>
                  Next
                  <ChevronRightIcon aria-hidden />
                </Button>
              </div>
            </nav>
          </div>
        )}
      </div>
    </main>
  );
}
