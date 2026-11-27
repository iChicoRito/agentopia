import { describe, expect, test } from "vitest";
import type { SessionSummary } from "../ipc/backend";
import { historyRows, pageOf, workspaceOptions } from "./historyRows";

const MIN = 60_000;
const session = (key: string, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  key,
  harness: "claude_code",
  sessionId: key,
  name: null,
  title: null,
  workspace: null,
  model: null,
  startedAtMs: 0,
  lastEventAtMs: 0,
  endedAtMs: null,
  live: false,
  events: 1,
  agents: 1,
  ...extra,
});

describe("history rows", () => {
  test("history rows show live, ended and unknown ends", () => {
    const rows = historyRows(
      [
        session("a", { live: true, title: "Fix login", workspace: "D:\\Work\\shop" }),
        session("b", { endedAtMs: 5 * MIN, workspace: "C:/x/api" }),
        session("c", { lastEventAtMs: 3 * MIN }),
      ],
      10 * MIN,
    );
    expect(rows.map((r) => [r.title, r.status, r.workspace])).toEqual([
      ["Fix login", "live", "shop"],
      ["api", "ended", "api"],
      ["c", "end time unknown", ""],
    ]);
    expect(rows[0].harness).toBe("Claude Code");
  });

  test("a session is named by its lead agent's codename; the harness's title is the muted task", () => {
    const [r] = historyRows([session("a", { name: "Lyra", title: "Fix login", workspace: "D:/w/shop" })], 0);
    expect([r.title, r.task]).toEqual(["Lyra", "Fix login"]);
    const [old] = historyRows([session("b", { title: "Fix login" })], 0);
    expect([old.title, old.task]).toEqual(["Fix login", null]);
  });

  test("duration uses the end, else the last event", () => {
    const [ended, open] = historyRows(
      [session("a", { startedAtMs: 0, endedAtMs: 90 * MIN, lastEventAtMs: 95 * MIN }), session("b", { startedAtMs: 0, lastEventAtMs: 12 * MIN })],
      200 * MIN,
    );
    expect(ended.duration).toBe("1 h 30 min");
    expect(open.duration).toBe("12 min");
  });

  test("the start splits into a day and a time of day", () => {
    const at = new Date(2026, 10, 26, 21, 36).getTime();
    const [r] = historyRows([session("a", { startedAtMs: at })], at);
    expect(r.startedDate).toBe(new Date(at).toLocaleDateString([], { dateStyle: "medium" }));
    expect(r.startedTime).toBe(new Date(at).toLocaleTimeString([], { timeStyle: "short" }));
    expect(r.startedDate).not.toContain(r.startedTime);
  });

  test("pages hold 30 rows and a page out of range is clamped", () => {
    const rows = Array.from({ length: 65 }, (_, i) => i);
    expect(pageOf(rows, 0)).toMatchObject({ page: 0, pages: 3 });
    expect(pageOf(rows, 0).rows).toHaveLength(30);
    expect(pageOf(rows, 2).rows).toEqual([60, 61, 62, 63, 64]);
    expect(pageOf(rows, 9).page).toBe(2);
    expect(pageOf([], 3)).toEqual({ rows: [], page: 0, pages: 1 });
  });

  test("workspace options are distinct and sorted", () => {
    expect(workspaceOptions([session("a", { workspace: "D:/b" }), session("b", { workspace: "D:/a" }), session("c", { workspace: "D:/b" }), session("d")])).toEqual(["D:/a", "D:/b"]);
  });
});
