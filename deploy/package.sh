#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ ! -f dist/index.html || ! -f pb_hooks/episode-schema.cjs ]]; then
  echo "Run npm run build first." >&2
  exit 1
fi
output_dir="${1:-dist/downloads}"
mkdir -p "$output_dir"
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
release="$staging/wordle-woods"
mkdir -p "$release"
cp -R src public deploy tests pb_hooks pb_migrations dist "$release/"
cp README.md index.html package.json package-lock.json tsconfig.json vite.config.ts "$release/"
rm -rf "$release/dist/downloads"
chmod -R a+rX "$release"
tar -czf "$output_dir/wordle-woods-home-server.tar.gz" -C "$staging" wordle-woods
