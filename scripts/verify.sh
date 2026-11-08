#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: scripts/verify.sh"
  echo "Runs typecheck, lint and tests across the workspace (pnpm verify)."
  exit 0
fi

pnpm verify
