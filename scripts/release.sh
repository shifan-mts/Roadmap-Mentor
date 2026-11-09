#!/usr/bin/env bash
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: scripts/release.sh"
  echo "Builds the Roadmap Mentor desktop app (.deb and AppImage) with electron-builder"
  echo "and prints SHA-256 checksums of the artifacts."
  exit 0
fi

echo "==> Building app (UI + main process)"
pnpm --filter @rm/app build

echo "==> Packaging with electron-builder (.deb + AppImage)"
pnpm --filter @rm/app dist || echo "warn: electron-builder dist reported non-zero (see above); continuing to report available artifacts"

echo "==> Artifacts and checksums"
if [[ -d release ]]; then
  ls -lh release/
  sha256sum release/* 2>/dev/null || true
else
  echo "no release/ directory produced"
fi
