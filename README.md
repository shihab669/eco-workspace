# Eco X Workspace

A lightweight desktop workspace that runs several real terminals on one screen and launches CLI coding agents inside them.

## Stack

Tauri 2, Rust, portable-pty, React, TypeScript, Vite, Tailwind, Radix, Lucide, Zustand, xterm.js.

## Development

```bash
pnpm install
pnpm tauri dev
```

## Build and install

```bash
pnpm tauri build
./scripts/install.sh
```

The app installs to `~/.local/bin/ecox` with a desktop entry. No root required.

## Open a project from a shell

```bash
eco .
eco ~/Developer/my-project
```

`eco` focuses the running window and opens that folder as a workspace. If the app is closed, it starts with that folder and its first terminal.

## Features

- Tiled terminals with layouts from 1 to 6 panes.
- Every new terminal asks for its folder. The first terminal opens in the workspace project folder.
- Agent launcher for OpenCode, Codex, Claude Code and Gemini CLI, detected from PATH. The agent runs in the selected pane.
- Screenshots panel with the latest three captures. Click to preview, drag into any terminal, or insert the path.
- SSH workspaces. Add workspace, then SSH server: host, port, user and an optional start command. The pane runs a real `ssh` session and asks for the password itself; the password stays in memory for that session only. The agent buttons type into the remote shell, so OpenCode starts on the server, not on this machine.
- Public screenshot links. While an SSH workspace exists, the panel uploads the latest captures to the server directory `/www/wwwroot/ecox-shots` (served at `https://assignment.shihabuddin.me/ecox-shots/`). In an SSH pane, paste or drop a screenshot and the terminal receives the public URL instead of a local path. Delete removes the file from this computer and from the server.
- Workspaces stay mounted while you switch, so running agents keep their screen and no terminal output is replayed.
- Selected pane has a tomato border.
- Workspace folders, persisted layout and session restore.
- Full keyboard control: Ctrl T, Ctrl W, Ctrl Shift W, Ctrl 1 to 6.
- Bundled Inter, JetBrains Mono and Noto Sans Bengali, plus local symbol and emoji fallbacks. No network at runtime.

## Layout

- `src/` React UI and Zustand state.
- `src-tauri/src/` Rust PTY manager, agent detection, workspace persistence.
- `docs/superpowers/specs/` design document.
