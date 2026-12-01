#!/usr/bin/env bash
# Build a Chrome Web Store upload zip containing only the files the extension needs.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
mkdir -p dist
out="dist/cico-carbon-tracker-${version}.zip"
rm -f "$out"
zip -r -q "$out" manifest.json popup.html popup.css options.html options.css theme.css functionality icons fonts -x '*.DS_Store'
echo "Created $out"
