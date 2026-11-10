#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$ROOT/src-tauri/target/release/ecox"
PREFIX="${HOME}/.local"

if [[ ! -x "$BIN" ]]; then
  echo "Release binary missing. Run: pnpm tauri build" >&2
  exit 1
fi

# Binary and shell commands.
install -Dm755 "$BIN" "$PREFIX/bin/ecox"
rm -f "$PREFIX/bin/eco" "$PREFIX/bin/eca"

cat > "$PREFIX/bin/echox" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
dir="${1:-$PWD}"
if [[ "$dir" != /* ]]; then
  dir="$PWD/$dir"
fi
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ecox" "$dir"
EOF
chmod 755 "$PREFIX/bin/echox"

# Icons, in every size the desktop may ask for.
for size in 32 128 256 512; do
  install -Dm644 "$ROOT/src-tauri/icons/${size}x${size}.png" \
    "$PREFIX/share/icons/hicolor/${size}x${size}/apps/ecox.png"
done
install -Dm644 "$ROOT/src-tauri/icons/128x128@2x.png" \
  "$PREFIX/share/icons/hicolor/128x128@2x/apps/ecox.png"
install -Dm644 "$ROOT/src-tauri/icons/icon.svg" \
  "$PREFIX/share/icons/hicolor/scalable/apps/ecox.svg"

# Desktop entry, so the app appears in the app list without extra steps.
mkdir -p "$PREFIX/share/applications"
rm -f "$PREFIX/share/applications/ecox.desktop"
cat > "$PREFIX/share/applications/com.ecox.workspace.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Echo X Workspace
Comment=Terminal workspace for coding agents
Exec="${PREFIX}/bin/ecox"
TryExec=${PREFIX}/bin/ecox
Icon=ecox
Terminal=false
Categories=Development;
StartupNotify=true
StartupWMClass=com.ecox.workspace
EOF
chmod 644 "$PREFIX/share/applications/com.ecox.workspace.desktop"

if command -v desktop-file-validate >/dev/null 2>&1; then
  desktop-file-validate "$PREFIX/share/applications/com.ecox.workspace.desktop"
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$PREFIX/share/applications" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$PREFIX/share/icons/hicolor" >/dev/null 2>&1 || true
fi

# Make sure ~/.local/bin is on PATH for login shells on a fresh machine.
if ! grep -qs 'HOME/.local/bin' "$HOME/.profile"; then
  cat >> "$HOME/.profile" <<'EOF'

# Added by the Echo X Workspace installer.
if [ -d "$HOME/.local/bin" ] ; then
    PATH="$HOME/.local/bin:$PATH"
fi
EOF
fi

echo "Installed Echo X Workspace"
echo "  app     $PREFIX/bin/ecox"
echo "  command $PREFIX/bin/echox"
echo "  menu    $PREFIX/share/applications/com.ecox.workspace.desktop"
echo "  icons   $PREFIX/share/icons/hicolor"
