import { listen } from "@tauri-apps/api/event";
import { Channel } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as XTerm } from "@xterm/xterm";
import { Bot, RotateCcw, SquareTerminal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  attachTerminal,
  closeTerminal,
  createTerminal,
  detachTerminal,
  resizeTerminal,
  writeTerminal,
} from "../lib/backend";
import { cn, shellQuote } from "../lib/utils";
import { uploadClipboardImage, uploadShot } from "../lib/shots";
import { useStore, type SshTarget, type TerminalModel } from "../store";
import { getSshPassword, setSshPassword, SSH_SECRET_EVENT } from "../lib/ssh-secrets";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

const THEME = {
  background: "#0B0B0D",
  foreground: "#E8E8EA",
  cursor: "#F5F5F5",
  cursorAccent: "#0B0B0D",
  selectionBackground: "#32323A",
  black: "#1A1A1F",
  red: "#E06C75",
  green: "#98C379",
  yellow: "#E5C07B",
  blue: "#61AFEF",
  magenta: "#C678DD",
  cyan: "#56B6C2",
  white: "#D7DAE0",
  brightBlack: "#5C6370",
  brightRed: "#EF7A85",
  brightGreen: "#A9D48A",
  brightYellow: "#F0CD8C",
  brightBlue: "#7FC1F5",
  brightMagenta: "#D79BE5",
  brightCyan: "#6FCAD5",
  brightWhite: "#F4F4F5",
};

type Status = "starting" | "running" | "exited" | "error";

