import { FolderOpen, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { pickWorkspaceFolder } from "../lib/workspace-picker";
import { useStore } from "../store";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

const input =
  "h-8 w-full rounded-md border border-line bg-ink px-2.5 text-xs text-fg outline-none placeholder:text-muted/50 focus:border-tomato/60";

export function AddWorkspaceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const addWorkspace = useStore((state) => state.addWorkspace);
  const addSshWorkspace = useStore((state) => state.addSshWorkspace);
  const [mode, setMode] = useState<"choose" | "ssh">("choose");
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("22");
  const [user, setUser] = useState("root");
  const [command, setCommand] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) return;
    setMode("choose");
    setName("");
    setHost("");
    setPort("22");
    setUser("root");
    setCommand("");
    setError("");
  }, [open]);

  const pickFolder = async () => {
    const path = await pickWorkspaceFolder().catch(() => null);
    if (!path) return;
    addWorkspace(path);
    onOpenChange(false);
  };

  const connect = () => {
    if (!host.trim()) {
      setError("Host is required.");
      return;
    }
    if (!user.trim()) {
      setError("User is required.");
      return;
    }
    const numericPort = Number(port);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      setError("Port must be between 1 and 65535.");
      return;
    }
    addSshWorkspace(
      { host: host.trim(), port: numericPort, user: user.trim() },
      name.trim() || undefined,
      command.trim() || undefined,
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogTitle>Add workspace</DialogTitle>
        {mode === "choose" ? (
          <>
            <DialogDescription>Open a local folder or connect to a server.</DialogDescription>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void pickFolder()}
                className="flex flex-col items-start gap-2 rounded-lg border border-line bg-ink p-3 text-left transition-colors duration-150 hover:border-tomato/50"
              >
                <FolderOpen className="size-4 text-muted" strokeWidth={1.8} />
                <span className="text-xs font-medium text-fg">Local folder</span>
                <span className="text-[11px] leading-snug text-muted">
                  Terminal on this computer
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMode("ssh")}
                className="flex flex-col items-start gap-2 rounded-lg border border-line bg-ink p-3 text-left transition-colors duration-150 hover:border-tomato/50"
              >
                <Server className="size-4 text-muted" strokeWidth={1.8} />
                <span className="text-xs font-medium text-fg">SSH server</span>
                <span className="text-[11px] leading-snug text-muted">
                  Terminal on a remote machine
                </span>
              </button>
            </div>
          </>
        ) : (
          <>
            <DialogDescription>
              You will be asked for the password when the terminal opens. The agent runs on the
              server, inside this shell.
            </DialogDescription>
            <div className="mt-4 grid grid-cols-[1fr_88px] gap-2">
              <Field label="Host or IP">
                <input
                  autoFocus
                  value={host}
                  onChange={(event) => setHost(event.target.value)}
                  placeholder="187.127.177.102"
                  spellCheck={false}
                  className={input}
                />
              </Field>
              <Field label="Port">
                <input
                  value={port}
                  onChange={(event) => setPort(event.target.value)}
                  inputMode="numeric"
                  className={input}
                />
              </Field>
              <Field label="User">
                <input
                  value={user}
                  onChange={(event) => setUser(event.target.value)}
                  spellCheck={false}
                  className={input}
                />
              </Field>
              <div className="col-span-2">
                <Field label="Start command (optional)">
                  <input
                    value={command}
                    onChange={(event) => setCommand(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") connect();
                    }}
                    placeholder="opencode"
                    spellCheck={false}
                    className={input}
                  />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Name (optional)">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={host || "Server"}
                    className={input}
                  />
                </Field>
              </div>
            </div>
            {error ? <p className="pt-2 text-[11px] text-tomato">{error}</p> : null}
            <div className="mt-5 flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => setMode("choose")}>
                Back
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" onClick={connect}>
                  Connect
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.12em] text-muted/70">{label}</span>
      {children}
    </label>
  );
}
