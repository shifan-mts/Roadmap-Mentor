# STATUS ui
Updated: 2026-11-30
## Done
- Sprint 0: package scaffold created by the manager.
- B1: Vite + React + Tailwind v4 + shadcn-style primitives, theme tokens (light/dark/system), app shell with sidebar, hash router with 7 routes, toast provider, Loading/EmptyState/ErrorState. `typecheck`, `test`, `build` and eslint pass.
- B2: `window.api` bridge with mock fallback, deterministic 30-day mock, one query/mutation hook per API call with cache invalidation; 6 mock tests. No `core`/`ai` imports.
- B3: Today page — day header, milestone banner, checklist with optimistic done/skip/undo, overdue list, log drawer, report build + preview dialog. Two tests.
- B4: Overview page — progress/streak/today/schedule cards, Recharts daily and weekly charts with aria labels, next milestone, latest mentor tip. Two tests.
- B5: Roadmaps page — paste/drag-drop/file import, validate-first with issues grouped by severity and line numbers, Import disabled on errors, roadmap list with archive, day detail, shift-schedule dialog. Two tests.
- B6: Journal page and History page with report viewer, per-format export, export all, backup and path toasts. Two tests.
- B7: Mentor page — payload preview, confirm step for cloud providers, Source/Interpretation badges, degraded banner, external links via `system.openExternal`, accept/reject, add-as-task, memory editor. Two tests.
- B8: Settings page completed this session — `SettingsPage` wires the three sections, `/settings` placeholder route replaced, page loads settings and applies the stored theme, write-only API key field, save/clear key, test connection, provider/model pickers, reminder/appearance/research/app behaviour cards, data folder + missing-keyring banner. Two new tests: stored key never renders and the draft clears after save; every patch payload only uses `AppSettings` keys with a full `reminder` object.
- B9: Polish pass — README rewritten (15 lines: purpose, public API, test command), consistent auto-saving copy on Settings, no `console.log`, no unused exports, responsive shell down to ~900px.
- B9 review caveats fixed: `secretAvailable` defaults to `false` until app info resolves; empty reminder/evening time inputs reset to the stored value instead of committing; "Test connection" is disabled (label "Testing…") while a check is in flight.
- Merged into `main` as `18ad335`; `better-sqlite3: true` allowlist retained, lockfile regenerated, `pnpm verify` and `@rm/ui build` pass on merged `main`.
- Manager feature (11-30): Today page can add/delete custom tasks for the day; shift history is persisted via `roadmap.shifts`, shown as a "Schedule changes" card and a Today banner; **Remove all shifts** clears the history, the total-shift banner stays visible when a shift leaves no day scheduled today, and roadmap detail uses shifted days for the Today badge/dialog default; 29 UI tests.
## Verified
- `pnpm --filter @rm/ui test`: 11 files / 20 tests pass.
- `pnpm verify` in this worktree: exit 0.
- `pnpm --filter @rm/ui build`: exit 0 (only the Vite chunk-size warning from Recharts).
## In progress
- none
## Next
- B1-B9 complete. Awaiting S2: swap `MockApi` for the real Electron bridge after the manager merges the shell branch. No UI code change expected beyond `window.api` being present.
## Blockers / change requests
### CR-ui-1: restore better-sqlite3 allowBuilds entry
- Resolved during the `main` merge: `pnpm-workspace.yaml` keeps `better-sqlite3: true`.
## Dependencies added
- react, react-dom, react-router-dom, @tanstack/react-query, recharts, lucide-react, clsx, tailwind-merge, class-variance-authority, @radix-ui/react-dialog, @radix-ui/react-switch (shadcn/ui stack; dialog + switch replace copied radix source).
- Dev: vite ^7 (vitest 3 resolves vite 7), @vitejs/plugin-react ^5, tailwindcss + @tailwindcss/vite, jsdom, Testing Library (incl. user-event).
- Note: `pnpm-lock.yaml` is updated by install; it is manager-owned but unavoidable. No root package.json change.