export function TerminalPane({
  terminal,
  focused,
  visible,
  workspaceId,
  ssh,
  sshCommand,
}: {
  terminal: TerminalModel;
  focused: boolean;
  visible: boolean;
  workspaceId: string;
  ssh?: SshTarget;
  sshCommand?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const applyRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [password, setPassword] = useState(() => getSshPassword(workspaceId));
  const [draft, setDraft] = useState("");
  const [authError, setAuthError] = useState("");
  const focusTerminal = useStore((state) => state.focusTerminal);
  const closePane = useStore((state) => state.closeTerminal);

  useEffect(() => {
    if (focused) termRef.current?.focus();
  }, [focused]);

  useEffect(() => {
    const onSecret = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== workspaceId) return;
      const next = getSshPassword(workspaceId);
      if (!next) return;
      setPassword(next);
      setGeneration((value) => value + 1);
    };
    window.addEventListener(SSH_SECRET_EVENT, onSecret);
    return () => window.removeEventListener(SSH_SECRET_EVENT, onSecret);
  }, [workspaceId]);

  useEffect(() => {
    if (!visible) return;
    const frame = window.requestAnimationFrame(() => {
      try {
        fitRef.current?.fit();
      } catch {
        // hidden panes report zero size
      }
      applyRef.current?.();
      if (useStore.getState().focusedTerminalId === terminal.id) termRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visible, terminal.id]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (ssh && !password) return;

    const term = new XTerm({
      fontFamily:
        '"JetBrains Mono Variable", "Noto Sans Mono", "DejaVu Sans Mono", "Noto Sans Mono CJK SC", "Noto Sans Symbols 2", "Noto Sans Bengali", "Noto Sans Devanagari", "Noto Sans Arabic", "Noto Color Emoji", monospace',
      fontSize: 13,
      lineHeight: 1,
      letterSpacing: 0,
      scrollback: 5000,
      cursorBlink: false,
      cursorStyle: "block",
      allowTransparency: false,
      drawBoldTextInBrightColors: true,
      customGlyphs: true,
      theme: THEME,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.loadAddon(
      new WebLinksAddon((event, uri) => {
        event.preventDefault();
        void openUrl(uri).catch(() => {});
      }),
    );
    term.open(host);
    termRef.current = term;
    fitRef.current = fit;

    const insertShot = async (path: string) => {
      let value = shellQuote(path);
      if (ssh) {
        const shot = await uploadShot(path).catch(() => null);
        if (!shot) return;
        value = shot.url;
      }
      if (disposed) return;
      term.paste(`${value} `);
      term.focus();
    };

    let disposed = false;
    let frame = 0;
    let lastCols = 0;
    let lastRows = 0;

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown" || !event.ctrlKey || !event.shiftKey) return true;
      const key = event.key.toLowerCase();
      if (key === "v") {
        event.preventDefault();
        void (async () => {
          if (ssh) {
            const shot = await uploadClipboardImage().catch(() => null);
            if (disposed) return;
            if (shot) {
              term.paste(`${shot.url} `);
              return;
            }
          }
          const text = await readText().catch(() => "");
          if (!disposed && text) term.paste(text);
        })();
        return false;
      }
      if (key === "c") {
        const selection = term.getSelection();
        if (selection) {
          event.preventDefault();
          void writeText(selection).catch(() => {});
        }
        return false;
      }
      return true;
    });

    const applySize = () => {
      if (disposed) return;
      try {
        fit.fit();
      } catch {
        return;
      }
      if (term.cols === lastCols && term.rows === lastRows) return;
      lastCols = term.cols;
      lastRows = term.rows;
      void resizeTerminal(terminal.id, term.cols, term.rows).catch(() => {});
    };
    applyRef.current = applySize;

    const scheduleFit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(applySize);
    };

    let streamReady = false;
    const pending: string[] = [];

    const openChannel = () => {
      const next = new Channel<string>();
      next.onmessage = (chunk) => {
        if (disposed) return;
        if (streamReady) term.write(chunk);
        else pending.push(chunk);
      };
      return next;
    };

    const flushPending = () => {
      streamReady = true;
      for (const chunk of pending.splice(0)) term.write(chunk);
    };

    const start = async () => {
      term.reset();
      setStatus("starting");
      setError("");
      await document.fonts?.load('13px "JetBrains Mono Variable"').catch(() => {});
      await document.fonts?.ready.catch(() => {});
      if (disposed) return;
      try {
        fit.fit();
      } catch {
        // the pane may still be hidden during a layout change
      }
      const spec = {
        cwd: terminal.cwd,
        command: ssh
          ? sshCommand || undefined
          : terminal.kind === "agent"
            ? (terminal.agent ?? undefined)
            : undefined,
        ssh: ssh ? { ...ssh, password } : undefined,
      };
      try {
        const attached = await attachTerminal(terminal.id, openChannel());
        if (disposed) return;
        if (attached.snapshot) term.write(attached.snapshot);
        flushPending();
        setStatus(attached.running ? "running" : "exited");
      } catch {
        try {
          fit.fit();
          await createTerminal(terminal.id, spec, term.cols, term.rows, openChannel());
          if (disposed) return;
          flushPending();
          setStatus("running");
        } catch (reason) {
          if (disposed) return;
          setStatus("error");
          setError(String(reason));
        }
      }
      if (!disposed) {
        applySize();
        if (useStore.getState().focusedTerminalId === terminal.id) term.focus();
      }
    };

    const dataDisposable = term.onData((data) => {
      void writeTerminal(terminal.id, data).catch(() => {});
    });

    const resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(host);
    window.addEventListener("resize", scheduleFit);

    const attachFile = (event: Event) => {
      const path = (event as CustomEvent<string>).detail;
      if (!path || useStore.getState().focusedTerminalId !== terminal.id) return;
      void insertShot(path);
    };
    window.addEventListener("ecox:attach-file", attachFile);

    const attachFileTo = (event: Event) => {
      const detail = (event as CustomEvent<{ path: string; id: string }>).detail;
      if (!detail || detail.id !== terminal.id) return;
      useStore.getState().focusTerminal(terminal.id);
      void insertShot(detail.path);
    };
    window.addEventListener("ecox:attach-file-to", attachFileTo);

    let stopExit: (() => void) | undefined;
    void listen<string>("terminal-exit", (event) => {
      if (event.payload === terminal.id) setStatus("exited");
    }).then((unlisten) => {
      if (disposed) unlisten();
      else stopExit = unlisten;
    });

    void document.fonts?.ready.then(() => {
      if (!disposed) applySize();
    });

    void start();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleFit);
      resizeObserver.disconnect();
      window.removeEventListener("ecox:attach-file", attachFile);
      window.removeEventListener("ecox:attach-file-to", attachFileTo);
      dataDisposable.dispose();
      stopExit?.();
      termRef.current = null;
      fitRef.current = null;
      applyRef.current = null;
      term.dispose();
      void detachTerminal(terminal.id).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminal.id, terminal.nonce, generation, password]);

  const restart = async () => {
    await closeTerminal(terminal.id).catch(() => {});
    setStatus("starting");
    setGeneration((value) => value + 1);
  };

  const connect = () => {
    if (!draft) {
      setAuthError("Password is required.");
      return;
    }
    setAuthError("");
    setDraft("");
    // The secret listener marks the pane ready and starts the PTY.
    setSshPassword(workspaceId, draft);
  };

  return (
    <section
      data-terminal-id={terminal.id}
      className={cn(
        "flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-panel-soft transition-colors duration-150",
        focused ? "border-tomato ring-1 ring-tomato/25" : "border-line",
      )}
      onMouseDown={() => focusTerminal(terminal.id)}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("text/plain")) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }
      }}
      onDrop={(event) => {
        const path = event.dataTransfer.getData("text/plain");
        if (!path) return;
        event.preventDefault();
        void (async () => {
          let value = shellQuote(path);
          if (ssh) {
            const shot = await uploadShot(path).catch(() => null);
            if (!shot) return;
            value = shot.url;
          }
          termRef.current?.paste(`${value} `);
          termRef.current?.focus();
          focusTerminal(terminal.id);
        })();
      }}
    >
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5">
        {terminal.kind === "agent" ? (
          <Bot
            className={cn("size-3.5", focused ? "text-tomato" : "text-muted")}
            strokeWidth={1.8}
          />
        ) : (
          <SquareTerminal
            className={cn("size-3.5", focused ? "text-tomato" : "text-muted")}
            strokeWidth={1.8}
          />
        )}
        <span className="min-w-0 flex-1 truncate text-xs text-fg/90">{terminal.title}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={(event) => {
                event.stopPropagation();
                void restart();
              }}
              aria-label="Restart terminal"
            >
              <RotateCcw className="size-3.5" strokeWidth={1.8} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Restart</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={(event) => {
                event.stopPropagation();
                closePane(terminal.id);
              }}
              aria-label="Close terminal"
            >
              <X className="size-3.5" strokeWidth={1.8} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Close</TooltipContent>
        </Tooltip>
      </header>
      <div className="relative min-h-0 flex-1 p-2">
        <div ref={hostRef} className="h-full w-full" />
        {ssh && !password ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-panel-soft/95 px-6">
            <p className="text-xs text-muted">
              Password for {ssh.user}@{ssh.host}
            </p>
            <input
              type="password"
              autoFocus={visible}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setAuthError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") connect();
              }}
              placeholder="Password"
              className="h-8 w-56 rounded-md border border-line bg-ink px-2.5 text-xs text-fg outline-none placeholder:text-muted/50 focus:border-tomato/60"
            />
            {authError ? <p className="text-[11px] text-tomato">{authError}</p> : null}
            <Button variant="primary" size="sm" onClick={connect}>
              Connect
            </Button>
            <p className="text-[10px] text-muted/60">Kept in memory for this session.</p>
          </div>
        ) : null}
        {status === "exited" || status === "error" ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-panel-soft/90">
            <p className="text-xs text-muted">
              {status === "error" ? "Could not start terminal" : "Process exited"}
            </p>
            {error ? (
              <p className="max-w-72 truncate px-6 text-center text-[11px] text-muted/70">{error}</p>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => void restart()}>
              <RotateCcw className="size-3.5" strokeWidth={1.8} />
              Restart
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
