import { create } from "zustand";
import { closeTerminal as closePty } from "./lib/backend";
import { isLayoutCount, layoutForCount, type LayoutCount } from "./lib/layout";
import { baseName } from "./lib/utils";

export type TerminalKind = "shell" | "agent";

export interface TerminalModel {
  id: string;
  title: string;
  kind: TerminalKind;
  agent?: string;
  cwd: string;
}

export interface Workspace {
  id: string;
  name: string;
  path: string;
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
  hydrate: (snapshot: unknown) => void;
  boot: (home: string) => void;
  addWorkspace: (path: string) => void;
  removeWorkspace: (id: string) => void;
  activateWorkspace: (id: string) => void;
  setLayout: (count: LayoutCount) => void;
  addTerminal: (kind: TerminalKind, agent?: { binary: string; name: string }) => void;
  closeTerminal: (id: string) => void;
  focusTerminal: (id: string | null) => void;
}

const newId = () => crypto.randomUUID();
const MAX_PANES = 6;

function makeTerminal(cwd: string, number: number): TerminalModel {
  return { id: newId(), title: `Terminal ${number}`, kind: "shell", cwd };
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

function normalizeTerminal(value: unknown, cwd: string, index: number): TerminalModel | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const kind: TerminalKind = raw.kind === "agent" ? "agent" : "shell";
  const agent = kind === "agent" && typeof raw.agent === "string" ? raw.agent : undefined;
  if (kind === "agent" && !agent) return null;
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
  };
}

function normalize(snapshot: unknown): WorkspaceSnapshot | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const raw = snapshot as Record<string, unknown>;
  if (!Array.isArray(raw.workspaces)) return null;

  const workspaces: Workspace[] = [];
  for (const item of raw.workspaces) {
    if (!item || typeof item !== "object") continue;
    const value = item as Record<string, unknown>;
    if (typeof value.path !== "string" || !value.path) continue;
    const path = value.path;
    const terminals = Array.isArray(value.terminals)
      ? value.terminals
          .map((terminal, index) => normalizeTerminal(terminal, path, index))
          .filter((terminal): terminal is TerminalModel => terminal !== null)
          .slice(0, MAX_PANES)
      : [];
    if (terminals.length === 0) terminals.push(makeTerminal(path, 1));
    const count = isLayoutCount(value.layout as number) ? (value.layout as LayoutCount) : 1;
    const layout = layoutForCount(Math.min(count, terminals.length));
    workspaces.push({
      id: typeof value.id === "string" && value.id ? value.id : newId(),
      name:
        typeof value.name === "string" && value.name ? value.name : baseName(path) || "Workspace",
      path,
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

  hydrate: (snapshot) => {
    const normalized = normalize(snapshot);
    if (!normalized) return;
    const active = normalized.workspaces.find(
      (workspace) => workspace.id === normalized.activeWorkspaceId,
    );
    set({
      workspaces: normalized.workspaces,
      activeWorkspaceId: normalized.activeWorkspaceId,
      focusedTerminalId: active?.terminals[0]?.id ?? null,
      hydrated: true,
    });
  },

  boot: (home) => {
    const workspace: Workspace = {
      id: newId(),
      name: baseName(home) || "Home",
      path: home,
      layout: 1,
      terminals: [makeTerminal(home, 1)],
    };
    set({
      workspaces: [workspace],
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0].id,
      hydrated: true,
    });
  },

  addWorkspace: (path) => {
    const workspace: Workspace = {
      id: newId(),
      name: baseName(path) || "Workspace",
      path,
      layout: 1,
      terminals: [makeTerminal(path, 1)],
    };
    set((state) => ({
      workspaces: [...state.workspaces, workspace],
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0].id,
    }));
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
    });
  },

  activateWorkspace: (id) => {
    const workspace = get().workspaces.find((item) => item.id === id);
    if (!workspace) return;
    set({
      activeWorkspaceId: workspace.id,
      focusedTerminalId: workspace.terminals[0]?.id ?? null,
    });
  },

  setLayout: (count) => {
    const state = get();
    const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    if (!workspace) return;
    const next = layoutForCount(count);
    const removed = workspace.terminals.slice(next);
    removed.forEach((terminal) => void closePty(terminal.id).catch(() => {}));
    const terminals = workspace.terminals.slice(0, next);
    let number = nextTerminalNumber(terminals);
    for (let index = terminals.length; index < next; index += 1) {
      terminals.push(makeTerminal(workspace.path, number));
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

  addTerminal: (kind, agent) => {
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
            cwd: workspace.path,
          }
        : makeTerminal(workspace.path, nextTerminalNumber(workspace.terminals));
    set({
      workspaces: withWorkspace(state.workspaces, workspace.id, (item) => ({
        ...item,
        layout: nextCount,
        terminals: [...item.terminals, terminal],
      })),
      focusedTerminalId: terminal.id,
    });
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
