#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PARENT="$(dirname "$ROOT")"
REPO="$(basename "$ROOT")"

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: scripts/worktrees.sh"
  echo "Creates the four agent worktrees next to $REPO (../rm-core, ../rm-ui, ../rm-ai, ../rm-shell)."
  echo "Idempotent: existing worktrees and branches are left untouched."
  exit 0
fi

create_worktree() {
  local dir="$1"
  local branch="$2"
  local path="$PARENT/$dir"

  if git -C "$ROOT" worktree list --porcelain | grep -qx "worktree $path"; then
    echo "skip: worktree $path already exists"
    return 0
  fi
  if [[ -e "$path" ]]; then
    echo "skip: $path exists but is not a registered worktree" >&2
    return 0
  fi
  if git -C "$ROOT" show-ref --verify --quiet "refs/heads/$branch"; then
    git -C "$ROOT" worktree add "$path" "$branch"
  else
    git -C "$ROOT" worktree add "$path" -b "$branch"
  fi
  echo "created: $path on $branch"
}

create_worktree rm-core agent/core
create_worktree rm-ui agent/ui
create_worktree rm-ai agent/ai
create_worktree rm-shell agent/shell

echo "Run 'pnpm install' inside each new worktree."
