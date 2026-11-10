import { create } from "zustand";
import { closeTerminal as closePty, writeTerminal } from "./lib/backend";
import { isLayoutCount, layoutForCount, type LayoutCount } from "./lib/layout";
import { baseName } from "./lib/utils";

export type TerminalKind = "shell" | "agent";
export type WorkspaceKind = "local" | "ssh";

export interface SshTarget {
  command: string;
  password: string;
}

export interface TerminalModel {
  id: string;
  title: string;
  kind: TerminalKind;
  agent?: string;
  cwd: string;
  nonce: number;
}

export interface Workspace {
  id: string;
  name: string;
  kind: WorkspaceKind;
  path: string;
  ssh?: SshTarget;
  layout: LayoutCount;
  terminals: TerminalModel[];
}

export interface WorkspaceSnapshot {
  version: 1;
  activeWorkspaceId: string | null;
  workspaces: Workspace[];
}

interface StoreState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  focusedTerminalId: string | null;
  hydrated: boolean;
  startedIds: string[];
  hydrate: (snapshot: unknown) => void;
  boot: (home: string) => void;
  addWorkspace: (path: string) => void;
  addSshWorkspace: (target: SshTarget, name?: string) => string;
  removeWorkspace: (id: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  startWorkspace: (id: string) => void;
  stopWorkspace: (id: string) => void;
  activateWorkspace: (id: string) => void;
  cycleWorkspace: (direction: number) => void;
  openFolder: (path: string) => void;
  setLayout: (count: LayoutCount, cwd?: string) => void;
  addTerminal: (kind: TerminalKind, agent?: { binary: string; name: string }, cwd?: string) => void;
  runAgent: (binary: string, name: string) => Promise<void>;
  runShell: () => Promise<void>;
  closeTerminal: (id: string) => void;
  focusTerminal: (id: string | null) => void;
}

const newId = () => crypto.randomUUID();
const MAX_PANES = 6;
const KNOWN_AGENTS = new Set(["opencode", "codex", "claude", "gemini"]);

function makeTerminal(cwd: string, number: number): TerminalModel {
  return { id: newId(), title: `Terminal ${number}`, kind: "shell", cwd, nonce: 0 };
}

export function nextTerminalNumber(terminals: TerminalModel[]) {
  const used = new Set(terminals.map((terminal) => terminal.title));
  let number = terminals.length + 1;
  while (used.has(`Terminal ${number}`)) number += 1;
  return number;
}

function withWorkspace(
  workspaces: Workspace[],
  id: string,
  update: (workspace: Workspace) => Workspace,
) {
  return workspaces.map((workspace) => (workspace.id === id ? update(workspace) : workspace));
}

function normalizeSsh(value: unknown): SshTarget | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const command = typeof raw.command === "string" ? raw.command.trim() : "";
  if (!command) return null;
  return {
    command,
    password: typeof raw.password === "string" ? raw.password : "",
  };
}

function normalizeTerminal(value: unknown, cwd: string, index: number): TerminalModel | null {  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const kind: TerminalKind = raw.kind === "agent" ? "agent" : "shell";
  const agent = kind === "agent" && typeof raw.agent === "string" ? raw.agent : undefined;
  if (kind === "agent" && (!agent || !KNOWN_AGENTS.has(agent))) return null;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : newId(),
    title:
      typeof raw.title === "string" && raw.title
        ? raw.title
        : kind === "agent" && agent
          ? agent
          : `Terminal ${index + 1}`,
    kind,
    agent,
    cwd: typeof raw.cwd === "string" && raw.cwd ? raw.cwd : cwd,
    nonce: typeof raw.nonce === "number" ? raw.nonce : 0,
  };
}

