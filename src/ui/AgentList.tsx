import { IconButton } from "./IconButton";
import { Button } from "../components/ui/button";
import { cn } from "cn";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useShown } from "../store/shown";
import { ChevronDownIcon, EmptyIcon, FolderIcon, FolderTreeIcon, PanelLeftIcon } from "./icons";
import { AgentAvatar } from "./Page";
import { ResizeHandle, usePanelSize } from "./ResizeHandle";
import { HARNESS_LABELS, agentColor } from "./palette";
import { StateBadge } from "./StateBadge";
import { buildTree, moveSelection, visibleKeys, type TreeNode } from "./tree";
import { groupByWorkspace } from "./workspaces";

/** The tree node for an agent key, or undefined when the row is gone. */
const findNode = (nodes: TreeNode[], key: string): TreeNode | undefined => {
  for (const n of nodes) {
    if (n.agent.key === key) return n;
    const hit = findNode(n.children, key);
    if (hit) return hit;
  }
  return undefined;
};

/** Agents in a list of tree nodes, helpers included. */
const countNodes = (nodes: TreeNode[]): number => nodes.reduce((n, node) => n + 1 + countNodes(node.children), 0);

/** Active agents as a tree (subagents under their parent). Arrow keys, Home and End move the selection. */
export function AgentList({ open, onToggle }: { open: boolean; onToggle(): void }) {
  const agents = useShown((s) => s.agents);
  const selected = useShown((s) => s.selected);
  const select = useShown((s) => s.select);
  // "By workspace" splits the tree by project folder; kept across restarts
  const [byWorkspace, setByWorkspace] = useState(() => localStorage.getItem("panel.byWorkspace") === "true");
  // Parents whose sub-agents are folded away; an agent starts expanded, so a new helper is never hidden.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setCollapsed((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const groups = useMemo(() => (byWorkspace ? groupByWorkspace(Object.values(agents)) : null), [agents, byWorkspace]);
  const tree = useMemo(() => (groups ? groups.flatMap((g) => g.nodes) : buildTree(Object.values(agents))), [agents, groups]);
  // A selected helper is never hidden: expanding its parents happens whenever the selection changes.
  const parents = useMemo(() => new Map(Object.values(agents).map((a) => [a.key, a.parentKey])), [agents]);
  useEffect(() => {
    if (!selected) return;
    const hidden: string[] = [];
    for (let p = parents.get(selected); p; p = parents.get(p)) if (collapsed.has(p)) hidden.push(p);
    if (hidden.length) setCollapsed((old) => new Set([...old].filter((k) => !hidden.includes(k))));
  }, [selected, parents, collapsed]);
  const live = Object.values(agents).filter((a) => a.state !== "disconnected").length;
  const list = useRef<HTMLUListElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [width, setWidth] = usePanelSize("panel.agents.width");
  // Roving tab stop: Tab enters the tree at the selected agent (or the first), arrows move inside it.
  const keys = useMemo(() => visibleKeys(tree, collapsed), [tree, collapsed]);
  const focusKey = selected && keys.includes(selected) ? selected : (keys[0] ?? "");
  const groupByFolder = () => {
    localStorage.setItem("panel.byWorkspace", String(!byWorkspace));
    setByWorkspace(!byWorkspace);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      // The row's own button carries the agent key (a chevron carries its parent's); the fold is found from it.
      const row = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-key], [data-parent]") : null;
      const key = row?.dataset.parent ?? row?.dataset.key;
      if (!key) return;
      const node = findNode(tree, key);
      if (!node?.children.length) return;
      e.preventDefault();
      if (e.key === "ArrowRight" && collapsed.has(key)) toggle(key);
      else if (e.key === "ArrowLeft" && !collapsed.has(key)) toggle(key);
      return;
    }
    const next = moveSelection(keys, selected, e.key);
    if (!next) return;
    e.preventDefault();
    select(next);
    list.current?.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(next)}"]`)?.focus();
  };

  if (!open)
    return (
      <aside aria-label="Active agents" className="flex w-12 shrink-0 flex-col items-center gap-1.5 border-r border-border bg-card py-2.5">
        <IconButton type="button" variant="ghost" onClick={onToggle} tooltip="Show agents" side="right" aria-label="Show agents" aria-expanded={false} className="z-10">
          <PanelLeftIcon className="size-4" />
        </IconButton>
        <span className="rounded-full bg-muted px-1.5 text-[11px] leading-5 font-medium text-foreground tabular-nums" aria-label={`${live} live agents`}>
          {live}
        </span>
      </aside>
    );

  return (
    <aside ref={panel} style={width ? { width } : undefined} className="@container relative flex w-[clamp(15.5rem,27vw,19rem)] min-h-0 shrink-0 flex-col border-r border-border bg-card" aria-label="Active agents">
      <ResizeHandle panel={panel} edge="right" min={200} max={() => Math.max(240, window.innerWidth * 0.4)} label="Resize the agents panel" onResize={setWidth} />
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border pr-2 pl-4 @max-[15rem]:pl-3">
        <h2 className="mr-auto flex items-center gap-2 text-sm font-semibold text-foreground">
          Agents
          <span className="rounded-full bg-muted px-1.5 text-[11px] leading-5 font-medium text-muted-foreground tabular-nums">
            {live}
            <span className="sr-only"> live</span>
          </span>
        </h2>
        <IconButton
          type="button"
          variant={byWorkspace ? "secondary" : "ghost"}
          aria-pressed={byWorkspace}
          onClick={groupByFolder}
          tooltip={byWorkspace ? "Stop grouping by project folder" : "Group by project folder"}
          side="bottom"
          aria-label="Group by project folder"
          className={cn("z-10", byWorkspace ? "text-brand" : "text-muted-foreground")}
        >
          <FolderTreeIcon className="size-4" />
        </IconButton>
        <IconButton type="button" variant="ghost" onClick={onToggle} tooltip="Hide agents" side="bottom" aria-label="Hide agents" aria-expanded className="z-10 text-muted-foreground">
          <PanelLeftIcon className="size-4" />
        </IconButton>
      </div>
      {tree.length === 0 ? (
        <div role="status" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
            <EmptyIcon aria-hidden className="size-5" />
          </span>
          <p className="text-sm font-medium text-foreground">No coding agents running</p>
          <p className="text-xs text-muted-foreground">Agents appear here as soon as a followed app starts one.</p>
        </div>
      ) : (
        <ul ref={list} role="tree" aria-label="Agents" onKeyDown={onKeyDown} className="min-h-0 flex-1 overflow-y-auto p-2 @max-[15rem]:p-1">
          {groups
            ? groups.map((g) => (
                <li key={g.key} role="none" className="mb-2 last:mb-0">
                  <div className="flex items-center gap-1.5 px-2 pt-1 pb-1 text-xs font-medium text-muted-foreground" title={g.title}>
                    <FolderIcon aria-hidden className="size-3.5 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{g.label}</span>
                    <span className="tabular-nums">{countNodes(g.nodes)}</span>
                  </div>
                  <ul role="group" aria-label={g.title}>
                    {g.nodes.map((node) => (
                      <AgentRow key={node.agent.key} node={node} depth={0} focusKey={focusKey} collapsed={collapsed} onToggle={toggle} />
                    ))}
                  </ul>
                </li>
              ))
            : tree.map((node) => <AgentRow key={node.agent.key} node={node} depth={0} focusKey={focusKey} collapsed={collapsed} onToggle={toggle} />)}
        </ul>
      )}
    </aside>
  );
}

