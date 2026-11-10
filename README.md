# Echo X Workspace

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

## Install on another machine

```bash
curl -fsSL https://echoxcode.com/echox/install.sh | bash
```

Downloads the release tarball over HTTPS, verifies its SHA-256, then installs the app, the `echox` command, the icons and the desktop entry under `~/.local`. No root, no build tools.

Release files live in `/opt/echox-releases` on the VPS and are served at `https://echoxcode.com/echox/` with HTTP redirected to HTTPS. `/echox/latest.json` always names the current build, and the install page reads it on load, so publishing a release needs no website rebuild:

```bash
./scripts/release.sh 0.1.3
```

The publish script builds, packages, writes the checksum and `latest.json`, uploads, and repoints the `latest` symlinks. The installer is distro agnostic: it needs only a shell, `tar` and a SHA-256 tool, so Ubuntu, Debian, Mint, Fedora, Arch, openSUSE and NixOS all use the same command.

## Open a project from a shell

```bash
echox .
echox ~/Developer/my-project
```

`echox` focuses the running window and opens that folder as a workspace. If the app is closed, it starts with that folder.

## Features

- Tiled terminals with layouts from 1 to 6 panes.
- Every new terminal asks for its folder. The first terminal opens in the workspace project folder.
- Agent launcher for OpenCode, Codex, Claude Code and Gemini CLI, detected from PATH. The agent runs in the selected pane.
- Screenshots panel with the latest three captures. Click to preview, drag into any terminal, or insert the path.
- SSH workspaces. Add workspace, then SSH server: three fields only, the command (`ssh root@host`), the password, and an optional name. The command runs in the pane; its password prompt is answered automatically. The agent buttons type into that shell, so OpenCode starts on the server, not on this machine.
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
