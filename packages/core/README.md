# @rm/core

Framework-free business logic: roadmap parsing, SQLite persistence, scheduling,
tasks, journal, progress, reports, export, backup and repositories.

## Public API

- `createCore({ dbPath, clock })` (implemented in Sprint 1).

## Test

`pnpm --filter @rm/core test`
