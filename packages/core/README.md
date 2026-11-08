# @rm/core

Framework-free business logic: roadmap parsing, SQLite persistence, scheduling,
tasks, journal, progress, reports, export, backup and repositories.

## Public API

- `createCore({ dbPath, clock }): Core` with `parser`, `roadmaps`, `tasks`,
  `journal`, `progress`, `reports`, `repos` and `close()`.
- All methods are synchronous and return `Result<T>` across boundaries, except
  repositories whose frozen contracts return values or throw `CoreError`.

## Test

`pnpm --filter @rm/core test`
