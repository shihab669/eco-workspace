import { open } from "@tauri-apps/plugin-dialog";

export async function pickWorkspaceFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Add workspace",
  });
  return typeof selected === "string" ? selected : null;
}