export function normalizeSnapshot(snapshot: unknown): WorkspaceSnapshot | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = snapshot as Record<string, unknown>;
  if (!Array.isArray(raw.workspaces)) return null;

  const workspaces: Workspace[] = [];
  const workspaceIds = new Set<string>();
  for (const item of raw.workspaces) {
    if (!item || typeof item !== "object") continue;
    const value = item as Record<string, unknown>;
    const ssh = normalizeSsh(value.ssh);
    const kind: WorkspaceKind = ssh ? "ssh" : "local";
    if (kind === "local" && (typeof value.path !== "string" || !value.path)) continue;
    const path = ssh
      ? typeof value.path === "string" && value.path
        ? value.path
        : ssh.command
      : (value.path as string);
    const terminals = Array.isArray(value.terminals)
      ? value.terminals
          .map((terminal, index) => normalizeTerminal(terminal, path, index))
          .filter((terminal): terminal is TerminalModel => terminal !== null)
          .slice(0, MAX_PANES)
      : [];
    if (terminals.length === 0) terminals.push(makeTerminal(path, 1));
    const terminalIds = new Set<string>();
    for (const terminal of terminals) {
      if (terminalIds.has(terminal.id)) terminal.id = newId();
      terminalIds.add(terminal.id);
    }
    const count = isLayoutCount(value.layout as number) ? (value.layout as LayoutCount) : 1;
    const layout = layoutForCount(Math.min(count, terminals.length));
    let id = typeof value.id === "string" && value.id ? value.id : newId();
    if (workspaceIds.has(id)) id = newId();
    workspaceIds.add(id);
    workspaces.push({
      id,
      name:
        typeof value.name === "string" && value.name ? value.name : baseName(path) || "Workspace",
      kind,
      path,
      ssh: ssh ?? undefined,
      layout,
      terminals: terminals.slice(0, layout),
    });
  }

  if (workspaces.length === 0) return null;
  const requested = typeof raw.activeWorkspaceId === "string" ? raw.activeWorkspaceId : null;
  const active = workspaces.find((workspace) => workspace.id === requested) ?? workspaces[0];
  return { version: 1, activeWorkspaceId: active.id, workspaces };
}

