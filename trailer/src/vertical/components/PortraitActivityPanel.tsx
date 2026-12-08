// The portrait Activity feed for vertical scene 03b: the app's Activity concept panel as a 540x330
// bottom sheet with five rows. Rows come from the same AgentScripts the office sim walks, so a row
// lands on the frame its agent changes work. Newest on top: a new row pops in and the older ones
// slide down, exactly like scenes/03b/ActivityPanel.tsx. The sheet slides up from below the canvas
// over the same 8 frames after beat 17.2; all copy comes from the app.
import {stateTone} from "../../../../src/ui/labels.ts";
import {agentColor} from "../../../../src/ui/palette.ts";
import type {AgentScript} from "../../office/sim.ts";
import {activityRows} from "../../scenes/gui/agentRows.ts";
import {
  chipWidth, EvidenceChip, GUI, Icon, Panel, PopIn, stateIcon, Text, textWidth, toneInk,
} from "../../scenes/gui/Gui.tsx";
import {SAFE, VERTICAL_H} from "../design.ts";

const PANEL_W = 540;
const PANEL_H = 330;
const PANEL_Y = 460;
const ROWS = 5;
const ROW_H = 50;
const ROW_TOP = 42;
const SLIDE = 8;
const SHIFT = 5;
const ROW_X = SAFE.left;
const ROW_W = SAFE.right - SAFE.left;
const EVIDENCE_W = chipWidth("Observed", true);
/** The clock the feed starts from (14:32:05), in seconds; it runs with the scene. */
const CLOCK = 14 * 3600 + 32 * 60 + 5;

const clock = (frame: number) => {
  const total = CLOCK + Math.floor(frame / 30);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

export function PortraitActivityPanel({scripts, frame, enterAt, folder, nameOffset}: {
  scripts: readonly AgentScript[];
  /** The shot's frame (the sim's frame). */
  frame: number;
  /** The shot frame the sheet starts to slide up, on beat 17.2. */
  enterAt: number;
  folder: string;
  nameOffset: number;
}) {
  if (frame < enterAt) return null;
  const all = activityRows(scripts, frame, folder, nameOffset);
  // One extra row stays mounted so the oldest visible row can slide out under the sheet's edge.
  const rows = all.slice(0, ROWS + 1);
  const slide = Math.min(1, (frame - enterAt) / SLIDE);
  const y = Math.round(VERTICAL_H - (VERTICAL_H - PANEL_Y) * (1 - (1 - slide) ** 3));
  // Rows from before the scene are the feed's history: they show with the sheet. Live rows push the rest down.
  const shownAt = (at: number) => Math.max(at, enterAt + SLIDE);
  const newest = rows[0] ? shownAt(rows[0].at) : -Infinity;
  const push = Math.min(1, (frame - newest) / SHIFT);
  const offset = Math.round(ROW_H * (1 - (1 - (1 - push) ** 3)));
  const count = String(all.length);

  return (
    <Panel x={0} y={y} width={PANEL_W} height={PANEL_H}>
      <Text text="Activity" x={ROW_X} y={10} scale={2} />
      <div style={{
        position: "absolute", left: ROW_X + textWidth("Activity", 2) + 12, top: 12,
        width: textWidth(count, 2) + 16, height: 21, background: "#1f2536", borderRadius: 10,
      }}>
        <Text text={count} x={8} y={2} scale={2} color={GUI.muted} />
      </div>

      <div style={{position: "absolute", left: 0, top: ROW_TOP, width: PANEL_W, height: ROWS * ROW_H, overflow: "hidden"}}>
        {rows.map((row, index) => {
          const top = index * ROW_H - (index === 0 ? 0 : offset);
          const ink = toneInk(stateTone(row.state));
          return (
            <PopIn key={`${row.key}-${row.at}-${row.label}`} frame={frame} at={index === 0 ? shownAt(row.at) : -1}
              x={ROW_X} y={top} width={ROW_W} height={ROW_H - 2}>
              <div style={{position: "absolute", inset: 0, background: GUI.row, borderRadius: 4}} />
              <Text text={clock(row.at)} x={8} y={3} scale={2} color={GUI.faint} />
              <div style={{
                position: "absolute", left: 110, top: 10, width: 6, height: 6,
                borderRadius: 3, background: agentColor(row.color),
              }} />
              <Text text={row.name} x={124} y={3} scale={2} />
              <EvidenceChip x={ROW_W - 10 - EVIDENCE_W} y={5} inferred={row.inferred} />
              <Icon name={stateIcon(row.state)} color={ink} x={8} y={20} />
              <Text text={row.label} x={22} y={18} scale={2} color={ink} />
              {row.detail && <Text text={row.detail} x={8} y={37} color={GUI.muted} />}
            </PopIn>
          );
        })}
      </div>

      <div style={{position: "absolute", left: ROW_X, top: PANEL_H - 34, width: ROW_W, height: 1, background: GUI.line}} />
      <div style={{
        position: "absolute", left: ROW_X + 2, top: PANEL_H - 22, width: 6, height: 6,
        borderRadius: 3, background: GUI.green,
      }} />
      <Text text="Watching" x={ROW_X + 14} y={PANEL_H - 28} scale={2} />
      <Text text={folder} x={SAFE.right - textWidth(folder, 2)} y={PANEL_H - 28} scale={2} color={GUI.muted} />
    </Panel>
  );
}
