import { FolderPlus } from "lucide-react";
import { useState } from "react";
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
