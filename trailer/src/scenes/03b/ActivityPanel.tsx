// Scene 03b's activity monitoring (prompt-24): the app's Activity feed as a pixel-art concept GUI. Rows come from
// the same AgentScripts the office sim walks (activityRows), so each one lands on the frame its agent changes work.
// Newest on top: a new row pops in and the older ones slide down.
import {stateTone} from "../../../../src/ui/labels";
import {agentColor} from "../../../../src/ui/palette";
import type {AgentScript} from "../../office/sim.ts";
import {activityRows} from "../gui/agentRows.ts";
import {chipWidth, EvidenceChip, GUI, Icon, Panel, PopIn, stateIcon, Text, textWidth, toneInk} from "../gui/Gui.tsx";
import {PANEL} from "../02/AgentsPanel.tsx";

const ROW_TOP = 40;
const ROW_H = 47;
const ROWS = 10;
const SLIDE = 8;
const SHIFT = 5;
/** The clock the feed starts from (14:32:05), in seconds; it runs with the scene. */
const CLOCK = 14 * 3600 + 32 * 60 + 5;

const clock = (frame: number) => {
  const total = CLOCK + Math.floor(frame / 30);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

export function ActivityPanel({scripts, frame, enterAt, folder, nameOffset}: {
  scripts: readonly AgentScript[];
  /** The shot's frame (the sim's frame). */
  frame: number;
  /** The frame the panel starts to slide in (after the stinger into the scene clears). */
  enterAt: number;
  folder: string;
  nameOffset: number;
}) {
  if (frame < enterAt) return null;
  const all = activityRows(scripts, frame, folder, nameOffset);
  const rows = all.slice(0, ROWS + 1);
  const slide = Math.min(1, (frame - enterAt) / SLIDE);
  const x = Math.round(960 - (960 - PANEL.x) * (1 - (1 - slide) ** 3));
  // Rows from before the scene are the feed's history: they show with the panel. Live rows push the rest down.
  const shownAt = (at: number) => Math.max(at, enterAt + SLIDE);
  const newest = rows[0] ? shownAt(rows[0].at) : -Infinity;
  const push = Math.min(1, (frame - newest) / SHIFT);
  const offset = Math.round(ROW_H * (1 - (1 - (1 - push) ** 3)));
  const evidenceW = chipWidth("Observed", true);

  return (
    <Panel x={x} y={PANEL.y} width={PANEL.width} height={PANEL.height}>
      <Text text="Activity" x={10} y={9} scale={2} />
      <div style={{position: "absolute", left: 112, top: 10, width: textWidth(String(all.length)) + 12, height: 15,
        background: "#1f2536", borderRadius: 8}}>
        <Text text={String(all.length)} x={6} y={3} color={GUI.muted} />
      </div>
      {rows.map((row, index) => {
        const top = ROW_TOP + index * ROW_H - (index === 0 ? 0 : offset);
        const ink = toneInk(stateTone(row.state));
        return (
          <PopIn key={`${row.key}-${row.at}-${row.label}`} frame={frame} at={index === 0 ? shownAt(row.at) : -1}
            x={6} y={top} width={PANEL.width - 14} height={ROW_H - 4}>
            <div style={{position: "absolute", inset: 0, background: GUI.row, borderRadius: 4}} />
            <Text text={clock(row.at)} x={6} y={4} color={GUI.faint} />
            <div style={{position: "absolute", left: 58, top: 6, width: 5, height: 5, borderRadius: 3, background: agentColor(row.color)}} />
            <Text text={row.name} x={68} y={4} />
            <EvidenceChip x={PANEL.width - 20 - evidenceW} y={2} inferred={row.inferred} />
            <Icon name={stateIcon(row.state)} color={ink} x={6} y={17} />
            <Text text={row.label} x={17} y={17} color={ink} />
            {row.detail && <Text text={row.detail} x={6} y={30} color={GUI.muted} />}
          </PopIn>
        );
      })}
    </Panel>
  );
}
