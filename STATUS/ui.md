# STATUS ui
Updated: 2026-11-08 19:18
## Done
- Sprint 0: package scaffold created by the manager.
- B1: Vite + React + Tailwind v4 + shadcn-style primitives, theme tokens (light/dark/system), app shell with sidebar, hash router with 7 routes, toast provider, Loading/EmptyState/ErrorState. `typecheck`, `test`, `build` and eslint pass; dev server serves on :5175.
- B2: `window.api` bridge with mock fallback, deterministic 30-day mock (tasks, journal, progress, reports, mentor, settings, system), one query/mutation hook per API call with cache invalidation; 6 mock tests. No `core`/`ai` imports.
- B3: Today page — day header, milestone banner, checklist with optimistic done/skip/undo, overdue list, next-day and focus cards, log drawer (howDone, blockers, difficulty, minutes), report build + preview dialog. Two Testing Library tests pass.
- B4: Overview page — progress/streak/today/schedule cards, Recharts daily and weekly charts with aria labels, next milestone, latest mentor tip (today via `mentor.get`, else newest history). Empty and error states. Two tests.
- B5: Roadmaps page — paste/drag-drop/file import, validate-first with issues grouped by severity and line numbers, Import disabled on errors, roadmap list with archive, day-by-day detail, shift-schedule dialog. Two tests.
- B6: Journal page (search + date range, edit dialog) and History page (report list, rendered Markdown viewer, per-format export, export all, backup) with path toasts. Two tests.
- B7: Mentor page — payload preview, run (confirm step only for cloud providers with the flag on), feedback with Source/Interpretation badges, degraded banner, external links via `system.openExternal`, accept/reject, add-as-task, memory editor. Two tests.
## In progress
- none
## Next
- B8 Settings page
- B4 Overview, B5 Roadmaps, B6 Journal and History, B7 Mentor, B8 Settings, B9 polish
## Blockers / change requests
- none
## Dependencies added
- react, react-dom, react-router-dom, @tanstack/react-query, recharts, lucide-react, clsx, tailwind-merge, class-variance-authority, @radix-ui/react-dialog, @radix-ui/react-switch (shadcn/ui stack; dialog + switch replace copied radix source).
- Dev: vite ^7 (vitest 3 in the workspace resolves vite 7; vite 8 breaks @vitejs/plugin-react 6), @vitejs/plugin-react ^5, tailwindcss + @tailwindcss/vite, jsdom, Testing Library.
- Note: `pnpm-lock.yaml` is updated by install; it is manager-owned but unavoidable. No root package.json change.
