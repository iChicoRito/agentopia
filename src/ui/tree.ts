import type { AgentView } from "../types/agent";

export interface TreeNode {
  agent: AgentView;
  children: TreeNode[];
}

/**
 * The fields the tree's shape depends on. A delta that changes only an agent's state, name, colour or activity
 * leaves the tree as it is, so a view can memoize the tree on this key and take the live agent from the store.
 */
export function treeStructureKey(byWorkspace: boolean, agents: readonly AgentView[]): string {
  return `${byWorkspace ? "w" : "t"}${agents.map((a) => `\0${a.key}\0${a.parentKey ?? ""}\0${a.startedAtMs}\0${a.workspace ?? ""}`).join("")}`;
}

/** Agents nested by parent; agents whose parent is unknown sit at the root. */
export function buildTree(agents: AgentView[]): TreeNode[] {
  const sorted = [...agents].sort((a, b) => a.startedAtMs - b.startedAtMs || a.key.localeCompare(b.key));
  const nodes = new Map(sorted.map((a) => [a.key, { agent: a, children: [] } as TreeNode]));
  const roots: TreeNode[] = [];
  for (const a of sorted) {
    const node = nodes.get(a.key)!;
    const parent = a.parentKey ? nodes.get(a.parentKey) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** Agent keys in the order the tree shows them (parents before children). */
export function flatKeys(nodes: TreeNode[]): string[] {
  return nodes.flatMap((n) => [n.agent.key, ...flatKeys(n.children)]);
}

/** Agent keys in the order the tree shows them, skipping the children of every collapsed node. */
export function visibleKeys(nodes: TreeNode[], collapsed: ReadonlySet<string>): string[] {
  return nodes.flatMap((n) => [n.agent.key, ...(collapsed.has(n.agent.key) ? [] : visibleKeys(n.children, collapsed))]);
}

/** New selection after a navigation key in the agent tree, or null when the key is not a navigation key. */
export function moveSelection(keys: string[], current: string | null, key: string): string | null {
  if (keys.length === 0) return null;
  const i = current ? keys.indexOf(current) : -1;
  switch (key) {
    case "ArrowDown":
      return keys[Math.min(keys.length - 1, i + 1)];
    case "ArrowUp":
      return keys[Math.max(0, i - 1)];
    case "Home":
      return keys[0];
    case "End":
      return keys[keys.length - 1];
    default:
      return null;
  }
}
