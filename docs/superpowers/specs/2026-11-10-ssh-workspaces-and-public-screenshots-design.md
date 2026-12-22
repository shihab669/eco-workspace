# SSH Workspaces and Public Screenshots — Design

Date: 2026-11-10
Status: shipped

## Intent

Eco X Workspace already ran local terminals. This change adds server workspaces, keeps running agents alive across workspace switches, and gives remote agents a way to see screenshots.

## Goals

- Add an SSH workspace with host, port, user and password. The pane connects automatically.
- Agent buttons run on the machine that owns the pane: local pane runs `opencode` locally, SSH pane types `opencode` into the remote shell.
- Switching workspaces never breaks a terminal. Panes stay mounted, hidden panes keep streaming.
- Screenshots upload to the server and produce a public URL. In an SSH pane the URL is pasted; in a local pane the quoted local path is pasted.
- View all screenshots, copy the public link, and delete a screenshot from this computer and from the server.

## Non-goals

- SSH keys, agent forwarding, jump hosts, multiple concurrent SSH accounts per workspace.
- Remote directory selection. The SSH session starts in the remote home.
- Image editing or hosting outside the configured server.

## Design

### Data

`Workspace` gains `kind: "local" | "ssh"` and an optional `ssh { command, password }`. A workspace is a command, not a parsed host: the command is whatever the user typed, usually `ssh root@host`, and it runs verbatim. Snapshots without these fields load as local workspaces, so existing data keeps working. The snapshot is written with mode 0600 because it holds the password.

### Terminal spawn

`SessionSpec` gains an optional `ssh { command, password }`. When present, Rust spawns `sshpass -e sh -c "<command>"` and passes the password through `SSHPASS`, so sshpass answers the password prompt and the password never appears in the process list. Port 22 is the default because the command itself carries any `-p`. Local panes keep the current login shell.

The agent launcher does not respawn the PTY. It writes `<binary>\r` to the existing session, so the command runs on the server, inside that shell.

### Workspace switching

Every workspace grid stays mounted. Inactive grids are hidden with CSS. xterm keeps receiving output, so no ring-buffer replay and no TUI redraw corruption. A visible pane refits and focuses when it becomes active.

### Screenshot upload

The server is a dedicated static directory, `/www/wwwroot/ecox-shots`, published by an additive Apache `Alias` on the direct-IP vhost `187.127.177.102:80` (the old `assignment.shihabuddin.me` domain expired):

    Alias "/ecox-shots/" "/www/wwwroot/ecox-shots/"

No other site config, container or document root is touched. URL shape: `http://187.127.177.102/ecox-shots/<name>.png`.

Rust exposes `remote_upload_file`, `remote_upload_base64`, `remote_delete_file`, all through SSH with host, user and port read from the workspace command (`ssh [-p N] user@host`) and the workspace password. Names and directories are validated before use, so a screenshot name cannot escape the directory.

The UI keeps a local map of path to name and URL in `localStorage`. Refresh uploads the latest three new files. Delete removes the remote file, then the local file, so it is not uploaded again.

### Clipboard images

In an SSH pane, `Ctrl+Shift+V` reads an image from the clipboard, encodes it as PNG, uploads it, and pastes the URL. If the clipboard holds no image, the previous text paste behavior applies.

## Trade-offs

- The password is stored in the workspace JSON. It stays readable only by the current user (0600), and `sshpass -e` keeps it out of `ps`. A keyring would be stronger; it is not in this change.
- The screenshot server is one fixed directory per machine. A second SSH server would still publish into that directory.
- Hidden panes still consume memory. With six panes per workspace this is small compared to the webview.
