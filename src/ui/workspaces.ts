import type { AgentView } from "../types/agent";
import { folderName } from "./labels";
import { buildTree, type TreeNode } from "./tree";

export interface WorkspaceGroup {
  key: string;
  /** The workspace's last folder name, or "No project folder". */
  label: string;
  /** The full path. */
  title: string;
  nodes: TreeNode[];
}

const NONE = "No project folder";

/** The agent tree split by workspace: each root agent (with its subagents) under its folder; agents without one last. */
export function groupByWorkspace(agents: AgentView[]): WorkspaceGroup[] {
  const groups = new Map<string, TreeNode[]>();
  for (const node of buildTree(agents)) {
    const ws = node.agent.workspace ?? "";
    groups.set(ws, [...(groups.get(ws) ?? []), node]);
  }
  return [...groups]
    .map(([ws, nodes]) => ({ key: ws || NONE, label: ws ? folderName(ws) : NONE, title: ws || NONE, nodes }))
    .sort((a, b) => Number(a.title === NONE) - Number(b.title === NONE) || a.label.localeCompare(b.label));
}
