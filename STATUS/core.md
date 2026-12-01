# STATUS core
Updated: 2026-11-30
## Done
- Sprint 0: package scaffold created by the manager.
- A1: line-oriented roadmap parser, frontmatter validation, estimate parser; valid-small, valid-30day and 10 invalid fixtures; 57 tests, 96% line coverage.
- A2: SQLite wrapper behind `src/db`, WAL/foreign keys, tracked 001_init migration; 6 tests.
- A3: pure schedule/date utilities with shifts, leap day and DST-safe tests; 100% coverage.
- A4: roadmap validate/import/list/get/archive/shift, idempotent re-import preserving state; 12 tests.
- A5: task today/forDay/setStatus/override/addCustom with shifts, overdue, custom tasks; 18 tests.
- A6: journal save/get/list with validation, date filters and literal search; 10 tests.
- A7: progress overview/series with streak, behind-by, milestones, daily/weekly points; 12 tests, 100% lines.
- A8: report build/render (md/json/compact), export file/all, backup; snapshots + 16 tests.
- A9: Report/Mentor/Settings/SourceCache repos, adjustments + memory versioning; 15 tests.
- A10: `createCore`, public `index.ts`, README, full end-to-end integration test. All A1-A10 done; 160 tests, 98.36% lines.
- Review fix: `setStatus` and `journal.save/get/list` now support `C-<id>` custom tasks; custom views include journals; 169 core tests.
- Manager feature (11-30): `roadmap.shifts(id)` returns persisted shift history with `createdAt`; `removeCustom` deletes custom tasks and their journal; `roadmap.clearShifts(id)` deletes all saved shifts; 174 core tests.
- Manager fixture (11-30): added `fixtures/roadmaps/ai-roadmap-standard.md` with contract-only frontmatter, standard sections, 121 one-line tasks with estimate/type, 28 video ranges preserved; parser zero issues; `.deb` shift/clear verified.
## In progress
- none
## Next
- none; waiting for manager merge and next brief
## Blockers / change requests
- Manager: `pnpm-workspace.yaml` now sets `allowBuilds.better-sqlite3: true` so pnpm 11 installs the native module. Please keep this when merging.

### CR-core-1: sync `ReportService.backup` signature (resolved)
- Blocked: no
- Resolved: manager accepts `VACUUM INTO` as the contract's sync SQLite online backup; no contract change needed.
## Dependencies added
- better-sqlite3, yaml, zod: parser and SQLite persistence.
- @types/better-sqlite3, @vitest/coverage-v8 (dev): types and coverage acceptance checks.

## Notes
- Custom task keys use `C-<id>` per the brief.
- `progress` metrics count roadmap tasks only; custom tasks still appear in today/overdue views.
