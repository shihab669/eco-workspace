import { convertFileSrc } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import appIcon from "../assets/ecox.png";
import {
  Bot,
  Check,
  CloudUpload,
  Copy,
  Eraser,
  Folder,
  Loader2,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Server,
  Square,
  SquareTerminal,
  Trash2,
  FilePlus2,
  Images,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Agent, Screenshot } from "../lib/backend";
import { listScreenshots, terminalActivity } from "../lib/backend";
import { deleteAllRemoteShots, deleteShot, remoteShot, shotsTarget, uploadShot } from "../lib/shots";
import { workspaceBusy } from "../lib/activity";
import type { ActivityMap } from "../lib/activity";
import { useStore } from "../store";
import type { Workspace } from "../store";
import { AddWorkspaceDialog } from "./AddWorkspaceDialog";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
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
  const startedIds = useStore((state) => state.startedIds);
  const activateWorkspace = useStore((state) => state.activateWorkspace);
  const startWorkspace = useStore((state) => state.startWorkspace);
  const stopWorkspace = useStore((state) => state.stopWorkspace);
  const removeWorkspace = useStore((state) => state.removeWorkspace);
  const renameWorkspace = useStore((state) => state.renameWorkspace);
  const runAgent = useStore((state) => state.runAgent);
  const runShell = useStore((state) => state.runShell);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId);
  const activeStarted = Boolean(activeWorkspaceId && startedIds.includes(activeWorkspaceId));
  const [addOpen, setAddOpen] = useState(false);
  const [renaming, setRenaming] = useState<Workspace | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [activity, setActivity] = useState<ActivityMap>({});

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const list = await terminalActivity().catch(() => []);
      if (!alive) return;
      const next: ActivityMap = {};
      for (const item of list) next[item.id] = item;
      setActivity(next);
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 2000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const isBusy = (workspace: Workspace) => workspaceBusy(workspace, activity);

  return (
    <aside
      className={`flex shrink-0 flex-col overflow-hidden border-r border-line bg-ink transition-[width] duration-150 ${
        collapsed ? "w-0 border-r-0" : "w-60"
      }`}
    >
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line px-3">
        <img
          src={appIcon}
          alt="Echo X Workspace"
          className="size-6 shrink-0 rounded-md object-contain"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">Echo X</p>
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
                  onClick={() => setAddOpen(true)}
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
                  {workspace.kind === "ssh" ? (
                    <Server className="size-3.5 shrink-0 text-muted" strokeWidth={1.8} />
                  ) : (
                    <Folder className="size-3.5 shrink-0 text-muted" strokeWidth={1.8} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="min-w-0 truncate text-xs text-fg/90">{workspace.name}</span>
                      {isBusy(workspace) ? (
                        <span
                          className="flex h-1.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-tomato/15"
                          title="running"
                          aria-label="running"
                        >
                          <span className="ecox-run-dot size-1.5 rounded-full bg-tomato" />
                        </span>
                      ) : null}
                    </span>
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
                    <DropdownMenuItem
                      onSelect={() => {
                        setRenaming(workspace);
                        setRenameValue(workspace.name);
                      }}
                    >
                      <Pencil className="size-3.5" strokeWidth={1.8} />
                      Rename workspace
                    </DropdownMenuItem>
                    {startedIds.includes(workspace.id) ? (
                      <DropdownMenuItem onSelect={() => stopWorkspace(workspace.id)}>
                        <Square className="size-3.5" strokeWidth={1.8} />
                        Stop workspace
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={() => startWorkspace(workspace.id)}>
                        <Play className="size-3.5" strokeWidth={1.8} />
                        Start workspace
                      </DropdownMenuItem>
                    )}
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
              disabled={!activeStarted}
              onClick={() => void runShell()}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg/90 transition-colors duration-150 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
            >
              <SquareTerminal className="size-3.5 text-muted" strokeWidth={1.8} />
              <span className="flex-1">Shell</span>
              <span className="text-[10px] text-muted/60">Ready</span>
            </button>
            {agents.map((agent) => {
              const isSsh = activeWorkspace?.kind === "ssh";
              const ready = isSsh || agent.available;
              return (
                <button
                  key={agent.id}
                  type="button"
                  disabled={!ready || !activeStarted}
                  onClick={() => {
                    void runAgent(agent.binary, agent.name);
                  }}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg/90 transition-colors duration-150 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                >
                  <Bot className="size-3.5 text-muted" strokeWidth={1.8} />
                  <span className="flex-1">{agent.name}</span>
                  <span className="text-[10px] text-muted/60">
                    {isSsh ? "Remote" : agent.available ? "Ready" : "Not found"}
                  </span>
                </button>
              );
            })}
            {agents.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-muted">Checking installed agents</p>
            ) : null}
          </div>
          <p className="px-2 pt-1.5 text-[10px] leading-relaxed text-muted/60">
            {activeWorkspace?.kind === "ssh"
              ? "Runs on the SSH server, inside the focused shell."
              : "Runs in the selected terminal."}
          </p>
        </section>

        <ScreenshotSection />
      </div>

      <div className="border-t border-line px-3 py-2.5">
        <p className="text-[10px] leading-relaxed text-muted/60">
          Ctrl T new terminal
          <br />
          Ctrl Tab switch workspace
          <br />
          Ctrl 1 to 6 layout
        </p>
      </div>

      <AddWorkspaceDialog open={addOpen} onOpenChange={setAddOpen} />

      <Dialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Rename workspace</DialogTitle>
          <DialogDescription>This name appears in the sidebar.</DialogDescription>
          <input
            autoFocus
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && renaming) {
                renameWorkspace(renaming.id, renameValue);
                setRenaming(null);
              }
            }}
            className="mt-4 h-8 w-full rounded-md border border-line bg-ink px-2.5 text-xs text-fg outline-none focus:border-tomato/60"
          />
          <div className="mt-5 flex items-center justify-end gap-2">
            <DialogClose asChild>
              <Button variant="ghost" size="sm">
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="primary"
              size="sm"
              disabled={!renameValue.trim()}
              onClick={() => {
                if (!renaming) return;
                renameWorkspace(renaming.id, renameValue);
                setRenaming(null);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

function ScreenshotSection() {
  const [shots, setShots] = useState<Screenshot[]>([]);
  const [preview, setPreview] = useState<Screenshot | null>(null);
  const [browse, setBrowse] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [ghost, setGhost] = useState<{ shot: Screenshot; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const canUpload = shotsTarget() !== null;
  void revision;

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
    const latest = await listScreenshots(60).catch(() => []);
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

  const markUploading = (path: string, active: boolean) => {
    setUploading((current) => {
      const next = new Set(current);
      if (active) next.add(path);
      else next.delete(path);
      return next;
    });
  };

  const uploadOne = async (shot: Screenshot) => {
    if (!shotsTarget()) {
      setNotice("Add an SSH workspace to upload.");
      return;
    }
    markUploading(shot.path, true);
    setNotice("");
    try {
      await uploadShot(shot.path);
      setRevision((value) => value + 1);
      setNotice("Uploaded to server");
    } catch (reason) {
      setNotice(`Upload failed: ${String(reason).slice(0, 90)}`);
    } finally {
      markUploading(shot.path, false);
    }
  };

  const removeShot = async (shot: Screenshot) => {
    if (!window.confirm(`Delete ${shot.name} from this computer and the server?`)) return;
    setBusy(shot.path);
    try {
      await deleteShot(shot.path);
      setNotice("Screenshot deleted");
      setRevision((value) => value + 1);
      if (preview?.path === shot.path) setPreview(null);
      await refresh();
    } catch (reason) {
      setNotice(`Delete failed: ${String(reason).slice(0, 90)}`);
    } finally {
      setBusy(null);
    }
  };

  const removeAllRemote = async () => {
    if (!shotsTarget()) {
      setNotice("Add an SSH workspace first.");
      return;
    }
    if (!window.confirm("Delete every screenshot from the server?")) return;
    setBusy("all");
    try {
      await deleteAllRemoteShots();
      setNotice("All server screenshots deleted");
      setRevision((value) => value + 1);
    } catch (reason) {
      setNotice(`Delete failed: ${String(reason).slice(0, 90)}`);
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async (path: string) => {
    const remote = remoteShot(path);
    if (!remote) return;
    await writeText(remote.url).catch(() => {});
    setNotice("Link copied");
  };

  const insertShot = (shot: Screenshot) => {
    window.dispatchEvent(new CustomEvent("ecox:attach-file", { detail: shot.path }));
  };

  const isUploading = (path: string) => uploading.has(path);

  const uploadIcon = (path: string, size: "sm" | "xs" = "sm") => {
    const className = size === "sm" ? "size-3.5" : "size-3";
    if (isUploading(path)) {
      return <Loader2 className={`${className} animate-spin`} strokeWidth={1.8} />;
    }
    if (remoteShot(path)) {
      return <Check className={className} strokeWidth={2} />;
    }
    return <CloudUpload className={className} strokeWidth={1.8} />;
  };

  const shown = shots.slice(0, 6);

  return (
    <section>
      <div className="flex items-center justify-between px-2 pb-1.5">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
          Screenshots
        </p>
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                onClick={() => setBrowse(true)}
                aria-label="View all screenshots"
              >
                <Images className="size-3.5" strokeWidth={1.8} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>View all</TooltipContent>
          </Tooltip>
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
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="px-2 text-[11px] leading-relaxed text-muted">No screenshots yet</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 px-1">
          {shown.map((shot) => (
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
              className="relative aspect-video cursor-grab touch-none select-none overflow-hidden rounded-md border border-line bg-panel opacity-90 transition-colors duration-150 hover:border-tomato/70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tomato/50 active:cursor-grabbing"
            >
              <img
                src={convertFileSrc(shot.path)}
                alt={shot.name}
                draggable={false}
                className="h-full w-full object-cover"
              />
              {isUploading(shot.path) ? (
                <span className="absolute inset-0 grid place-items-center bg-ink/60 text-tomato">
                  <Loader2 className="size-4 animate-spin" strokeWidth={2} />
                </span>
              ) : remoteShot(shot.path) ? (
                <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-ink/85 text-tomato">
                  <CloudUpload className="size-2.5" strokeWidth={2} />
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}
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
                className="max-h-[60vh] w-full object-contain"
              />
            ) : null}
          </div>
          {preview && remoteShot(preview.path) ? (
            <p className="truncate px-1 pt-2 text-[10px] text-muted/70">
              {remoteShot(preview.path)?.url}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 pt-3">
            <div className="flex items-center gap-1">
              {preview ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isUploading(preview.path) || Boolean(remoteShot(preview.path))}
                  onClick={() => void uploadOne(preview)}
                >
                  {uploadIcon(preview.path)}
                  {remoteShot(preview.path) ? "Uploaded" : "Upload"}
                </Button>
              ) : null}
              {preview && remoteShot(preview.path) ? (
                <Button variant="ghost" size="sm" onClick={() => void copyLink(preview.path)}>
                  <Copy className="size-3.5" strokeWidth={1.8} />
                  Copy link
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="text-tomato/90"
                disabled={!preview || busy === preview.path}
                onClick={() => preview && void removeShot(preview)}
              >
                <Trash2 className="size-3.5" strokeWidth={1.8} />
                Delete
              </Button>
            </div>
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
                    insertShot(preview);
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

      <Dialog open={browse} onOpenChange={setBrowse}>
        <DialogContent className="w-[860px] max-w-[calc(100vw-48px)] p-3">
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <DialogTitle className="min-w-0 truncate text-xs font-medium text-muted">
              All screenshots ({shots.length})
            </DialogTitle>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => void refresh()}>
                <RotateCw className="size-3.5" strokeWidth={1.8} />
                Refresh
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-tomato/90"
                disabled={busy === "all" || !canUpload}
                onClick={() => void removeAllRemote()}
              >
                {busy === "all" ? (
                  <Loader2 className="size-3.5 animate-spin" strokeWidth={1.8} />
                ) : (
                  <Eraser className="size-3.5" strokeWidth={1.8} />
                )}
                Delete all from server
              </Button>
            </div>
          </div>
          {notice ? (
            <p className="px-1 pb-2 text-[10px] leading-relaxed text-muted">{notice}</p>
          ) : null}
          <div className="grid max-h-[62vh] grid-cols-3 gap-2 overflow-y-auto pr-1">
            {shots.map((shot) => {
              const remote = remoteShot(shot.path);
              return (
                <div key={shot.path} className="overflow-hidden rounded-md border border-line bg-ink">
                  <img
                    src={convertFileSrc(shot.path)}
                    alt={shot.name}
                    className="aspect-video w-full cursor-pointer object-cover"
                    onClick={() => setPreview(shot)}
                  />
                  <div className="flex items-center gap-1 px-1.5 py-1">
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted">
                      {shot.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={remote ? "Uploaded" : "Upload to server"}
                      title={remote ? "Uploaded" : "Upload to server"}
                      disabled={isUploading(shot.path) || Boolean(remote) || !canUpload}
                      onClick={() => void uploadOne(shot)}
                    >
                      {uploadIcon(shot.path, "xs")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label="Copy link"
                      disabled={!remote}
                      onClick={() => void copyLink(shot.path)}
                    >
                      <Copy className="size-3" strokeWidth={1.8} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label="Insert into terminal"
                      onClick={() => insertShot(shot)}
                    >
                      <FilePlus2 className="size-3" strokeWidth={1.8} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 text-tomato/90"
                      aria-label="Delete screenshot"
                      disabled={busy === shot.path}
                      onClick={() => void removeShot(shot)}
                    >
                      <Trash2 className="size-3" strokeWidth={1.8} />
                    </Button>
                  </div>
                </div>
              );
            })}
            {shots.length === 0 ? (
              <p className="col-span-3 py-6 text-center text-[11px] text-muted">
                No screenshots yet
              </p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
