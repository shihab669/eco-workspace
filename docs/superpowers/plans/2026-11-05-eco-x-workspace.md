# Eco X Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an installed Linux desktop app with tiled real PTY terminals, coding agent launchers, workspace restore and a quiet black UI.

**Architecture:** Tauri 2 shell. React renders one workspace at a time, Zustand holds workspace and terminal metadata, xterm.js renders each pane. Rust owns PTYs, output ring buffers, agent detection and the workspace JSON file.

**Tech Stack:** Tauri 2, Rust, portable-pty, React, TypeScript, Vite, Tailwind, Radix, Lucide, Zustand, xterm.js.

**Spec:** `docs/superpowers/specs/2026-11-05-eco-x-workspace-design.md`

## Global Constraints

- App name "Eco X Workspace", binary `ecox`, no hyphens in UI copy.
- Palette: bg `#08080A`, raised `#111114`, border `#232327`, text `#F4F4F5`, muted `#A1A1AA`.
- Layout presets 1 through 6. Scrollback 5000 lines. Ring buffer 256 KB per session.
- No looping animation, no blinking indicators, Lucide icons only.
- No sudo. Install under `~/.local`.
- Linux only for v1.

## Review Focus

- PTY output split across a UTF-8 boundary must not corrupt the terminal stream.
- Remounting a pane after workspace switch must replay history without duplicating it.
- Switching layout down must close killed sessions and leave no orphan processes.
- Restarting the app must not spawn duplicate PTYs for one terminal id.
- Empty or invalid workspace JSON must fall back to a clean default, never crash.

---

## File Structure

    ecox-workspace/
      package.json  vite.config.ts  tsconfig.json  index.html
      src/main.tsx  src/App.tsx  src/styles.css
      src/lib/utils.ts  src/lib/layout.ts  src/lib/layout.test.ts
      src/lib/backend.ts
      src/store.ts
      src/components/Sidebar.tsx  src/components/TopBar.tsx
      src/components/TerminalGrid.tsx  src/components/TerminalPane.tsx
      src/components/EmptyState.tsx
      src/components/ui/button.tsx  tooltip.tsx  dropdown-menu.tsx
      src-tauri/Cargo.toml  tauri.conf.json  build.rs
      src-tauri/src/main.rs  lib.rs  pty.rs  state.rs  workspace.rs  agents.rs
      src-tauri/capabilities/default.json
      src-tauri/icons/*
      docs/superpowers/specs/*  docs/superpowers/plans/*

## Task 1: Scaffold and dependency install

**Files:** create `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/styles.css`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/build.rs`, `src-tauri/src/main.rs`.

**Interfaces:** Produces `pnpm dev`, `pnpm build`, `cargo check` working.

- [ ] Write configs pinned to Tauri 2, Vite, React 19, Tailwind 4, xterm 5.
- [ ] Run `pnpm install`; expect lockfile and no peer errors.
- [ ] Run `cargo check` in `src-tauri`; expect success.

## Task 2: PTY manager

**Files:** create `src-tauri/src/pty.rs`, `src-tauri/src/state.rs`, tests inside `pty.rs`.

**Interfaces:**
- `RingBuffer::push(&mut self, bytes: &[u8])`, `RingBuffer::snapshot(&self) -> String`, capacity 262144.
- `PtyManager::create(&self, app: &AppHandle, id: String, spec: SessionSpec, cols: u16, rows: u16, channel: Channel<String>) -> Result<String, String>`
- `attach(&self, id, channel) -> Result<String, String>`, `write`, `resize`, `close`, `close_all`.
- `SessionSpec { cwd: String, shell: Option<String>, initial_command: Option<String> }`.

- [ ] Test ring buffer retains the newest bytes and caps at 256 KB.
- [ ] Test ring buffer snapshot is valid UTF-8 for split multibyte input.
- [ ] Run `cargo test`; expect FAIL before implementation.
- [ ] Implement manager with one reader thread per session, `TERM=xterm-256color`, atomic buffer plus channel state.
- [ ] Run `cargo test`; expect PASS.

## Task 3: Commands, agents, persistence

**Files:** create `agents.rs`, `workspace.rs`, modify `lib.rs`, `capabilities/default.json`.

**Interfaces:**
- `detect_agents() -> Vec<Agent { id, name, binary, available }>` scanning PATH for `opencode`, `codex`, `claude`, `gemini`.
- `save_workspace(state: serde_json::Value)`, `load_workspace() -> Option<serde_json::Value>`, atomic write through `workspace.json.tmp`.
- `home_dir() -> String`.
- Registered commands: `detect_agents`, `create_terminal`, `attach_terminal`, `write_terminal`, `resize_terminal`, `close_terminal`, `save_workspace`, `load_workspace`, `home_dir`.

- [ ] Test invalid JSON load returns None and does not panic.
- [ ] Run `cargo test`; expect FAIL then PASS after implementation.
- [ ] Kill all children on app exit.

## Task 4: Layout math and store

**Files:** create `src/lib/layout.ts`, `src/lib/layout.test.ts`, `src/store.ts`, `src/lib/backend.ts`.

**Interfaces:**
- `gridStyle(count: number, index: number): CSSProperties`, presets 1 to 6, task 2 defines 5 as three above two.
- Store: `workspaces`, `activeWorkspaceId`, `focusedTerminalId`, actions `hydrate`, `addWorkspace`, `removeWorkspace`, `activateWorkspace`, `setLayout`, `addTerminal`, `closeTerminal`, `focusTerminal`.
- `backend.ts` wraps every command with typed arguments.

- [ ] Test gridStyle covers all six presets and throws on out of range.
- [ ] Run `pnpm test`; expect FAIL then PASS.
- [ ] Implement store with save subscription debounced 500 ms.

## Task 5: Terminal pane and grid

**Files:** create `TerminalPane.tsx`, `TerminalGrid.tsx`.

**Interfaces:** pane takes `terminal`, renders xterm with FitAddon, WebLinksAddon, `attach` then `create` fallback, `ResizeObserver` fit, exit overlay with restart.

- [ ] Implement theme, font, scrollback, `onData` to backend, resize debounce.
- [ ] Show exited state with a Restart action, no blinking.

## Task 6: Shell UI

**Files:** create `Sidebar.tsx`, `TopBar.tsx`, `EmptyState.tsx`, `ui/*`, modify `App.tsx`, `styles.css`.

**Interfaces:** sidebar lists workspaces and detected agents, top bar has layout switcher, new terminal and close pane actions.

- [ ] Build black monochrome layout with Inter and JetBrains Mono bundled.
- [ ] Add keyboard shortcuts Ctrl+T, Ctrl+W, Ctrl+1..6, Ctrl+Shift+W.
- [ ] Verify 960 px wide window keeps controls usable.

## Task 7: Build and install

**Files:** add icons, modify `tauri.conf.json` bundle section.

- [ ] Generate icon set from one SVG source.
- [ ] Run `pnpm tauri build`; expect deb and binary.
- [ ] Copy binary to `~/.local/bin/ecox`, install icons and `.desktop`, update desktop database.
- [ ] Launch app and screenshot for review.

## Task 8: Verification

- [ ] Terminal echo, clear, colors, Unicode.
- [ ] Create 4 panes, run a command per pane, switch layout to 1 then 6.
- [ ] Launch OpenCode and Codex panes, confirm process starts.
- [ ] Restart app, confirm layout and panes restore.
- [ ] Measure RSS with 4 panes, target under 300 MB.
