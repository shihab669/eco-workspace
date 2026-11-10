import { readImage } from "@tauri-apps/plugin-clipboard-manager";
import { deleteRemoteScreenshot, deleteScreenshot, uploadScreenshotBase64, uploadScreenshotFile, type ShotsTarget } from "./backend";
import { useStore, type SshTarget } from "../store";
import { parseSshCommand } from "./ssh-command";

const STORE_KEY = "ecox.shots.v1";

export interface RemoteShot {
  name: string;
  url: string;
}

type ShotMap = Record<string, RemoteShot>;

function readMap(): ShotMap {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as ShotMap) : {};
  } catch {
    return {};
  }
}

function writeMap(map: ShotMap) {
  window.localStorage.setItem(STORE_KEY, JSON.stringify(map));
}

export function remoteShot(path: string): RemoteShot | null {
  return readMap()[path] ?? null;
}

export function allRemoteShots(): ShotMap {
  return readMap();
}

export function sshConn(): SshTarget | null {
  const found = sshWorkspace();
  return found?.ssh ?? null;
}

function sshWorkspace() {
  const state = useStore.getState();
  const active = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
  if (active?.kind === "ssh" && active.ssh) return active;
  return state.workspaces.find((item) => item.kind === "ssh" && item.ssh) ?? null;
}

export function shotsTarget(): ShotsTarget | null {
  const workspace = sshWorkspace();
  if (!workspace?.ssh) return null;
  const parsed = parseSshCommand(workspace.ssh.command);
  if (!parsed) return null;
  return { conn: { ...parsed, password: workspace.ssh.password } };
}

export function shotName(extension = "png") {
  return `ecox-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
}

export async function uploadShot(path: string): Promise<RemoteShot | null> {
  const target = shotsTarget();
  if (!target) return null;
  const existing = readMap()[path];
  if (existing) return existing;
  const extension = path.split(".").pop()?.toLowerCase() || "png";
  const name = shotName(extension === "jpeg" ? "jpg" : extension);
  const url = await uploadScreenshotFile(target, path, name);
  const shot = { name, url };
  const map = readMap();
  map[path] = shot;
  writeMap(map);
  return shot;
}

export async function uploadClipboardImage(): Promise<RemoteShot | null> {
  const target = shotsTarget();
  if (!target) return null;
  const image = await readImage();
  try {
    const { width, height } = await image.size();
    const rgba = await image.rgba();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const name = shotName("png");
    const url = await uploadScreenshotBase64(target, name, base64);
    return { name, url };
  } finally {
    await image.close().catch(() => {});
  }
}

export async function deleteShot(path: string): Promise<void> {
  const shot = readMap()[path];
  const target = shotsTarget();
  if (shot && target) {
    await deleteRemoteScreenshot(target, shot.name).catch(() => {});
  }
  await deleteScreenshot(path).catch(() => {});
  const map = readMap();
  delete map[path];
  writeMap(map);
}