type RowProps = { node: TreeNode; depth: number; focusKey: string; collapsed: ReadonlySet<string>; onToggle(key: string): void };

function AgentRow({ node, depth, focusKey, collapsed, onToggle }: RowProps) {
  const a = node.agent;
  const selected = useShown((s) => s.selected === a.key);
  const select = useShown((s) => s.select);
  const gone = a.state === "disconnected";
  const hasChildren = node.children.length > 0;
  const open = hasChildren && !collapsed.has(a.key);

  return (
    <li role="treeitem" aria-selected={selected} aria-expanded={hasChildren ? open : undefined}>
      <div className={cn("my-0.5 flex w-full items-start rounded-lg border transition-colors", selected ? "border-brand/50 bg-brand/10" : "border-transparent hover:bg-muted/70")}>
        {hasChildren ? (
          <Button variant="ghost" size="icon-xs"
            type="button"
            data-parent={a.key}
            aria-label={open ? `Hide the ${node.children.length} helpers of ${a.name}` : `Show the ${node.children.length} helpers of ${a.name}`}
            aria-expanded={open}
            title={open ? "Hide helpers" : "Show helpers"}
            onClick={() => onToggle(a.key)}
            className="mt-2 ml-0.5 shrink-0 p-0 text-muted-foreground"
            tabIndex={-1}
          >
            <ChevronDownIcon className={`size-3.5 transition-transform ${open ? "" : "-rotate-90"}`} />
          </Button>
        ) : (
          <span className="ml-0.5 w-6 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          data-key={a.key}
          tabIndex={a.key === focusKey ? 0 : -1}
          onClick={() => select(a.key)}
          title={`${a.name} · ${HARNESS_LABELS[a.harness] ?? a.harness}`}
          className={cn(
            "flex min-w-0 flex-1 items-start gap-2.5 rounded-lg py-2 pr-2 pl-1 text-left text-sm focus-visible:-outline-offset-2 @max-[15rem]:gap-2 @max-[15rem]:py-1.5",
            gone ? "text-muted-foreground" : "text-foreground",
          )}
        >
          <AgentAvatar model={a.model} harness={a.harness} color={a.color} dim={gone} className="@max-[13.5rem]:hidden" />
          {/* narrow: avatar dot only, no app name; wide: name and state on one line */}
          <span aria-hidden className="mt-2 hidden size-2 shrink-0 rounded-full @max-[13.5rem]:block" style={{ backgroundColor: agentColor(a.color) }} />
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1 @min-[24rem]:flex-row @min-[24rem]:items-center @min-[24rem]:justify-between @min-[24rem]:gap-3">
            <span className="flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1.5 leading-6 wrap-anywhere @min-[24rem]:flex-1">
              <span className="font-medium">{a.name}</span>
              <span className="text-xs text-muted-foreground @max-[15rem]:hidden">
                {HARNESS_LABELS[a.harness] ?? a.harness}
                {hasChildren && !open ? ` · ${node.children.length} ${node.children.length === 1 ? "helper" : "helpers"}` : ""}
              </span>
            </span>
            <StateBadge state={a.state} evidence={a.evidence} className="@min-[24rem]:shrink-0 @min-[24rem]:flex-nowrap" />
          </span>
        </button>
      </div>
      {open && (
        <ul role="group" className={cn("border-l border-border", depth < 4 ? "ml-3.5 pl-1" : "ml-1 pl-0.5")}>
          {node.children.map((child) => (
            <AgentRow key={child.agent.key} node={child} depth={depth + 1} focusKey={focusKey} collapsed={collapsed} onToggle={onToggle} />
          ))}
        </ul>
      )}
    </li>
  );
}
