import { LayoutGrid, PanelLeft, Plus } from "lucide-react";
import { useState } from "react";
import type { LayoutCount } from "../lib/layout";
import { cn } from "../lib/utils";
import { pickWorkspaceFolder } from "../lib/workspace-picker";
import { useStore } from "../store";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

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
  const [pending, setPending] = useState(0);

  if (!workspace) {
    return (
      <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line px-3">
        <LayoutGrid className="size-4 text-muted" strokeWidth={1.8} />
        <span className="text-xs text-muted">Eco X Workspace</span>
      </header>
    );
  }

  const full = workspace.terminals.length >= 6;
  const busy = pending > 0;

  const requestTerminals = (count: number) => {
    if (busy || full) return;
    const allowed = Math.min(count, 6 - workspace.terminals.length);
    if (allowed > 0) setPending(allowed);
  };

  const requestLayout = (count: LayoutCount) => {
    if (busy) return;
    if (count < workspace.terminals.length) {
      setLayout(count);
      return;
    }
    if (count > workspace.terminals.length) {
      requestTerminals(count - workspace.terminals.length);
    }
  };

  const placeTerminal = async (sameFolder: boolean) => {
    let cwd = workspace.path;
    if (!sameFolder && workspace.kind === "local") {
      const picked = await pickWorkspaceFolder().catch(() => null);
      if (!picked) return;
      cwd = picked;
    }
    addTerminal("shell", undefined, cwd);
    setPending((value) => Math.max(0, value - 1));
  };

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
        <p className="truncate text-[10px] leading-tight text-muted">
          {workspace.kind === "ssh" ? `${workspace.ssh?.user}@${workspace.ssh?.host}` : workspace.path}
        </p>
      </div>

      <div className="flex items-center gap-1 rounded-md border border-line bg-panel p-0.5">
        {LAYOUTS.map((count) => (
          <Tooltip key={count}>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={busy && count !== workspace.layout}
                onClick={() => requestLayout(count)}
                aria-label={`${count} panes`}
                className={cn(
                  "h-6 w-7 rounded text-[11px] font-medium transition-colors duration-150 disabled:opacity-40",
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
        disabled={full || busy}
        onClick={() => requestTerminals(1)}
      >
        <Plus className="size-3.5" strokeWidth={1.8} />
        New
      </Button>

      <Dialog open={pending > 0} onOpenChange={(open) => setPending(open ? pending : 0)}>
        <DialogContent>
          <DialogTitle>New terminal</DialogTitle>
          <DialogDescription>
            {workspace.kind === "ssh"
              ? `Open another SSH shell on ${workspace.ssh?.host}.`
              : `Open in ${workspace.name} or choose another folder.`}
          </DialogDescription>
          <p className="truncate pt-1 text-[11px] text-muted/70">
            {workspace.kind === "ssh" ? `${workspace.ssh?.user}@${workspace.ssh?.host}` : workspace.path}
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <DialogClose asChild>
              <Button variant="ghost" size="sm">
                Cancel
              </Button>
            </DialogClose>
            {workspace.kind === "local" ? (
              <Button variant="secondary" size="sm" onClick={() => void placeTerminal(false)}>
                Choose folder
              </Button>
            ) : null}
            <Button variant="primary" size="sm" onClick={() => void placeTerminal(true)}>
              {workspace.kind === "ssh" ? "Connect" : "Same folder"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
