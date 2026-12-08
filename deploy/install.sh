#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" != 0 ]]; then
  echo "Run this script as root inside the Wordle Woods LXC." >&2
  exit 1
fi
if [[ "$(ps -p 1 -o comm=)" != systemd ]]; then
  echo "This installer requires a systemd-based host." >&2
  exit 1
fi
dest=/opt/wordle-woods
source_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
version=0.36.0
port=${WOODS_PORT:-8090}
if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port < 1024 || port > 65535 )); then
  echo "WOODS_PORT must be between 1024 and 65535." >&2
  exit 1
fi
case "$(uname -m)" in
  x86_64) arch=amd64; digest=8a49425c867c62b9327c2f132a4229aba22fbd2f380578ae860264aaea1307de ;;
  aarch64|arm64) arch=arm64; digest=9e157b691478abe2a09eb9ac0d73a6c651f47d1ae354cea7fd7047a6d4ea6385 ;;
  *) echo "This release supports x86-64 and ARM64 Linux." >&2; exit 1 ;;
esac
for command in curl unzip sha256sum; do
  command -v "$command" >/dev/null || { echo "Install $command, then run the installer again." >&2; exit 1; }
done
for entry in dist/index.html pb_hooks/episode-schema.cjs pb_migrations/1760000000_woods.js; do
  [[ -f "$source_dir/$entry" ]] || { echo "Missing $entry. Unpack the complete release or run npm run build." >&2; exit 1; }
done
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
archive="pocketbase_${version}_linux_${arch}.zip"
curl --fail --silent --show-error --location --retry 2 \
  "https://github.com/pocketbase/pocketbase/releases/download/v${version}/${archive}" -o "$temp/$archive"
printf '%s  %s\n' "$digest" "$temp/$archive" | sha256sum --check --status
unzip -q "$temp/$archive" pocketbase -d "$temp/pocketbase"
if ! id wordle-woods >/dev/null 2>&1; then
  useradd --system --home-dir /var/lib/wordle-woods --shell /usr/sbin/nologin wordle-woods
fi
install -d -m 0755 "$dest"
install -d -m 0700 -o wordle-woods -g wordle-woods /var/lib/wordle-woods
install -m 0755 "$temp/pocketbase/pocketbase" "$dest/pocketbase.new"
for dir in dist pb_hooks pb_migrations; do
  stage=$(mktemp -d "$dest/.${dir}.XXXXXX")
  cp -R "$source_dir/$dir/." "$stage/"
  chmod -R a+rX "$stage"
  if [[ -d "$dest/$dir" ]]; then mv -T "$dest/$dir" "$stage.previous"; fi
  mv -T "$stage" "$dest/$dir"
  if [[ -d "$stage.previous" ]]; then rm -rf "$stage.previous"; fi
done
mv -T "$dest/pocketbase.new" "$dest/pocketbase"
sed "s/@PORT@/$port/g" "$source_dir/deploy/wordle-woods.service" > "$temp/wordle-woods.service"
install -m 0644 "$temp/wordle-woods.service" /etc/systemd/system/wordle-woods.service
systemctl daemon-reload
systemctl enable wordle-woods.service
systemctl restart wordle-woods.service
if ! curl --fail --silent --show-error --retry 8 --retry-delay 1 --retry-connrefused "http://127.0.0.1:$port/api/woods/bootstrap" > /dev/null; then
  echo "Wordle Woods did not start. Check journalctl -u wordle-woods." >&2
  exit 1
fi
printf 'Wordle Woods is running on port %s. See README.md for HTTPS and tablet setup.\n' "$port"
