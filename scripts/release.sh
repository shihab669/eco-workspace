#!/usr/bin/env bash
# Build, package and publish a release.
# Usage: ./scripts/release.sh <version> [user@host]
set -euo pipefail

VERSION="${1:?usage: scripts/release.sh <version> [user@host]}"
HOST="${2:-root@187.127.177.102}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE_DIR="/opt/echox-releases"
NAME="echox-${VERSION}-linux-x86_64.tar.gz"

# Use sshpass when a password is supplied through SSHPASS.
run_ssh() {
  if [ -n "${SSHPASS:-}" ] && command -v sshpass >/dev/null 2>&1; then
    sshpass -e ssh "$@"
  else
    ssh "$@"
  fi
}
run_scp() {
  if [ -n "${SSHPASS:-}" ] && command -v sshpass >/dev/null 2>&1; then
    sshpass -e scp "$@"
  else
    scp "$@"
  fi
}

cd "$ROOT"

# Keep the app and the release in step.
sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"${VERSION}\"/" \
  src-tauri/tauri.conf.json package.json
sed -i "0,/^version = \"[^\"]*\"/s//version = \"${VERSION}\"/" src-tauri/Cargo.toml

pnpm tauri build

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/echox-${VERSION}/icons"
cp src-tauri/target/release/ecox "$STAGE/echox-${VERSION}/ecox"
for size in 32 128 256 512; do
  cp "src-tauri/icons/${size}x${size}.png" "$STAGE/echox-${VERSION}/icons/"
done
cp src-tauri/icons/128x128@2x.png src-tauri/icons/icon.svg "$STAGE/echox-${VERSION}/icons/"
printf '%s\n' "$VERSION" > "$STAGE/echox-${VERSION}/VERSION"

tar -C "$STAGE" -czf "$STAGE/$NAME" "echox-${VERSION}"
SHA="$(sha256sum "$STAGE/$NAME" | cut -d' ' -f1)"
printf '%s  %s\n' "$SHA" "$NAME" > "$STAGE/$NAME.sha256"
SIZE="$(stat -c%s "$STAGE/$NAME")"
TODAY="$(date +%Y-%m-%d)"

cat > "$STAGE/latest.json" <<JSON
{
  "version": "${VERSION}",
  "released": "${TODAY}",
  "size": ${SIZE},
  "sha256": "${SHA}",
  "file": "${NAME}",
  "arch": "x86_64",
  "os": "linux"
}
JSON

run_scp "$STAGE/$NAME" "$STAGE/$NAME.sha256" "$STAGE/latest.json" "$HOST:$REMOTE_DIR/"
run_ssh "$HOST" "cd $REMOTE_DIR && ln -sfn $NAME echox-linux-x86_64.tar.gz && ln -sfn $NAME.sha256 echox-linux-x86_64.tar.gz.sha256 && chown -R www:www . && chmod 644 $NAME $NAME.sha256 latest.json"

echo "Published $VERSION to https://echoxcode.com/echox/latest.json"
