// Scene 02's agent monitoring in the vertical edition: the app's Agents panel as the same pixel-art concept GUI,
// redrawn as a 540x300 bottom sheet. It reads the same AgentScripts the office sim walks, so a row pops in as its
// agent shows up at Reception and its chip changes with the agent's state. Leads show their model logo; sub-agents
// sit under their lead. The sheet slides up on scene 02's beat; its content stays inside SAFE.
import {agentColor, HARNESS_LABELS} from "../../../../src/ui/palette";
import type {AgentScript} from "../../office/sim.ts";
import {agentRows} from "../../scenes/gui/agentRows.ts";
import {chipWidth, EvidenceChip, GUI, Icon, LogoTile, Panel, PopIn, StateChip, stateChipWidth, Text, textWidth} from "../../scenes/gui/Gui.tsx";
import {SAFE, VERTICAL_H, VERTICAL_W} from "../design.ts";

/** The sheet's resting place: 540x300, ending at y=790, above SAFE.bottom=800. */
export const PANEL = {x: 0, y: 490, width: VERTICAL_W, height: 300} as const;
/** Inner cards and rows line up with SAFE, so all copy sits between x=24 and x=516. */
const PAD = SAFE.left;
const CONTENT = SAFE.right - SAFE.left;
const ROW_TOP = 56;
const ROW_H = 40;
const SLIDE = 8;
/** The state and evidence chips sit on the right edge so the 540-wide sheet does not look half empty. */
const EVIDENCE_X = VERTICAL_W - PAD - chipWidth("Observed", true);
const CHIP_Y = 18;

export function PortraitAgentsPanel({scripts, local, sceneFrame, enterAt, folder, folders, nameOffset}: {
  scripts: readonly AgentScript[];
  /** The office shot's frame (the sim's frame). */
  local: number;
  /** The scene's frame, for the panel's own slide-in. */
  sceneFrame: number;
  /** The scene frame the panel starts to slide in (after the stinger into the scene clears). */
  enterAt: number;
  folder: string;
  folders: number;
  nameOffset: number;
}) {
  const rows = agentRows(scripts, local, nameOffset).slice(0, 5);
  const live = rows.filter((row) => row.state !== "disconnected").length;
  if (sceneFrame < enterAt) return null;
  const slide = Math.min(1, (sceneFrame - enterAt) / SLIDE);
  // The same cubic as the landscape panel, travelling up from below the frame to its resting place.
  const y = Math.round(VERTICAL_H - (VERTICAL_H - PANEL.y) * (1 - (1 - slide) ** 3));
  // Agents already at work when the shot opens pop in one after another once the panel is in; later ones pop in as
  // they arrive.
  const rowsFrom = Math.max(2, enterAt + SLIDE - (sceneFrame - local));
  const appear = rows.map((row, index) => Math.max(row.spawnAt, rowsFrom + index * 3));

  return (
    <Panel x={PANEL.x} y={y} width={PANEL.width} height={PANEL.height}>
      <Text text="Agents" x={PAD} y={7} scale={2} />
      <div style={{position: "absolute", left: PAD + textWidth("Agents", 2) + 8, top: 8,
        width: textWidth(String(live)) + 12, height: 15, background: "#1f2536", borderRadius: 8}}>
        <Text text={String(live)} x={6} y={3} color={GUI.muted} />
      </div>
      <div style={{position: "absolute", left: PAD, top: 32, width: CONTENT, height: 18, background: "#171c2a", borderRadius: 4}}>
        <Icon name="chevron" color={GUI.muted} x={6} y={8} />
        <Icon name="folder" color={GUI.muted} x={16} y={6} />
        <Text text={folder} x={28} y={5} />
        <Text text={String(rows.length)} x={CONTENT - 14 - textWidth(String(rows.length))} y={5} color={GUI.muted} />
      </div>
      {rows.map((row, index) => {
        const indent = row.depth * 16;
        const top = ROW_TOP + index * ROW_H;
        const nameX = PAD + 38 + indent;
        return (
          <PopIn key={row.key} frame={local} at={appear[index]} x={0} y={top} width={PANEL.width} height={ROW_H}>
            {row.depth > 0 && <div style={{position: "absolute", left: PAD + 6, top: -6, width: 1, height: ROW_H, background: GUI.line}} />}
            <LogoTile x={PAD + indent} y={5} size={30} logo={row.brand} edge={agentColor(row.color)} />
            <Text text={row.name} x={nameX} y={3} />
            <Text text={HARNESS_LABELS[row.harness] ?? "Other tools"} x={nameX + textWidth(row.name) + 6} y={3} color={GUI.muted} />
            <StateChip x={EVIDENCE_X - 8 - stateChipWidth(row.state)} y={CHIP_Y} state={row.state} />
            <EvidenceChip x={EVIDENCE_X} y={CHIP_Y} />
          </PopIn>
        );
      })}
      <div style={{position: "absolute", left: PAD, top: PANEL.height - 38, width: CONTENT, height: 30,
        border: `1px solid ${GUI.panelEdge}`, borderRadius: 5, boxSizing: "border-box"}}>
        <div style={{position: "absolute", left: 8, top: 11, width: 5, height: 5, borderRadius: 3, background: GUI.green}} />
        <Text text="Watching" x={18} y={4} />
        <Text text={`${folders} ${folders === 1 ? "folder" : "folders"}`} x={18} y={16} color={GUI.muted} />
        <Text text={`${live} live`} x={CONTENT - 24 - textWidth(`${live} live`)} y={10} color={GUI.muted} />
      </div>
    </Panel>
  );
}
