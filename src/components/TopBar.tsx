import { LayoutGrid, PanelLeft, Plus } from "lucide-react";
import type { LayoutCount } from "../lib/layout";
import { useStore } from "../store";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { cn } from "../lib/utils";

const LAYOUTS: LayoutCount[] = [1, 2, 3, 4, 5, 6];

export function TopBar({
  collapsed,
  onToggleSidebar,
}: {
  collapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const workspace = useStore((state) =>
    state.workspaces.find((item) => item.id === state.activeWorkspaceId),
  );
  const setLayout = useStore((state) => state.setLayout);
  const addTerminal = useStore((state) => state.addTerminal);

  if (!workspace) {
    return (
      <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line px-3">
        <LayoutGrid className="size-4 text-muted" strokeWidth={1.8} />
        <span className="text-xs text-muted">Eco X Workspace</span>
      </header>
    );
  }

  const full = workspace.terminals.length >= 6;

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-3 border-b border-line px-3">
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={onToggleSidebar}
              aria-label="Show sidebar"
            >
              <PanelLeft className="size-4" strokeWidth={1.8} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Show sidebar</TooltipContent>
        </Tooltip>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-tight text-fg">{workspace.name}</p>
        <p className="truncate text-[10px] leading-tight text-muted">{workspace.path}</p>
      </div>

      <div className="flex items-center gap-1 rounded-md border border-line bg-panel p-0.5">
        {LAYOUTS.map((count) => (
          <Tooltip key={count}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setLayout(count)}
                aria-label={`${count} panes`}
                className={cn(
                  "h-6 w-7 rounded text-[11px] font-medium transition-colors duration-150",
                  workspace.layout === count
                    ? "bg-fg text-ink"
                    : "text-muted hover:bg-white/[0.07] hover:text-fg",
                )}
              >
                {count}
              </button>
            </TooltipTrigger>
            <TooltipContent>{count === 1 ? "1 pane" : `${count} panes`}</TooltipContent>
          </Tooltip>
        ))}
      </div>

      <Button
        variant="secondary"
        size="sm"
        className="h-7"
        disabled={full}
        onClick={() => addTerminal("shell")}
      >
        <Plus className="size-3.5" strokeWidth={1.8} />
        New
      </Button>
    </header>
  );
}
