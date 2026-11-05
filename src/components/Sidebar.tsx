import { convertFileSrc } from "@tauri-apps/api/core";
import {
  Bot,
  Folder,
  MoreHorizontal,
  PanelLeft,
  Plus,
  RotateCw,
  SquareTerminal,
  Trash2,
  FilePlus2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Agent, Screenshot } from "../lib/backend";
import { listScreenshots } from "../lib/backend";
import { pickWorkspaceFolder } from "../lib/workspace-picker";
import { useStore } from "../store";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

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
  const runAgent = useStore((state) => state.runAgent);
  const runShell = useStore((state) => state.runShell);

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
              disabled={!activeWorkspaceId}
              onClick={() => void runShell()}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg/90 transition-colors duration-150 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
            >
              <SquareTerminal className="size-3.5 text-muted" strokeWidth={1.8} />
              <span className="flex-1">Shell</span>
              <span className="text-[10px] text-muted/60">Ready</span>
            </button>
            {agents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                disabled={!agent.available || !activeWorkspaceId}
                onClick={() => {
                  void runAgent(agent.binary, agent.name);
                }}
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
          <p className="px-2 pt-1.5 text-[10px] leading-relaxed text-muted/60">
            Runs in the selected terminal.
          </p>
        </section>

        <ScreenshotSection />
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

function ScreenshotSection() {
  const [shots, setShots] = useState<Screenshot[]>([]);
  const [preview, setPreview] = useState<Screenshot | null>(null);
  const [ghost, setGhost] = useState<{ shot: Screenshot; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const startDrag = (shot: Screenshot) => (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    const move = (pointer: PointerEvent) => {
      if (!moved && Math.hypot(pointer.clientX - startX, pointer.clientY - startY) < 6) return;
      moved = true;
      setGhost({ shot, x: pointer.clientX, y: pointer.clientY });
    };
    const up = (pointer: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      setGhost(null);
      if (!moved) return;
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      const target = (
        document.elementFromPoint(pointer.clientX, pointer.clientY) as HTMLElement | null
      )?.closest<HTMLElement>("[data-terminal-id]");
      const id = target?.dataset.terminalId;
      if (id) {
        window.dispatchEvent(
          new CustomEvent("ecox:attach-file-to", { detail: { path: shot.path, id } }),
        );
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
  };

  const refresh = async () => {
    const latest = await listScreenshots(3).catch(() => []);
    setShots(latest);
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 4000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return (
    <section>
      <div className="flex items-center justify-between px-2 pb-1.5">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
          Screenshots
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => void refresh()}
              aria-label="Refresh screenshots"
            >
              <RotateCw className="size-3.5" strokeWidth={1.8} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh screenshots</TooltipContent>
        </Tooltip>
      </div>
      {shots.length === 0 ? (
        <p className="px-2 text-[11px] leading-relaxed text-muted">No screenshots yet</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 px-1">
          {shots.map((shot) => (
            <div
              key={shot.path}
              title={shot.name}
              role="button"
              tabIndex={0}
              data-screenshot={shot.path}
              onPointerDown={startDrag(shot)}
              onClick={() => {
                if (suppressClick.current) return;
                setPreview(shot);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") setPreview(shot);
              }}
              className="aspect-video cursor-grab touch-none select-none overflow-hidden rounded-md border border-line bg-panel opacity-90 transition-opacity duration-150 hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tomato/50 active:cursor-grabbing"
            >
              <img
                src={convertFileSrc(shot.path)}
                alt={shot.name}
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>
      )}
      <p className="px-2 pt-1.5 text-[10px] leading-relaxed text-muted/60">
        Click to preview, drag into a terminal.
      </p>
      {ghost ? (
        <div
          className="pointer-events-none fixed z-[60] w-24 overflow-hidden rounded-md border border-tomato shadow-2xl"
          style={{ left: ghost.x + 14, top: ghost.y + 14 }}
        >
          <img
            src={convertFileSrc(ghost.shot.path)}
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}

      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent className="w-[760px] max-w-[calc(100vw-48px)] p-3">
          <DialogTitle className="truncate px-1 pb-2 text-xs font-medium text-muted">
            {preview?.name ?? "Screenshot"}
          </DialogTitle>
          <div className="overflow-hidden rounded-md border border-line bg-black/40">
            {preview ? (
              <img
                src={convertFileSrc(preview.path)}
                alt={preview.name}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", preview.path);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                className="max-h-[68vh] w-full object-contain"
              />
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-3 pt-3">
            <p className="text-[11px] text-muted">Drag into a terminal or insert the path.</p>
            <div className="flex items-center gap-2">
              <DialogClose asChild>
                <Button variant="ghost" size="sm">
                  Close
                </Button>
              </DialogClose>
              <DialogClose asChild>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!preview}
                  onClick={() => {
                    if (!preview) return;
                    window.dispatchEvent(
                      new CustomEvent("ecox:attach-file", { detail: preview.path }),
                    );
                  }}
                >
                  <FilePlus2 className="size-3.5" strokeWidth={1.8} />
                  Insert
                </Button>
              </DialogClose>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
