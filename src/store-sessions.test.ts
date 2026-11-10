import { beforeEach, describe, expect, it, vi } from "vitest";

const closeTerminal = vi.fn().mockResolvedValue(undefined);
const writeTerminal = vi.fn().mockResolvedValue(undefined);

vi.mock("./lib/backend", () => ({
  closeTerminal: (...args: unknown[]) => closeTerminal(...args),
  writeTerminal: (...args: unknown[]) => writeTerminal(...args),
}));

import { useStore } from "./store";

const snapshot = {
  activeWorkspaceId: "a",
  workspaces: [
    {
      id: "a",
      path: "/tmp/a",
      name: "A",
      layout: 1,
      terminals: [{ id: "t1", title: "Terminal 1", kind: "shell", cwd: "/tmp/a" }],
    },
    {
      id: "b",
      path: "/tmp/b",
      name: "B",
      layout: 1,
      terminals: [{ id: "t2", title: "Terminal 1", kind: "shell", cwd: "/tmp/b" }],
    },
  ],
};

describe("workspace start and stop", () => {
  beforeEach(() => {
    closeTerminal.mockClear();
    useStore.getState().hydrate(snapshot);
  });

  it("starts with every workspace stopped", () => {
    expect(useStore.getState().startedIds).toEqual([]);
  });

  it("starts a workspace when it is activated", () => {
    useStore.getState().activateWorkspace("b");
    expect(useStore.getState().startedIds).toEqual(["b"]);
    expect(useStore.getState().activeWorkspaceId).toBe("b");
  });

  it("stops a workspace and closes its terminals", () => {
    useStore.getState().activateWorkspace("b");
    useStore.getState().stopWorkspace("b");
    expect(useStore.getState().startedIds).toEqual([]);
    expect(closeTerminal).toHaveBeenCalledWith("t2");
  });

  it("does not duplicate a started workspace", () => {
    useStore.getState().activateWorkspace("a");
    useStore.getState().activateWorkspace("a");
    expect(useStore.getState().startedIds).toEqual(["a"]);
  });

  it("cycles only started workspaces", () => {
    useStore.getState().activateWorkspace("a");
    useStore.getState().activateWorkspace("b");
    useStore.getState().activateWorkspace("a");
    expect(useStore.getState().startedIds).toEqual(["a", "b"]);

    useStore.getState().cycleWorkspace(1);
    expect(useStore.getState().activeWorkspaceId).toBe("b");
    useStore.getState().cycleWorkspace(1);
    expect(useStore.getState().activeWorkspaceId).toBe("a");
    useStore.getState().cycleWorkspace(-1);
    expect(useStore.getState().activeWorkspaceId).toBe("b");
  });

  it("ignores cycle when no other workspace is running", () => {
    useStore.getState().activateWorkspace("a");
    useStore.getState().cycleWorkspace(1);
    expect(useStore.getState().activeWorkspaceId).toBe("a");
    useStore.getState().stopWorkspace("a");
    useStore.getState().cycleWorkspace(1);
    expect(useStore.getState().activeWorkspaceId).toBe("a");
  });
});
