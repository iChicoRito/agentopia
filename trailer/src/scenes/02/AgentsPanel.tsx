// Scene 02's agent monitoring (prompt-24): the app's Agents panel as a pixel-art concept GUI. It reads the same
// AgentScripts the office sim walks, so a row pops in as its agent shows up at Reception and its chip changes with
// the agent's state. Leads show their model logo; sub-agents sit under their lead.
import {agentColor, HARNESS_LABELS} from "../../../../src/ui/palette";
import type {AgentScript} from "../../office/sim.ts";
import {agentRows} from "../gui/agentRows.ts";
import {EvidenceChip, GUI, Icon, LogoTile, Panel, PopIn, StateChip, stateChipWidth, Text, textWidth} from "../gui/Gui.tsx";

/** Where the panel sits, and how far the office camera moves left to stay clear of it. */
export const PANEL = {x: 700, y: 8, width: 252, height: 524} as const;
export const PANEL_SHIFT = 126;
const ROW_TOP = 62;
const ROW_H = 38;
const SLIDE = 8;

export function AgentsPanel({scripts, local, sceneFrame, enterAt, folder, folders, nameOffset}: {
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
  const rows = agentRows(scripts, local, nameOffset).slice(0, 11);
  const live = rows.filter((row) => row.state !== "disconnected").length;
  if (sceneFrame < enterAt) return null;
  const slide = Math.min(1, (sceneFrame - enterAt) / SLIDE);
  const x = Math.round(960 - (960 - PANEL.x) * (1 - (1 - slide) ** 3));
  // Agents already at work when the shot opens pop in one after another once the panel is in; later ones pop in as
  // they arrive.
  const rowsFrom = Math.max(2, enterAt + SLIDE - (sceneFrame - local));
  const appear = rows.map((row, index) => Math.max(row.spawnAt, rowsFrom + index * 3));

  return (
    <Panel x={x} y={PANEL.y} width={PANEL.width} height={PANEL.height}>
      <Text text="Agents" x={10} y={9} scale={2} />
      <div style={{position: "absolute", left: 88, top: 10, width: textWidth(String(live)) + 12, height: 15,
        background: "#1f2536", borderRadius: 8}}>
        <Text text={String(live)} x={6} y={3} color={GUI.muted} />
      </div>
      <div style={{position: "absolute", left: 6, top: 36, width: PANEL.width - 14, height: 18, background: "#171c2a", borderRadius: 4}}>
        <Icon name="chevron" color={GUI.muted} x={6} y={8} />
        <Icon name="folder" color={GUI.muted} x={16} y={6} />
        <Text text={folder} x={28} y={5} />
        <Text text={String(rows.length)} x={PANEL.width - 22 - textWidth(String(rows.length))} y={5} color={GUI.muted} />
      </div>
      {rows.map((row, index) => {
        const indent = row.depth * 16;
        const top = ROW_TOP + index * ROW_H;
        const nameX = 40 + indent;
        return (
          <PopIn key={row.key} frame={local} at={appear[index]} x={0} y={top} width={PANEL.width} height={ROW_H}>
            {row.depth > 0 && <div style={{position: "absolute", left: 14, top: -6, width: 1, height: ROW_H, background: GUI.line}} />}
            <LogoTile x={8 + indent} y={4} size={26} logo={row.brand} edge={agentColor(row.color)} />
            <Text text={row.name} x={nameX} y={3} />
            <Text text={HARNESS_LABELS[row.harness] ?? "Other tools"} x={nameX + textWidth(row.name) + 6} y={3} color={GUI.muted} />
            <StateChip x={nameX} y={16} state={row.state} />
            <EvidenceChip x={nameX + stateChipWidth(row.state) + 4} y={16} />
          </PopIn>
        );
      })}
      <div style={{position: "absolute", left: 6, top: PANEL.height - 38, width: PANEL.width - 14, height: 30,
        border: `1px solid ${GUI.panelEdge}`, borderRadius: 5, boxSizing: "border-box"}}>
        <div style={{position: "absolute", left: 8, top: 11, width: 5, height: 5, borderRadius: 3, background: GUI.green}} />
        <Text text="Watching" x={18} y={4} />
        <Text text={`${folders} ${folders === 1 ? "folder" : "folders"}`} x={18} y={16} color={GUI.muted} />
        <Text text={`${live} live`} x={PANEL.width - 24 - textWidth(`${live} live`)} y={10} color={GUI.muted} />
      </div>
    </Panel>
  );
}
