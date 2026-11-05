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

## Features

- Tiled terminals with layouts from 1 to 6 panes.
- Agent launcher for OpenCode, Codex, Claude Code and Gemini CLI, detected from PATH.
- Workspace folders, persisted layout and session restore.
- Full keyboard control: Ctrl T, Ctrl W, Ctrl Shift W, Ctrl 1 to 6.
- Bundled Inter and JetBrains Mono fonts. No network at runtime.

## Layout

- `src/` React UI and Zustand state.
- `src-tauri/src/` Rust PTY manager, agent detection, workspace persistence.
- `docs/superpowers/specs/` design document.