export const useStore = create<StoreState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  focusedTerminalId: null,
  hydrated: false,
  startedIds: [],

  hydrate: (snapshot) => {
    const normalized = normalizeSnapshot(snapshot);
    if (!normalized) return;
    const active = normalized.workspaces.find(
      (workspace) => workspace.id === normalized.activeWorkspaceId,
    );
    set({
      workspaces: normalized.workspaces,
      activeWorkspaceId: normalized.activeWorkspaceId,
      focusedTerminalId: active?.terminals[0]?.id ?? null,
      hydrated: true,
      startedIds: [],
    });
  },

  boot: (home) => {
    const workspace: Workspace = {
      id: newId(),
      name: baseName(home) || "Home",
      kind: "local",
      path: home,
      layout: 1,
      terminals: [makeTerminal(home, 1)],
    };
    set({
      workspaces: [workspace],
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0].id,
      hydrated: true,
      startedIds: [],
    });
  },

  addWorkspace: (path) => {
    const workspace: Workspace = {
      id: newId(),
      name: baseName(path) || "Workspace",
      kind: "local",
      path,
      layout: 1,
      terminals: [makeTerminal(path, 1)],
    };
    set((state) => ({
      workspaces: [...state.workspaces, workspace],
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0].id,
      startedIds: [...state.startedIds.filter((id) => id !== workspace.id), workspace.id],
    }));
  },

  addSshWorkspace: (target, name) => {
    const label = target.command;
    const workspace: Workspace = {
      id: newId(),
      name: name?.trim() || target.command,
      kind: "ssh",
      path: label,
      ssh: target,
      layout: 1,
      terminals: [makeTerminal(label, 1)],
    };
    set((state) => ({
      workspaces: [...state.workspaces, workspace],
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0].id,
      startedIds: [...state.startedIds, workspace.id],
    }));
    return workspace.id;
  },

  removeWorkspace: (id) => {
    const state = get();
    const target = state.workspaces.find((workspace) => workspace.id === id);
    target?.terminals.forEach((terminal) => void closePty(terminal.id).catch(() => {}));
    const workspaces = state.workspaces.filter((workspace) => workspace.id !== id);
    const active =
      state.activeWorkspaceId === id
        ? (workspaces[0]?.id ?? null)
        : state.activeWorkspaceId;
    const activeWorkspace = workspaces.find((workspace) => workspace.id === active);
    set({
      workspaces,
      activeWorkspaceId: active,
      focusedTerminalId: activeWorkspace?.terminals[0]?.id ?? null,
      startedIds: state.startedIds.filter((started) => started !== id),
    });
  },

  startWorkspace: (id) => {
    const workspace = get().workspaces.find((item) => item.id === id);
    if (!workspace) return;
    set((state) => ({
      startedIds: state.startedIds.includes(id) ? state.startedIds : [...state.startedIds, id],
    }));
  },

  renameWorkspace: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((state) => ({
      workspaces: state.workspaces.map((workspace) =>
        workspace.id === id ? { ...workspace, name: trimmed } : workspace,
      ),
    }));
  },

  stopWorkspace: (id) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === id);
    workspace?.terminals.forEach((terminal) => void closePty(terminal.id).catch(() => {}));
    set((current) => ({
      startedIds: current.startedIds.filter((started) => started !== id),
    }));
  },

  activateWorkspace: (id) => {
    const workspace = get().workspaces.find((item) => item.id === id);
    if (!workspace) return;
    set((state) => ({
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0]?.id ?? null,
      startedIds: state.startedIds.includes(id) ? state.startedIds : [...state.startedIds, id],
    }));
  },

  cycleWorkspace: (direction) => {
    const state = get();
    if (state.startedIds.length < 2) return;
    const current = state.activeWorkspaceId ?? "";
    const index = state.startedIds.indexOf(current);
    const next =
      state.startedIds[
        (index + (direction < 0 ? -1 : 1) + state.startedIds.length) % state.startedIds.length
      ];
    if (next && next !== current) state.activateWorkspace(next);
  },

  openFolder: (path) => {
    const state = get();
    const existing = state.workspaces.find((workspace) => workspace.path === path);
    if (existing) {
      set((current) => ({
        activeWorkspaceId: existing.id,
        focusedTerminalId: existing.terminals[0]?.id ?? null,
        startedIds: current.startedIds.includes(existing.id)
          ? current.startedIds
          : [...current.startedIds, existing.id],
      }));
      return;
    }
    get().addWorkspace(path);
  },

  setLayout: (count, cwd) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace) return;
    const next = layoutForCount(count);
    const removed = workspace.terminals.slice(next);
    removed.forEach((terminal) => void closePty(terminal.id).catch(() => {}));
    const terminals = workspace.terminals.slice(0, next);
    let number = nextTerminalNumber(terminals);
    for (let index = terminals.length; index < next; index += 1) {
      terminals.push(makeTerminal(cwd ?? workspace.path, number));
      number += 1;
    }
    const focused = terminals.some((terminal) => terminal.id === state.focusedTerminalId)
      ? state.focusedTerminalId
      : (terminals[0]?.id ?? null);
    set({
      workspaces: withWorkspace(state.workspaces, workspace.id, (item) => ({
        ...item,
        layout: next,
        terminals,
      })),
      focusedTerminalId: focused,
    });
  },

  addTerminal: (kind, agent, cwd) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace || workspace.terminals.length >= MAX_PANES) return;
    if (kind === "agent" && !agent) return;
    const nextCount = layoutForCount(workspace.terminals.length + 1);
    const terminal: TerminalModel =
      kind === "agent" && agent
        ? {
            id: newId(),
            title: agent.name,
            kind: "agent",
            agent: agent.binary,
            cwd: cwd ?? workspace.path,
            nonce: 0,
          }
        : makeTerminal(cwd ?? workspace.path, nextTerminalNumber(workspace.terminals));
    set({
      workspaces: withWorkspace(state.workspaces, workspace.id, (item) => ({
        ...item,
        layout: nextCount,
        terminals: [...item.terminals, terminal],
      })),
      focusedTerminalId: terminal.id,
    });
  },

  runAgent: async (binary, name) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace) return;
    const targetId = workspace.terminals.some(
      (terminal) => terminal.id === state.focusedTerminalId,
    )
      ? state.focusedTerminalId
      : (workspace.terminals[0]?.id ?? null);
    if (!targetId) return;
    if (workspace.kind === "ssh") {
      // Remote shell already owns the PTY, so type the agent into it instead of respawning.
      await writeTerminal(targetId, `${binary}\r`).catch(() => {});
      set((current) => ({
        workspaces: withWorkspace(current.workspaces, workspace.id, (item) => ({
          ...item,
          terminals: item.terminals.map((terminal) =>
            terminal.id === targetId ? { ...terminal, kind: "agent", agent: binary, title: name } : terminal,
          ),
        })),
        focusedTerminalId: targetId,
      }));
      return;
    }
    await closePty(targetId).catch(() => {});
    set((current) => ({
      workspaces: withWorkspace(current.workspaces, workspace.id, (item) => ({
        ...item,
        terminals: item.terminals.map((terminal) =>
          terminal.id === targetId
            ? {
                ...terminal,
                kind: "agent",
                agent: binary,
                title: name,
                nonce: terminal.nonce + 1,
              }
            : terminal,
        ),
      })),
      focusedTerminalId: targetId,
    }));
  },

  runShell: async () => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace) return;
    const targetId = workspace.terminals.some(
      (terminal) => terminal.id === state.focusedTerminalId,
    )
      ? state.focusedTerminalId
      : (workspace.terminals[0]?.id ?? null);
    if (!targetId) return;
    if (workspace.kind === "ssh") {
      await writeTerminal(targetId, "\u0003").catch(() => {});
      set((current) => ({
        workspaces: withWorkspace(current.workspaces, workspace.id, (item) => ({
          ...item,
          terminals: item.terminals.map((terminal) =>
            terminal.id === targetId
              ? { ...terminal, kind: "shell", agent: undefined, title: `Terminal ${nextTerminalNumber(item.terminals.filter((t) => t.id !== targetId))}` }
              : terminal,
          ),
        })),
        focusedTerminalId: targetId,
      }));
      return;
    }
    await closePty(targetId).catch(() => {});
    set((current) => ({
      workspaces: withWorkspace(current.workspaces, workspace.id, (item) => {
        const others = item.terminals.filter((terminal) => terminal.id !== targetId);
        return {
          ...item,
          terminals: item.terminals.map((terminal) =>
            terminal.id === targetId
              ? {
                  ...terminal,
                  kind: "shell",
                  agent: undefined,
                  title: `Terminal ${nextTerminalNumber(others)}`,
                  nonce: terminal.nonce + 1,
                }
              : terminal,
          ),
        };
      }),
      focusedTerminalId: targetId,
    }));
  },

  closeTerminal: (id) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace) return;
    void closePty(id).catch(() => {});
    let terminals = workspace.terminals.filter((terminal) => terminal.id !== id);
    if (terminals.length === 0) terminals = [makeTerminal(workspace.path, 1)];
    const layout = layoutForCount(terminals.length);
    set({
      workspaces: withWorkspace(state.workspaces, workspace.id, (item) => ({
        ...item,
        layout,
        terminals,
      })),
      focusedTerminalId:
        state.focusedTerminalId === id
          ? (terminals[0]?.id ?? null)
          : state.focusedTerminalId,
    });
  },

  focusTerminal: (id) => set({ focusedTerminalId: id }),
}));
