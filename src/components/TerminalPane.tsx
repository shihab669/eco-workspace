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
  resizeTerminal,
  writeTerminal,
} from "../lib/backend";
import { cn } from "../lib/utils";
import { useStore, type TerminalModel } from "../store";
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

export function TerminalPane({ terminal, focused }: { terminal: TerminalModel; focused: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const focusTerminal = useStore((state) => state.focusTerminal);
  const closePane = useStore((state) => state.closeTerminal);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new XTerm({
      fontFamily: '"JetBrains Mono Variable", ui-monospace, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      letterSpacing: 0,
      scrollback: 5000,
      cursorBlink: true,
      cursorStyle: "block",
      allowTransparency: false,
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

    let disposed = false;
    let frame = 0;

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown" || !event.ctrlKey || !event.shiftKey) return true;
      const key = event.key.toLowerCase();
      if (key === "v") {
        event.preventDefault();
        void readText()
          .then((text) => {
            if (!disposed && text) term.paste(text);
          })
          .catch(() => {});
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
      void resizeTerminal(terminal.id, term.cols, term.rows).catch(() => {});
    };

    const scheduleFit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(applySize);
    };

    const openChannel = () => {
      const next = new Channel<string>();
      next.onmessage = (chunk) => {
        if (!disposed) term.write(chunk);
      };
      return next;
    };

    const start = async () => {
      term.reset();
      setStatus("starting");
      setError("");
      const spec = {
        cwd: terminal.cwd,
        command: terminal.kind === "agent" ? (terminal.agent ?? undefined) : undefined,
      };
      try {
        const snapshot = await attachTerminal(terminal.id, openChannel());
        if (disposed) return;
        if (snapshot) term.write(snapshot);
        setStatus("running");
      } catch {
        try {
          fit.fit();
          await createTerminal(terminal.id, spec, term.cols, term.rows, openChannel());
          if (disposed) return;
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
      dataDisposable.dispose();
      stopExit?.();
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminal.id, generation]);

  const restart = async () => {
    await closeTerminal(terminal.id).catch(() => {});
    setStatus("starting");
    setGeneration((value) => value + 1);
  };

  return (
    <section
      className={cn(
        "flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-panel-soft transition-colors duration-150",
        focused ? "border-white/20" : "border-line",
      )}
      onMouseDown={() => focusTerminal(terminal.id)}
    >
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5">
        {terminal.kind === "agent" ? (
          <Bot className="size-3.5 text-muted" strokeWidth={1.8} />
        ) : (
          <SquareTerminal className="size-3.5 text-muted" strokeWidth={1.8} />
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
