const secrets = new Map<string, string>();

export const SSH_SECRET_EVENT = "ecox:ssh-secret";

export function getSshPassword(workspaceId: string) {
  return secrets.get(workspaceId) ?? "";
}

export function setSshPassword(workspaceId: string, password: string) {
  secrets.set(workspaceId, password);
  window.dispatchEvent(new CustomEvent(SSH_SECRET_EVENT, { detail: workspaceId }));
}

export function clearSshPassword(workspaceId: string) {
  secrets.delete(workspaceId);
}
