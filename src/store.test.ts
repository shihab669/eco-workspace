import { describe, expect, it } from "vitest";
import { nextTerminalNumber, normalizeSnapshot, type TerminalModel } from "./store";

const terminal = (title: string): TerminalModel => ({
  id: title,
  title,
  kind: "shell",
  cwd: "/",
  nonce: 0,
});

describe("nextTerminalNumber", () => {
  it("does not reuse a title after a lower pane closed", () => {
    const terminals = ["Terminal 2", "Terminal 3", "Terminal 4"].map(terminal);
    expect(nextTerminalNumber(terminals)).toBe(5);
  });

  it("starts at one on an empty workspace", () => {
    expect(nextTerminalNumber([])).toBe(1);
  });

  it("skips agent titles that look like terminal names", () => {
    expect(nextTerminalNumber([terminal("Terminal 1"), terminal("Terminal 2")])).toBe(3);
  });
});

describe("normalizeSnapshot", () => {
  it("rejects unusable snapshots", () => {
    expect(normalizeSnapshot(null)).toBeNull();
    expect(normalizeSnapshot({})).toBeNull();
    expect(normalizeSnapshot({ workspaces: [] })).toBeNull();
  });

  it("keeps one shell when a workspace has no usable terminals", () => {
    const normalized = normalizeSnapshot({
      workspaces: [{ id: "w", path: "/tmp", layout: 4, terminals: [] }],
    });
    expect(normalized?.workspaces[0].terminals).toHaveLength(1);
    expect(normalized?.workspaces[0].layout).toBe(1);
  });

  it("clamps layout, drops unknown agents and dedupes terminal ids", () => {    const normalized = normalizeSnapshot({
      activeWorkspaceId: "missing",
      workspaces: [
        {
          id: "w",
          path: "/tmp",
          name: "T",
          layout: 6,
          terminals: [
            { id: "same", title: "One", kind: "shell", cwd: "/tmp" },
            { id: "same", title: "Two", kind: "shell", cwd: "/tmp" },
            { id: "bad", title: "Agent", kind: "agent", agent: "rm -rf /", cwd: "/tmp" },
          ],
        },
      ],
    });
    const workspace = normalized?.workspaces[0];
    expect(workspace?.layout).toBe(2);
    expect(workspace?.terminals).toHaveLength(2);
    expect(new Set(workspace?.terminals.map((item) => item.id)).size).toBe(2);
    expect(normalized?.activeWorkspaceId).toBe("w");
  });

  it("keeps a legacy local workspace loading", () => {
    const normalized = normalizeSnapshot({
      workspaces: [{ id: "old", path: "/tmp/legacy", layout: 1 }],
    });
    const workspace = normalized?.workspaces[0];
    expect(workspace?.kind).toBe("local");
    expect(workspace?.ssh).toBeUndefined();
    expect(workspace?.path).toBe("/tmp/legacy");
  });

  it("restores an ssh workspace with connection details", () => {
    const normalized = normalizeSnapshot({
      workspaces: [
        {
          id: "remote",
          path: "root@10.0.0.5",
          layout: 1,
          ssh: { host: "10.0.0.5", port: 2222, user: "deploy", password: "secret" },
        },
      ],
    });
    const workspace = normalized?.workspaces[0];
    expect(workspace?.kind).toBe("ssh");
    expect(workspace?.ssh).toEqual({
      host: "10.0.0.5",
      port: 2222,
      user: "deploy",
    });
    expect(workspace?.sshCommand).toBeUndefined();
  });

  it("drops ssh details that have no host and falls back to a local workspace", () => {
    const normalized = normalizeSnapshot({
      workspaces: [{ id: "w", path: "/tmp", layout: 1, ssh: { host: "  " } }],
    });
    expect(normalized?.workspaces[0].kind).toBe("local");
  });

  it("keeps the ssh start command and never stores a password", () => {
    const normalized = normalizeSnapshot({
      workspaces: [
        {
          id: "w",
          path: "root@host",
          layout: 1,
          ssh: { host: "host", user: "root", password: "leaked" },
          sshCommand: "  opencode  ",
        },
      ],
    });
    const workspace = normalized?.workspaces[0];
    expect(workspace?.sshCommand).toBe("opencode");
    expect(workspace?.ssh).not.toHaveProperty("password");
    expect(JSON.stringify(workspace)).not.toContain("leaked");
  });
});
