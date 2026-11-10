import { describe, expect, it } from "vitest";
import { workspaceBusy } from "./activity";
import type { Workspace } from "../store";

const workspace = (kind: "local" | "ssh"): Workspace => ({
  id: "w",
  name: "w",
  kind,
  path: "/tmp",
  layout: 2,
  terminals: [
    { id: "a", title: "A", kind: "shell", cwd: "/tmp", nonce: 0 },
    { id: "b", title: "B", kind: "agent", agent: "opencode", cwd: "/tmp", nonce: 0 },
  ],
});

const activity = (id: string, running: boolean, busy: boolean) => ({
  [id]: { id, running, busy },
});

describe("workspaceBusy", () => {
  it("uses the foreground process for local panes", () => {
    expect(workspaceBusy(workspace("local"), activity("a", true, true))).toBe(true);
    expect(workspaceBusy(workspace("local"), activity("a", true, false))).toBe(false);
  });

  it("only counts a running agent for ssh panes", () => {
    expect(workspaceBusy(workspace("ssh"), activity("a", true, true))).toBe(false);
    expect(workspaceBusy(workspace("ssh"), activity("b", true, false))).toBe(true);
    expect(workspaceBusy(workspace("ssh"), activity("b", false, true))).toBe(false);
  });
});
