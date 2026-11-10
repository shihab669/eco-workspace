#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$ROOT/src-tauri/target/release/ecox"
PREFIX="${HOME}/.local"

if [[ ! -x "$BIN" ]]; then
  echo "Release binary missing. Run: pnpm tauri build" >&2
  exit 1
fi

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

for size in 32 128 256 512; do
  install -Dm644 "$ROOT/src-tauri/icons/${size}x${size}.png" \
    "$PREFIX/share/icons/hicolor/${size}x${size}/apps/ecox.png"
done

mkdir -p "$PREFIX/share/applications"
cat > "$PREFIX/share/applications/ecox.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Echo X Workspace
Comment=Terminal workspace for coding agents
Exec="${PREFIX}/bin/ecox"
Icon=ecox
Terminal=false
Categories=Development;Utility;
StartupNotify=true
StartupWMClass=ecox
EOF
chmod 644 "$PREFIX/share/applications/ecox.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$PREFIX/share/applications" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$PREFIX/share/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "Installed Echo X Workspace to $PREFIX/bin/ecox"
