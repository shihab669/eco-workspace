import { readImage } from "@tauri-apps/plugin-clipboard-manager";
import {
  deleteAllRemoteScreenshots,
  deleteRemoteScreenshot,
  deleteScreenshot,
  uploadScreenshotBase64,
  uploadScreenshotFile,
  type ShotsTarget,
} from "./backend";
import { useStore } from "../store";
import { parseSshCommand } from "./ssh-command";

const STORE_KEY = "ecox.shots.v1";

// Hosts that serve /ecox-shots. Other servers are not screenshot targets.
const SHOTS_HOSTS = ["187.127.177.102", "assignment.shihabuddin.me"];
const SHOTS_BASE_URL = "http://187.127.177.102/ecox-shots";
const LEGACY_SHOTS_BASE_URL = "https://assignment.shihabuddin.me/ecox-shots";

export interface RemoteShot {
  name: string;
  url: string;
}

type ShotMap = Record<string, RemoteShot>;

function readMap(): ShotMap {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const map = JSON.parse(raw) as ShotMap;
    // Old uploads pointed at the expired domain; rewrite saved links to the direct IP.
    for (const shot of Object.values(map)) {
      if (shot?.url?.startsWith(LEGACY_SHOTS_BASE_URL)) {
        shot.url = SHOTS_BASE_URL + shot.url.slice(LEGACY_SHOTS_BASE_URL.length);
      }
    }
    return map;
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

export function shotsTarget(): ShotsTarget | null {
  const state = useStore.getState();
  const active = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
  const candidates = [
    ...(active?.kind === "ssh" ? [active] : []),
    ...state.workspaces.filter((item) => item.kind === "ssh" && item.id !== active?.id),
  ];
  for (const workspace of candidates) {
    if (!workspace.ssh) continue;
    const parsed = parseSshCommand(workspace.ssh.command);
    if (!parsed) continue;
    // Only the one server that serves the public screenshot directory.
    if (!SHOTS_HOSTS.includes(parsed.host)) continue;
    return { conn: { ...parsed, password: workspace.ssh.password } };
  }
  return null;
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

export async function deleteAllRemoteShots(): Promise<void> {
  const target = shotsTarget();
  if (target) await deleteAllRemoteScreenshots(target);
  writeMap({});
}
