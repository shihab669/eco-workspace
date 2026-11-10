import type { TerminalActivity } from "./backend";
import type { Workspace } from "../store";

export type ActivityMap = Record<string, TerminalActivity>;

export function workspaceBusy(workspace: Workspace, activity: ActivityMap) {
  return workspace.terminals.some((terminal) =>
    workspace.kind === "ssh"
      ? terminal.kind === "agent" && Boolean(activity[terminal.id]?.running)
      : Boolean(activity[terminal.id]?.busy),
  );
}
