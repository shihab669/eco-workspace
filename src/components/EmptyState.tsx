import { FolderPlus, Play } from "lucide-react";
import { useState } from "react";
import { useStore } from "../store";
import { AddWorkspaceDialog } from "./AddWorkspaceDialog";
import { Button } from "./ui/button";

export function EmptyState() {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div className="grid size-12 place-items-center rounded-xl border border-line bg-panel text-lg font-bold text-fg">
        X
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-fg">No workspace open</p>
        <p className="pt-1 text-xs text-muted">Choose a folder or connect to a server.</p>
      </div>
      <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
        <FolderPlus className="size-3.5" strokeWidth={1.8} />
        Add workspace
      </Button>
      <AddWorkspaceDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}

export function StartState() {
  const workspace = useStore((state) =>
    state.workspaces.find((item) => item.id === state.activeWorkspaceId),
  );
  const startWorkspace = useStore((state) => state.startWorkspace);
  if (!workspace) return null;

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink">
      <div className="grid size-10 place-items-center rounded-lg border border-line bg-panel">
        <Play className="size-4 text-muted" strokeWidth={1.8} />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-fg">Workspace stopped</p>
        <p className="pt-1 text-xs text-muted">Start it to open the terminals again.</p>
      </div>
      <Button variant="primary" size="sm" onClick={() => startWorkspace(workspace.id)}>
        <Play className="size-3.5" strokeWidth={1.8} />
        Start workspace
      </Button>
    </div>
  );
}
