import { FolderPlus } from "lucide-react";
import { pickWorkspaceFolder } from "../lib/workspace-picker";
import { useStore } from "../store";
import { Button } from "./ui/button";

export function EmptyState() {
  const addWorkspace = useStore((state) => state.addWorkspace);

  const onAdd = async () => {
    const path = await pickWorkspaceFolder().catch(() => null);
    if (path) addWorkspace(path);
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <div className="grid size-12 place-items-center rounded-xl border border-line bg-panel text-lg font-bold text-fg">
        X
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-fg">No workspace open</p>
        <p className="pt-1 text-xs text-muted">Choose a folder to start a terminal.</p>
      </div>
      <Button variant="primary" size="sm" onClick={() => void onAdd()}>
        <FolderPlus className="size-3.5" strokeWidth={1.8} />
        Add workspace
      </Button>
    </div>
  );
}
