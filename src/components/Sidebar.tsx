import { Bot, Folder, MoreHorizontal, PanelLeft, Plus, SquareTerminal, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import type { Agent } from "../lib/backend";
import { pickWorkspaceFolder } from "../lib/workspace-picker";
import { useStore } from "../store";

export function Sidebar({
  agents,
  collapsed,
  onToggle,
}: {
  agents: Agent[];
  collapsed: boolean;
  onToggle: () => void;
}) {
  const workspaces = useStore((state) => state.workspaces);
  const activeWorkspaceId = useStore((state) => state.activeWorkspaceId);
  const activateWorkspace = useStore((state) => state.activateWorkspace);
  const removeWorkspace = useStore((state) => state.removeWorkspace);
  const addWorkspace = useStore((state) => state.addWorkspace);
  const addTerminal = useStore((state) => state.addTerminal);

  const onAddWorkspace = async () => {
    const path = await pickWorkspaceFolder().catch(() => null);
    if (path) addWorkspace(path);
  };

  return (
    <aside
      className={`flex shrink-0 flex-col overflow-hidden border-r border-line bg-ink transition-[width] duration-150 ${
        collapsed ? "w-0 border-r-0" : "w-60"
      }`}
    >
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="grid size-6 shrink-0 place-items-center rounded-md bg-fg text-[11px] font-bold tracking-tight text-ink">
          X
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">Eco X</p>
          <p className="truncate text-[10px] leading-tight text-muted">Workspace</p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={onToggle}
              aria-label="Hide sidebar"
            >
              <PanelLeft className="size-4" strokeWidth={1.8} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Hide sidebar</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2 py-3">
        <section>
          <div className="flex items-center justify-between px-2 pb-1.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
              Workspaces
            </p>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  onClick={() => void onAddWorkspace()}
                  aria-label="Add workspace"
                >
                  <Plus className="size-3.5" strokeWidth={1.8} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add workspace</TooltipContent>
            </Tooltip>
          </div>
          <div className="flex flex-col gap-0.5">
            {workspaces.map((workspace) => (
              <div
                key={workspace.id}
                className={`group flex items-center rounded-md border transition-colors duration-150 ${
                  workspace.id === activeWorkspaceId
                    ? "border-line bg-panel"
                    : "border-transparent hover:bg-white/[0.04]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => activateWorkspace(workspace.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
                >
                  <Folder className="size-3.5 shrink-0 text-muted" strokeWidth={1.8} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-fg/90">{workspace.name}</span>
                    <span className="block truncate text-[10px] text-muted/70">
                      {workspace.path}
                    </span>
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="mr-1 size-6 opacity-0 transition-opacity group-hover:opacity-100 data-[state=open]:opacity-100"
                      aria-label="Workspace options"
                    >
                      <MoreHorizontal className="size-3.5" strokeWidth={1.8} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => removeWorkspace(workspace.id)}>
                      <Trash2 className="size-3.5" strokeWidth={1.8} />
                      Remove workspace
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {workspaces.length === 0 ? (
              <p className="px-2 py-2 text-[11px] text-muted">No workspace added</p>
            ) : null}
          </div>
        </section>

        <section>
          <p className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
            Agents
          </p>
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => addTerminal("shell")}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg/90 transition-colors duration-150 hover:bg-white/[0.05]"
            >
              <SquareTerminal className="size-3.5 text-muted" strokeWidth={1.8} />
              <span className="flex-1">Shell</span>
              <span className="text-[10px] text-muted/60">Ready</span>
            </button>
            {agents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                disabled={!agent.available}
                onClick={() => addTerminal("agent", { binary: agent.binary, name: agent.name })}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg/90 transition-colors duration-150 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
              >
                <Bot className="size-3.5 text-muted" strokeWidth={1.8} />
                <span className="flex-1">{agent.name}</span>
                <span className="text-[10px] text-muted/60">
                  {agent.available ? "Ready" : "Not found"}
                </span>
              </button>
            ))}
            {agents.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-muted">Checking installed agents</p>
            ) : null}
          </div>
        </section>
      </div>

      <div className="border-t border-line px-3 py-2.5">
        <p className="text-[10px] leading-relaxed text-muted/60">
          Ctrl T new terminal
          <br />
          Ctrl 1 to 6 layout
        </p>
      </div>
    </aside>
  );
}
