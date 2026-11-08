# Agent A: Core Engine (OpenCode + Big Pickle)

**Id:** `core` · **Branch/worktree:** `agent/core` · **Tool:** OpenCode with model Big Pickle (free)

## Mission

Build `packages/core`: the framework-free business logic. Roadmap parsing, SQLite persistence, scheduling, tasks, journal, progress, reports, export, backup, and the repositories the AI package will use. It must work with **no Electron, no network, no AI**.

## You own

- `packages/core/**`
- `fixtures/**` (sample and invalid roadmaps)
- `STATUS/core.md`

Everything else is read-only. Never edit `packages/contracts`. If a contract is wrong or missing something, write a change request in your STATUS file.

## Read first

`AGENTS.md` → `docs/02_CONTRACTS.md` (sections 1 to 5, 6 repos, 8 cache repo, 9) → `docs/01_FULL_REPORT.md` sections 5, 6, 7.

## Manager note — 2026-11-08

- A1–A10 are complete, reviewed and merged into `main` (`b3ed863`), including the `C-<id>` custom-task status/journal fix.
- Do not start new work or reshape the public API. Wait for a manager change request; if asked to resume, read the latest `STATUS/core.md` first.
- Commit and update `STATUS/core.md` before stopping. Never leave new files untracked.

## Public API (what `packages/core/src/index.ts` exports)

```ts
export function createCore(opts: { dbPath: string; clock: Clock }): Core;

export interface Core {
  parser: RoadmapParser;
  roadmaps: RoadmapService;      // validate/import/list/get/archive/shiftSchedule
  tasks: TaskService;            // today/forDay/setStatus/override/addCustom
  journal: JournalService;       // save/get/list
  progress: ProgressService;     // overview/series
  reports: ReportService;        // contracts ReportService
  repos: {
    reports: ReportRepo; mentor: MentorRepo; settings: SettingsRepo; sourceCache: SourceCacheRepo;
  };
  close(): void;
}
```

Service method shapes mirror `AppApi` in the contracts, minus the `Promise` wrapper where noted (sync inside core is fine; `app` wraps them). Use `:memory:` for tests.

## Tasks (do in order, one commit each, tests with each)

### A1. Roadmap parser (`src/roadmap/parser/`)
- Implements `RoadmapParser` per the spec in report section 6.
- Line-oriented parser (preferred, gives exact line numbers) + the `yaml` package for frontmatter + zod for frontmatter validation.
- Time parsing helper: `45m`, `1h`, `1h30m` to minutes.
- **Accept:** fixtures `fixtures/roadmaps/valid-small.md`, `valid-30day.md` parse with zero issues. At least 8 invalid fixtures, one per error code (missing key, duplicate key, key-day mismatch, bad estimate, bad type, missing frontmatter field, bad date, duplicate day). Every error has the right 1-based `line`. `[x]` yields a warning. >= 25 tests, >= 85% line coverage in this folder.

### A2. Database and migrations (`src/db/`)
- Keep every SQLite driver call inside `src/db/` behind one small wrapper, so no other folder imports `better-sqlite3` directly (keeps a future non-Node shell possible).
- `openDatabase(path)`: WAL, `foreign_keys=ON`, runs migrations from `migrations/001_init.sql` (use the schema in report section 5 verbatim) tracked by `schema_migrations`.
- **Accept:** opening twice is idempotent; migration test on `:memory:`.

### A3. Schedule utilities (`src/schedule/`)
- Pure functions: `scheduledDate(meta, shifts, day)`, `dayForDate(meta, shifts, date)`, `isOverdue(...)`, date math without timezone bugs (work with `YYYY-MM-DD` strings, not `Date` arithmetic across DST).
- **Accept:** tests for shifts, before start, after end, leap day, DST change weekends. >= 90% coverage.

### A4. Roadmap service (`src/roadmap/`)
- `validate`, `import` (upsert by task key, archive removed tasks, preserve state), `list`, `get`, `archive`, `shiftSchedule`.
- **Accept:** re-importing an edited file keeps task status and journal; removed tasks become `archived`; `addedTasks`/`archivedTasks` counts correct.

### A5. Tasks service (`src/tasks/`)
- `today` (builds `TodayView` incl. overdue, nextDay, milestone), `forDay`, `setStatus` (sets/clears `completed_at`), `override`, `addCustom` (keys `C-<id>`).
- **Accept:** hidden tasks excluded; custom tasks appear on their date; overdue computed from the injected clock; status change returns the updated `TaskView`.

### A6. Journal service (`src/journal/`)
- `save` (upsert), `get`, `list` with `from/to/query` (search in how/blockers/title).
- **Accept:** validation (difficulty 1 to 5, actualMin >= 0); list sorted newest first.

### A7. Progress service (`src/progress/`)
- `overview` and `series` exactly as `ProgressOverview` / `ProgressSeries`. `pctDone = done / (total - skipped)`. Streak rule: report section 5. `behindByDays`: days between the earliest overdue pending task's scheduled date and today (0 if none).
- **Accept:** golden tests with fixture states. >= 90% coverage.

### A8. Reports and export (`src/reports/`)
- `build` (from task state + journal), `render` for `markdown | json | compact`, `exportToFile`, `exportAll` (folder layout in report section 7), `backup` via better-sqlite3 `db.backup()`.
- Compact format must stay <= 400 tokens (approximate as `chars / 4`; truncate long notes with `...`).
- Past dates are immutable (`IMMUTABLE` error); same-day rebuild overwrites.
- **Accept:** snapshot tests for all three formats; backup file opens and contains data; `exportAll` writes the expected files into a temp dir.

### A9. Repositories for other packages (`src/repos/`)
- Implement `ReportRepo`, `MentorRepo` (incl. adjustments rows and memory versioning), `SettingsRepo` (defaults from contracts section 9, deep merge on patch), `SourceCacheRepo` (TTL by `fetched_at`).
- Hard rule: nothing in `MentorRepo` can update or delete reports, journal or task state.
- **Accept:** round-trip tests for each repo; `saveMemory` increments version; `setAdjustmentStatus` only accepts `accepted | rejected`.

### A10. Composition and package polish
- `createCore` wires everything. Short README. Public API only via `index.ts`.
- **Accept:** one integration test: import fixture, mark tasks, add journal, build report, render, export, backup, all against `:memory:` with a fake clock.

## Tool tips (OpenCode)

- Start `opencode` inside your worktree (`../rm-core`). Choose Big Pickle with `/models`.
- Free usage has a limit and the free model list rotates. If a limit message appears: commit, update STATUS, stop.
- Free-model prompts may be used for training. Never paste secrets or personal data.
- Work one task per session when possible.

## Kickoff prompt (paste at the start of a session)

```text
You are Agent A (id: core) for the Roadmap Mentor project. Read AGENTS.md, docs/02_CONTRACTS.md and agents/AGENT_A_OPENCODE_BIGPICKLE_core.md, then STATUS/core.md. You may only edit packages/core/**, fixtures/** and STATUS/core.md. Continue with the first unfinished task. Write tests first or alongside. When a task meets its acceptance criteria, run pnpm verify, commit, update STATUS/core.md, then continue with the next task in order. Stop when all tasks are done, when you hit a usage limit, or when blocked twice on the same problem (write the blocker into STATUS).
```

## Done when

All A1 to A10 acceptance criteria pass, `pnpm verify` is green, STATUS shows nothing in progress, and `createCore` can run the full daily loop in the integration test.
