import { gridStyle, gridTemplate } from "../lib/layout";
import { useStore } from "../store";
import { TerminalPane } from "./TerminalPane";

export function TerminalGrid() {
  const workspace = useStore((state) =>
    state.workspaces.find((item) => item.id === state.activeWorkspaceId),
  );
  const focusedTerminalId = useStore((state) => state.focusedTerminalId);
  if (!workspace) return null;

  return (
    <div className="grid h-full min-h-0 w-full gap-2 p-2" style={gridTemplate(workspace.layout)}>
      {workspace.terminals.map((terminal, index) => (
        <div key={terminal.id} className="min-h-0 min-w-0" style={gridStyle(workspace.layout, index)}>
          <TerminalPane terminal={terminal} focused={focusedTerminalId === terminal.id} />
        </div>
      ))}
    </div>
  );
}
