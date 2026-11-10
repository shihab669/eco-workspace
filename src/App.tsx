import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { EmptyState, StartState } from "./components/EmptyState";
import { Sidebar } from "./components/Sidebar";
import { TerminalGrid } from "./components/TerminalGrid";
import { TopBar } from "./components/TopBar";
import { TooltipProvider } from "./components/ui/tooltip";
import {
  detectAgents,
  homeDir,
  launchDir,
  loadWorkspace,
  saveWorkspace,
  type Agent,
} from "./lib/backend";
import type { LayoutCount } from "./lib/layout";
import { pickWorkspaceFolder } from "./lib/workspace-picker";
import { useStore } from "./store";

export function App() {
  const hydrated = useStore((state) => state.hydrated);
  const workspaces = useStore((state) => state.workspaces);
  const activeWorkspaceId = useStore((state) => state.activeWorkspaceId);
  const startedIds = useStore((state) => state.startedIds);
  const hasWorkspace = workspaces.length > 0;
  const [agents, setAgents] = useState<Agent[]>([]);
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem("ecox.sidebar") === "closed",
  );
  const saveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [snapshot, detected, home, launch] = await Promise.all([
          loadWorkspace(),
          detectAgents(),
          homeDir(),
          launchDir().catch(() => null),
        ]);
        if (cancelled) return;
        setAgents(detected);
        useStore.getState().hydrate(snapshot);
        if (useStore.getState().hydrated) {
          if (launch) useStore.getState().openFolder(launch);
        } else {
          useStore.getState().boot(launch ?? home);
        }
      } catch {
        if (cancelled) return;
        useStore.getState().boot(await homeDir().catch(() => "/"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let stop: (() => void) | undefined;
    void listen<string>("open-directory", (event) => {
      const path = event.payload;
      if (!path) return;
      const store = useStore.getState();
      if (store.hydrated) store.openFolder(path);
      else store.boot(path);
    }).then((unlisten) => {
      stop = unlisten;
    });
    return () => {
      stop?.();
    };
  }, []);

  useEffect(() => {
    let stop: (() => void) | undefined;
    void listen<number>("ecox-cycle-workspace", (event) => {
      useStore.getState().cycleWorkspace(event.payload || 1);
    }).then((unlisten) => {
      stop = unlisten;
    });
    return () => {
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const persist = (state: ReturnType<typeof useStore.getState>) => {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        void saveWorkspace({
          version: 1,
          activeWorkspaceId: state.activeWorkspaceId,
          workspaces: state.workspaces,
        }).catch(() => {});
      }, 600);
    };
    const unsubscribe = useStore.subscribe(persist);
    persist(useStore.getState());
    return () => {
      unsubscribe();
      window.clearTimeout(saveTimer.current);
    };
  }, [hydrated]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const state = useStore.getState();
      const workspace = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
      const key = event.key.toLowerCase();

      if (key === "t" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        state.addTerminal("shell");
        return;
      }

      if (key === "w" && event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        void pickWorkspaceFolder().then((path) => {
          if (path) useStore.getState().addWorkspace(path);
        });
        return;
      }

      if (key === "w") {
        event.preventDefault();
        event.stopPropagation();
        const target = state.focusedTerminalId ?? workspace?.terminals[0]?.id;
        if (target) state.closeTerminal(target);
        return;
      }

      if (key === "tab" && event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        state.cycleWorkspace(event.shiftKey ? -1 : 1);
        return;
      }

      if ((event.code === "PageDown" || event.code === "PageUp") && event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        state.cycleWorkspace(event.code === "PageUp" ? -1 : 1);
        return;
      }

      const digit = /^Digit([1-6])$/.exec(event.code);
      if (digit) {
        event.preventDefault();
        event.stopPropagation();
        state.setLayout(Number(digit[1]) as LayoutCount);
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);

  const toggleSidebar = () => {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem("ecox.sidebar", next ? "closed" : "open");
      return next;
    });
  };

  return (
    <TooltipProvider delayDuration={350} skipDelayDuration={100}>
      {!hydrated ? (
        <div className="h-full w-full bg-ink" />
      ) : (
        <div className="flex h-full w-full overflow-hidden bg-ink text-fg">
          <Sidebar agents={agents} collapsed={collapsed} onToggle={toggleSidebar} />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar collapsed={collapsed} onToggleSidebar={toggleSidebar} />
            <main className="relative min-h-0 flex-1">
              {hasWorkspace ? (
                <>
                  {startedIds.map((id) => (
                    <div key={id} className={id === activeWorkspaceId ? "h-full" : "hidden"}>
                      <TerminalGrid workspaceId={id} visible={id === activeWorkspaceId} />
                    </div>
                  ))}
                  {activeWorkspaceId && !startedIds.includes(activeWorkspaceId) ? (
                    <StartState />
                  ) : null}
                </>
              ) : (
                <EmptyState />
              )}
            </main>
          </div>
        </div>
      )}
    </TooltipProvider>
  );
}
