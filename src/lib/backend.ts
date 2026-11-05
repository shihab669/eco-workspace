import { Channel, invoke } from "@tauri-apps/api/core";

export interface Agent {
  id: string;
  name: string;
  binary: string;
  available: boolean;
}

export interface Screenshot {
  path: string;
  name: string;
}

export interface TerminalSpec {
  cwd: string;
  shell?: string;
  command?: string;
}

export function detectAgents() {
  return invoke<Agent[]>("detect_agents");
}

export function homeDir() {
  return invoke<string>("home_dir");
}

export function launchDir() {
  return invoke<string | null>("launch_dir");
}

export function listScreenshots(limit = 3) {
  return invoke<Screenshot[]>("list_screenshots", { limit });
}

export function loadWorkspace() {
  return invoke<unknown | null>("load_workspace");
}

export function saveWorkspace(snapshot: unknown) {
  return invoke<void>("save_workspace", { snapshot });
}

export function createTerminal(
  id: string,
  spec: TerminalSpec,
  cols: number,
  rows: number,
  onOutput: Channel<string>,
) {
  return invoke<void>("create_terminal", { id, spec, cols, rows, onOutput });
}

export interface AttachResult {
  snapshot: string;
  running: boolean;
}

export function attachTerminal(id: string, onOutput: Channel<string>) {
  return invoke<AttachResult>("attach_terminal", { id, onOutput });
}

export function detachTerminal(id: string) {
  return invoke<void>("detach_terminal", { id });
}

export function writeTerminal(id: string, data: string) {
  return invoke<void>("write_terminal", { id, data });
}

export function resizeTerminal(id: string, cols: number, rows: number) {
  return invoke<void>("resize_terminal", { id, cols, rows });
}

export function closeTerminal(id: string) {
  return invoke<void>("close_terminal", { id });
}
